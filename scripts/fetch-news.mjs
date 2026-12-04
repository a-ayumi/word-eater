#!/usr/bin/env node
/**
 * 無料の公開ニュースソース（NHK RSS / Google News RSS / はてなブックマーク RSS / Wikipedia REST API）
 * から最新記事を取得し、public/news.json を更新するゼロ依存スクリプト。
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const OUT_PATH = path.resolve('public/news.json')
const FETCH_TIMEOUT_MS = 9000
const MAX_ITEMS_PER_SOURCE = 8
const MAX_TOTAL_ITEMS = 32

const RSS_SOURCES = [
  { name: 'NHK 主要', category: 'top', url: 'https://www3.nhk.or.jp/rss/news/cat0.xml' },
  { name: 'NHK 社会', category: 'society', url: 'https://www3.nhk.or.jp/rss/news/cat1.xml' },
  { name: 'NHK 経済', category: 'economy', url: 'https://www3.nhk.or.jp/rss/news/cat5.xml' },
  { name: 'NHK 科学', category: 'science', url: 'https://www3.nhk.or.jp/rss/news/cat3.xml' },
  { name: 'NHK 国際', category: 'world', url: 'https://www3.nhk.or.jp/rss/news/cat6.xml' },
  { name: 'Google News', category: 'top', url: 'https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja' },
  { name: 'はてなブックマーク', category: 'science', url: 'https://b.hatena.ne.jp/hotentry/it.rss' },
]

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
}

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function safeHttpsUrl(url) {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  return trimmed.startsWith('https://') ? trimmed : ''
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i')
  const m = block.match(re)
  return m ? m[1] : ''
}

function parseRssItems(xml, source) {
  const items = []
  const itemMatches = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || []
  for (const block of itemMatches.slice(0, MAX_ITEMS_PER_SOURCE)) {
    const title = stripHtml(extractTag(block, 'title')).slice(0, 110)
    const rawDesc = extractTag(block, 'description')
    const summary = stripHtml(rawDesc).slice(0, 260)
    const link = safeHttpsUrl(stripHtml(extractTag(block, 'link')))
    const pubDateRaw = stripHtml(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'))
    if (!title) continue
    const parsedTime = Date.parse(pubDateRaw)
    const publishedAt = Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : new Date().toISOString()
    items.push({
      id: `rss-${source.category}-${Buffer.from(title).toString('base64url').slice(0, 14)}`,
      title,
      summary: summary || `${source.name}より配信された最新記事です。詳細は元記事をご確認ください。`,
      body: summary
        ? `${summary}\n\n（${source.name}の公開フィードから取得した速報サマリーです。関連する出来事や専門家の見解、今後の影響について続報が注目されています。）`
        : `${title}。\n\n（${source.name}の公開フィードより取得した記事です。）`,
      category: source.category,
      source: source.name,
      url: link,
      publishedAt,
      kind: 'real',
    })
  }
  return items
}

async function fetchWithTimeout(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'WordEaterNewsBot/0.1 (+https://github.com/a-ayumi/word-eater)' },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

async function fetchWikipediaFeatured() {
  const now = new Date()
  const yyyy = now.getUTCFullYear()
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(now.getUTCDate()).padStart(2, '0')
  const url = `https://ja.wikipedia.org/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`
  const text = await fetchWithTimeout(url)
  const json = JSON.parse(text)
  const articles = json?.mostread?.articles || []
  const items = []
  for (const a of articles.slice(0, 5)) {
    const title = stripHtml(a?.titles?.normalized || a?.title || '').slice(0, 90)
    const extract = stripHtml(a?.extract || '').slice(0, 260)
    if (!title || !extract) continue
    items.push({
      id: `wiki-${Buffer.from(title).toString('base64url').slice(0, 14)}`,
      title: `【注目トピック】${title}`,
      summary: extract,
      body: `${extract}\n\n（Wikipedia 日本語版の注目記事フィードより取得）`,
      category: 'science',
      source: 'Wikipedia 注目記事',
      url: safeHttpsUrl(a?.content_urls?.desktop?.page || ''),
      publishedAt: now.toISOString(),
      kind: 'real',
    })
  }
  return items
}

async function main() {
  const collected = []
  const succeededSources = []

  const results = await Promise.allSettled([
    ...RSS_SOURCES.map(async (src) => {
      const xml = await fetchWithTimeout(src.url)
      const items = parseRssItems(xml, src)
      if (items.length > 0) succeededSources.push(src.name)
      return items
    }),
    (async () => {
      const items = await fetchWikipediaFeatured()
      if (items.length > 0) succeededSources.push('Wikipedia 注目記事')
      return items
    })(),
  ])

  for (const r of results) {
    if (r.status === 'fulfilled') collected.push(...r.value)
  }

  // タイトル重複を除去し新しい順に並べる
  const seen = new Set()
  const unique = []
  for (const item of collected) {
    if (seen.has(item.title)) continue
    seen.add(item.title)
    unique.push(item)
  }
  unique.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  const finalItems = unique.slice(0, MAX_TOTAL_ITEMS)

  if (finalItems.length === 0) {
    console.warn('[fetch-news] ネットワークから記事を取得できませんでした。既存の public/news.json を維持します。')
    return
  }

  const payload = {
    fetchedAt: new Date().toISOString(),
    sources: [...new Set(succeededSources)],
    articles: finalItems,
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true })
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8')
  console.log(`[fetch-news] ${finalItems.length} 件の記事を ${OUT_PATH} に保存しました（取得元: ${payload.sources.join(', ')}）`)
}

main().catch((err) => {
  console.error('[fetch-news] エラー:', err?.message || err)
  process.exitCode = 0
})
