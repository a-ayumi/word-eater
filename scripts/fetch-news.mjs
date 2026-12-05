#!/usr/bin/env node
/**
 * 無料の公開ニュースソース（NHK / 気象庁防災情報 / Google News / GIGAZINE / ITmedia /
 * スピ・オカルト・ムー・怪異 RSS / カラパイア / Wikipedia REST API）から最新記事を取得し、
 * 複数段落の自然な報道文体に整えて public/news.json を更新するゼロ依存スクリプト。
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const OUT_PATH = path.resolve('public/news.json')
const FETCH_TIMEOUT_MS = 9500
const MAX_ITEMS_PER_SOURCE = 6
const MAX_TOTAL_ITEMS = 48

const RSS_SOURCES = [
  // 一般ニュース＋長文公式気象概況＋テック・読み物メディア
  { name: 'NHK 主要', category: 'top', kind: 'nhk', url: 'https://www3.nhk.or.jp/rss/news/cat0.xml' },
  { name: 'NHK 社会', category: 'society', kind: 'nhk', url: 'https://www3.nhk.or.jp/rss/news/cat1.xml' },
  { name: 'NHK 経済', category: 'economy', kind: 'nhk', url: 'https://www3.nhk.or.jp/rss/news/cat5.xml' },
  { name: 'NHK 科学', category: 'science', kind: 'nhk', url: 'https://www3.nhk.or.jp/rss/news/cat3.xml' },
  { name: 'NHK 国際', category: 'world', kind: 'nhk', url: 'https://www3.nhk.or.jp/rss/news/cat6.xml' },
  { name: '気象庁 防災情報', category: 'society', kind: 'jma', url: 'https://www.data.jma.go.jp/developer/xml/feed/regular.xml' },
  { name: 'Google News', category: 'top', kind: 'gnews', url: 'https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja' },
  { name: 'GIGAZINE', category: 'science', kind: 'blog', url: 'https://gigazine.net/news/rss_2.0/' },
  { name: 'ITmedia NEWS', category: 'science', kind: 'blog', url: 'https://rss.itmedia.co.jp/rss/2.0/news_bursts.xml' },

  // スピ系・オカルト系・ムー系・怪異系（無料公開フィード）
  {
    name: '怪異・都市伝説フィード',
    category: 'occult',
    kind: 'gnews',
    url: 'https://news.google.com/rss/search?q=%E6%80%AA%E7%95%B0+OR+%E9%83%BD%E5%B8%82%E4%BC%9D%E8%AA%AC+OR+UFO+OR+%E6%9C%AA%E7%A2%BA%E8%AA%8D&hl=ja&gl=JP&ceid=JP:ja',
  },
  {
    name: 'スピリチュアル・オカルト',
    category: 'occult',
    kind: 'gnews',
    url: 'https://news.google.com/rss/search?q=%E3%82%B9%E3%83%94%E3%83%AA%E3%83%81%E3%83%A5%E3%82%A2%E3%83%AB+OR+%E3%82%AA%E3%82%AB%E3%83%AB%E3%83%88+OR+%E3%83%91%E3%83%AF%E3%83%BC%E3%82%B9%E3%83%9D%E3%83%83%E3%83%88+OR+%E5%BF%83%E9%9C%8A&hl=ja&gl=JP&ceid=JP:ja',
  },
  {
    name: 'ムー・古代ミステリー',
    category: 'occult',
    kind: 'gnews',
    url: 'https://news.google.com/rss/search?q=%E6%9C%88%E5%88%8A%E3%83%A0%E3%83%BC+OR+%E5%8F%A4%E4%BB%A3%E6%96%87%E6%98%8E+OR+%E3%82%AA%E3%83%BC%E3%83%91%E3%83%BC%E3%83%84+OR+%E8%B6%85%E5%B8%B8%E7%8F%BE%E8%B1%A1&hl=ja&gl=JP&ceid=JP:ja',
  },
  { name: 'カラパイア', category: 'occult', kind: 'blog', url: 'https://karapaia.com/feed' },
  { name: 'はてブ 科学・IT', category: 'science', kind: 'hatena', url: 'https://b.hatena.ne.jp/hotentry/it.rss' },
]

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ensp;|&emsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&hellip;/gi, '…')
    .replace(/&mdash;|&ndash;/gi, '—')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      const code = parseInt(h, 16)
      return code === 0xa0 ? ' ' : String.fromCodePoint(code)
    })
    .replace(/&#(\d+);/g, (_, d) => {
      const code = parseInt(d, 10)
      return code === 160 ? ' ' : String.fromCodePoint(code)
    })
}

function stripHtmlKeepParagraphs(str) {
  const decoded = decodeEntities(decodeEntities(str))
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|br|li|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/続きを読む.*$/gm, '')
    .split(/\n+/)
    .map((line) => line.replace(/[ \t\r]+/g, ' ').replace(/\u3000+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n\n')
}

function stripHtmlSingleLine(str) {
  return stripHtmlKeepParagraphs(str).replace(/\n+/g, ' ').trim()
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

function extractAtomLink(block) {
  const m = block.match(/<link[^>]+href=["']([^"']+)["']/i)
  return m ? m[1] : ''
}

function ensureSentenceEnd(text) {
  const t = text.trim()
  if (!t) return ''
  if (/[。！？.!?…]$/.test(t)) return t
  return `${t}。`
}

function formatParagraphs(rawText, maxChars) {
  const clipped = rawText.slice(0, maxChars)
  const existing = clipped
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)

  if (existing.length >= 2) {
    return existing.map(ensureSentenceEnd).join('\n\n')
  }

  // 1段落が長い場合は句点「。」で自然な2段落に区切る
  const single = existing[0] || ''
  if (single.length < 130) return ensureSentenceEnd(single)
  const mid = Math.floor(single.length * 0.52)
  const splitIdx = single.indexOf('。', mid - 35)
  if (splitIdx > 40 && splitIdx < single.length - 30) {
    const p1 = single.slice(0, splitIdx + 1).trim()
    const p2 = single.slice(splitIdx + 1).trim()
    return `${p1}\n\n${ensureSentenceEnd(p2)}`
  }
  return ensureSentenceEnd(single)
}

function parseFeedItems(xml, source) {
  const items = []
  const rssBlocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || []
  const atomBlocks =
    rssBlocks.length === 0 ? xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) || [] : []
  const blocks = rssBlocks.length > 0 ? rssBlocks : atomBlocks
  const maxForThisSource = source.kind === 'jma' ? 4 : MAX_ITEMS_PER_SOURCE

  for (const block of blocks.slice(0, maxForThisSource)) {
    let rawTitle = stripHtmlSingleLine(extractTag(block, 'title'))
    if (!rawTitle) continue

    let publisher = source.name
    if (source.kind === 'gnews') {
      const idx = rawTitle.lastIndexOf(' - ')
      if (idx > 8 && rawTitle.length - idx < 32) {
        const extractedPub = rawTitle.slice(idx + 3).trim()
        rawTitle = rawTitle.slice(0, idx).trim()
        if (extractedPub) publisher = extractedPub
      }
      const sourceTag = stripHtmlSingleLine(extractTag(block, 'source'))
      if (sourceTag) publisher = sourceTag
    }

    const title = rawTitle.slice(0, 105)
    const rawDesc =
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content') ||
      extractTag(block, 'description') ||
      extractTag(block, 'summary')
    let cleanBodyRaw = stripHtmlKeepParagraphs(rawDesc)

    if (source.kind === 'gnews') {
      const normalizedTitle = title.replace(/\s+/g, '')
      const normalizedDesc = cleanBodyRaw.replace(/\s+/g, '')
      if (
        !cleanBodyRaw ||
        normalizedDesc.startsWith(normalizedTitle.slice(0, 18)) ||
        cleanBodyRaw.includes(publisher)
      ) {
        cleanBodyRaw = ''
      }
    }

    const link = safeHttpsUrl(stripHtmlSingleLine(extractTag(block, 'link')) || extractAtomLink(block))
    const pubDateRaw = stripHtmlSingleLine(
      extractTag(block, 'pubDate') ||
        extractTag(block, 'dc:date') ||
        extractTag(block, 'updated') ||
        extractTag(block, 'published'),
    )
    const parsedTime = Date.parse(pubDateRaw)
    const publishedAt = Number.isFinite(parsedTime)
      ? new Date(parsedTime).toISOString()
      : new Date().toISOString()

    const singleLineSummary = cleanBodyRaw.replace(/\n+/g, ' ').trim()
    const summary = singleLineSummary
      ? ensureSentenceEnd(singleLineSummary.slice(0, 210))
      : `${publisher}が報じた最新トピック。詳しい経緯や関係者の見解は元記事で確認できる。`

    let body = ''
    if (cleanBodyRaw) {
      const formatted = formatParagraphs(cleanBodyRaw, 540)
      body =
        source.kind === 'jma'
          ? `${formatted}\n\n気象庁発表の公式気象・防災概況フィードより抜粋。今後の気象変化や警報・注意報の発表状況に留意されたい。`
          : `${formatted}\n\n${publisher}の公開フィードより要点を抜粋した。本件の背景や詳しい全文は下の元記事リンクから確認できる。`
    } else {
      body = `${ensureSentenceEnd(title)}\n\n${publisher}より配信された最新記事。詳しい背景や関係者の見解については、下記の元記事ページを参照されたい。`
    }

    items.push({
      id: `rss-${source.category}-${Buffer.from(title).toString('base64url').slice(0, 14)}`,
      title: source.kind === 'jma' ? `【気象庁】${title}` : title,
      summary,
      body,
      category: source.category,
      source: publisher.slice(0, 28),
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
      headers: {
        'User-Agent': 'WordEaterNewsBot/0.3 (+https://github.com/a-ayumi/word-eater)',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json;q=0.9, */*;q=0.8',
      },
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
    const title = stripHtmlSingleLine(a?.titles?.normalized || a?.title || '').slice(0, 80)
    const extract = stripHtmlSingleLine(a?.extract || '').slice(0, 380)
    if (!title || !extract || extract.length < 30) continue
    items.push({
      id: `wiki-${Buffer.from(title).toString('base64url').slice(0, 14)}`,
      title: `注目キーワード解説：「${title}」に関心集まる`,
      summary: ensureSentenceEnd(extract.slice(0, 180)),
      body: `${formatParagraphs(extract, 380)}\n\nオンライン百科事典の閲覧ランキングでも上位に入り、関連語句の検索が増えている。`,
      category: 'science',
      source: 'Wikipedia 注目',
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
      const items = parseFeedItems(xml, src)
      if (items.length > 0) succeededSources.push(src.name)
      return items
    }),
    (async () => {
      const items = await fetchWikipediaFeatured()
      if (items.length > 0) succeededSources.push('Wikipedia 注目')
      return items
    })(),
  ])

  for (const r of results) {
    if (r.status === 'fulfilled') collected.push(...r.value)
  }

  const seen = new Set()
  const unique = []
  for (const item of collected) {
    if (seen.has(item.title)) continue
    seen.add(item.title)
    unique.push(item)
  }
  unique.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))

  const occultItems = unique.filter((i) => i.category === 'occult').slice(0, 16)
  const generalItems = unique
    .filter((i) => i.category !== 'occult')
    .slice(0, MAX_TOTAL_ITEMS - occultItems.length)
  const finalItems = [...generalItems, ...occultItems].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  )

  if (finalItems.length === 0) {
    console.warn(
      '[fetch-news] ネットワークから記事を取得できませんでした。既存の public/news.json を維持します。',
    )
    return
  }

  const payload = {
    fetchedAt: new Date().toISOString(),
    sources: [...new Set(succeededSources)],
    articles: finalItems,
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true })
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8')
  console.log(
    `[fetch-news] ${finalItems.length} 件（うち不思議・怪異 ${occultItems.length} 件）を保存（取得元: ${payload.sources.join(', ')}）`,
  )
}

main().catch((err) => {
  console.error('[fetch-news] エラー:', err?.message || err)
  process.exitCode = 0
})
