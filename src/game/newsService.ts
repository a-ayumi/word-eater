import { DEVILS } from '../data/devils'
import { buildFallbackArticles, type NewsArticle } from '../data/fallbackNews'

export interface NewsLoadResult {
  articles: NewsArticle[]
  sources: string[]
  fetchedAt: string
  liveConnected: boolean
}

interface StaticNewsJson {
  fetchedAt?: string
  sources?: string[]
  articles?: Array<Partial<NewsArticle>>
}

const LIVE_FETCH_TIMEOUT_MS = 4500

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return ''
  return val.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

function sanitizeHttpsUrl(val: unknown): string {
  if (typeof val !== 'string') return ''
  const s = val.trim()
  return s.startsWith('https://') ? s : ''
}

function sanitizeCategory(val: unknown): NewsArticle['category'] {
  if (
    val === 'top' ||
    val === 'society' ||
    val === 'economy' ||
    val === 'science' ||
    val === 'world' ||
    val === 'anomaly'
  ) {
    return val
  }
  return 'top'
}

/**
 * 悪魔の「異変記事」を普通のニュース形式に変換して生成する。
 */
export function buildDevilAnomalyArticles(nowMs: number = Date.now()): NewsArticle[] {
  const bossMap = new Map<string, string>()
  for (const boss of DEVILS) {
    if (boss.tier !== 'boss') continue
    for (const c of boss.counters) {
      bossMap.set(c.devilId, boss.id)
    }
  }

  return DEVILS.map((d) => ({
    id: `devil-news-${d.id}`,
    title: d.news.title,
    summary: d.news.summary,
    body: d.news.body,
    category: d.news.category,
    source: d.news.source,
    url: '',
    publishedAt: new Date(nowMs - d.news.minutesAgo * 60_000).toISOString(),
    kind: 'anomaly',
    devilId: d.id,
    hintForBossId: bossMap.get(d.id),
  }))
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * ブラウザから直接取得できる無料・CORS対応ソース（Wikipedia 日本語 注目記事フィード）。
 * オフラインやネットワーク制限環境では静かに null を返す。
 */
async function fetchWikipediaLiveArticles(): Promise<NewsArticle[]> {
  const now = new Date()
  const yyyy = now.getUTCFullYear()
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(now.getUTCDate()).padStart(2, '0')
  const url = `https://ja.wikipedia.org/api/rest_v1/feed/featured/${yyyy}/${mm}/${dd}`

  interface WikiResp {
    mostread?: {
      articles?: Array<{
        title?: string
        titles?: { normalized?: string }
        extract?: string
        content_urls?: { desktop?: { page?: string } }
      }>
    }
  }

  const data = await fetchJsonWithTimeout<WikiResp>(url, LIVE_FETCH_TIMEOUT_MS)
  const rawList = data?.mostread?.articles
  if (!Array.isArray(rawList)) return []

  const items: NewsArticle[] = []
  for (const a of rawList.slice(0, 4)) {
    const title = sanitizeText(a?.titles?.normalized || a?.title, 90)
    const extract = sanitizeText(a?.extract, 240)
    if (!title || !extract) continue
    items.push({
      id: `live-wiki-${encodeURIComponent(title).slice(0, 18)}`,
      title: `【話題トピック】${title}`,
      summary: extract,
      body: `${extract}\n\n（Wikipedia 日本語版・本日の注目記事フィードよりリアルタイム取得）`,
      category: 'science',
      source: 'Wikipedia ライブ',
      url: sanitizeHttpsUrl(a?.content_urls?.desktop?.page),
      publishedAt: now.toISOString(),
      kind: 'real',
    })
  }
  return items
}

/**
 * マルチソース無料ニュースを統合読み込みする：
 * 1. GitHub Actions で定期生成された ./news.json（NHK / Google News / はてブ等）
 * 2. ブラウザ直接取得の無料 API（Wikipedia 日本語、任意）
 * 3. オフライン補完用フォールバック記事
 * 4. 悪魔の異変記事を自然な時系列で混入
 */
export async function loadAllNews(includeBrowserLive = true): Promise<NewsLoadResult> {
  const nowMs = Date.now()
  const realArticles: NewsArticle[] = []
  const sources: string[] = []
  let fetchedAt = new Date(nowMs).toISOString()
  let liveConnected = false

  // 1. 静的配信 ./news.json
  const staticData = await fetchJsonWithTimeout<StaticNewsJson>('./news.json', 3000)
  if (staticData && Array.isArray(staticData.articles)) {
    for (const raw of staticData.articles) {
      const title = sanitizeText(raw.title, 120)
      if (!title) continue
      const summary = sanitizeText(raw.summary, 280) || title
      const body = sanitizeText(raw.body, 1200) || summary
      realArticles.push({
        id: sanitizeText(raw.id, 64) || `json-${realArticles.length}`,
        title,
        summary,
        body,
        category: sanitizeCategory(raw.category),
        source: sanitizeText(raw.source, 40) || '公開ニュース',
        url: sanitizeHttpsUrl(raw.url),
        publishedAt: typeof raw.publishedAt === 'string' && Number.isFinite(Date.parse(raw.publishedAt))
          ? raw.publishedAt
          : fetchedAt,
        kind: 'real',
      })
    }
    if (Array.isArray(staticData.sources)) {
      for (const s of staticData.sources) {
        const clean = sanitizeText(s, 40)
        if (clean) sources.push(clean)
      }
    }
    if (typeof staticData.fetchedAt === 'string') {
      fetchedAt = staticData.fetchedAt
    }
    if (realArticles.length > 0) liveConnected = true
  }

  // 2. ブラウザ直接取得（Wikipedia 日本語 REST API）
  if (includeBrowserLive) {
    const wikiItems = await fetchWikipediaLiveArticles()
    if (wikiItems.length > 0) {
      realArticles.unshift(...wikiItems)
      sources.push('Wikipedia ライブ')
      liveConnected = true
    }
  }

  // 3. 記事数が少なければフォールバック記事で補完
  if (realArticles.length < 10) {
    const fallbacks = buildFallbackArticles(nowMs)
    const existingTitles = new Set(realArticles.map((a) => a.title))
    for (const fb of fallbacks) {
      if (!existingTitles.has(fb.title)) {
        realArticles.push(fb)
      }
    }
    if (sources.length === 0) {
      sources.push('DAILY PULSE 配信網（内蔵フィード）')
    }
  }

  // 4. 悪魔の異変記事を自然な時系列で混ぜ込む
  const anomalyArticles = buildDevilAnomalyArticles(nowMs)
  const merged = [...realArticles, ...anomalyArticles]
  merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))

  return {
    articles: merged,
    sources: [...new Set(sources)],
    fetchedAt,
    liveConnected,
  }
}
