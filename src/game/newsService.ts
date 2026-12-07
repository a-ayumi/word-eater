import { DEVILS } from '../data/devils'
import { buildFallbackArticles, type NewsArticle } from '../data/fallbackNews'
import { collectActiveRippleState } from '../data/rippleGraph'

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

function sanitizeSingleLine(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return ''
  return val
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

/**
 * 本文の段落改行（\n\n）を潰さずに綺麗に保ちつつ、HTMLタグや余分な空白を除去する。
 */
function sanitizeBody(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return ''
  const paragraphs = val
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
  return paragraphs.join('\n\n').slice(0, maxLen)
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
    val === 'occult'
  ) {
    return val
  }
  return 'top'
}

/**
 * 悪魔が裏で引き起こしている事件記事を、普通の報道・怪異記事と完全に同じ形式で生成する。
 */
export function buildDevilIncidentArticles(nowMs: number = Date.now()): NewsArticle[] {
  return DEVILS.map((d) => ({
    id: `devil-news-${d.id}`,
    title: d.news.title,
    summary: d.news.summary,
    body: d.news.body,
    category: d.news.category,
    source: d.news.source,
    url: '',
    publishedAt: new Date(nowMs - d.news.minutesAgo * 60_000).toISOString(),
    kind: 'devil_incident',
    devilId: d.id,
  }))
}

/**
 * 捕食によって改変された世界情勢を伝える「世界改変号外記事」を生成する。
 */
export function buildWorldHeadlineArticles(
  eatenDevilIds: ReadonlySet<string>,
  nowMs: number = Date.now(),
): NewsArticle[] {
  if (eatenDevilIds.size === 0) return []
  const ripple = collectActiveRippleState(eatenDevilIds)
  return ripple.worldHeadlines.map((entry, idx) => ({
    id: entry.template.id,
    title: entry.template.title,
    summary: entry.template.summary,
    body: entry.template.body,
    category: entry.template.category,
    source: entry.template.source,
    url: '',
    publishedAt: new Date(nowMs - (idx + 1) * 60_000).toISOString(),
    kind: 'world_ripple',
  }))
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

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
  for (const a of rawList.slice(0, 3)) {
    const title = sanitizeSingleLine(a?.titles?.normalized || a?.title, 80)
    const extract = sanitizeSingleLine(a?.extract, 240)
    if (!title || !extract || extract.length < 28) continue
    items.push({
      id: `live-wiki-${encodeURIComponent(title).slice(0, 18)}`,
      title: `注目キーワード解説：「${title}」に関心集まる`,
      summary: extract,
      body: `${extract}\n\nオンライン百科事典の閲覧ランキングでも上位に入り、関連語句の検索が増えている。`,
      category: 'science',
      source: 'Wikipedia 注目',
      url: sanitizeHttpsUrl(a?.content_urls?.desktop?.page),
      publishedAt: now.toISOString(),
      kind: 'real',
    })
  }
  return items
}

/**
 * 一般ニュース＋スピ系・オカルト系・ムー系・怪異系ニュース＋悪魔の事件記事を
 * 外見上まったく区別できない自然なタイムラインとして統合する。
 */
export async function loadAllNews(includeBrowserLive = true): Promise<NewsLoadResult> {
  const nowMs = Date.now()
  const realArticles: NewsArticle[] = []
  const sources: string[] = []
  let fetchedAt = new Date(nowMs).toISOString()
  let liveConnected = false

  // 1. 静的配信 ./news.json（GitHub Actions で 1 時間おき定期取得・キャッシュ回避）
  const staticData = await fetchJsonWithTimeout<StaticNewsJson>(`./news.json?t=${nowMs}`, 3000)
  if (staticData && Array.isArray(staticData.articles)) {
    for (const raw of staticData.articles) {
      const title = sanitizeSingleLine(raw.title, 110)
      if (!title) continue
      const summary = sanitizeSingleLine(raw.summary, 240) || title
      const body = sanitizeBody(raw.body, 1400) || summary
      realArticles.push({
        id: sanitizeSingleLine(raw.id, 64) || `json-${realArticles.length}`,
        title,
        summary,
        body,
        category: sanitizeCategory(raw.category),
        source: sanitizeSingleLine(raw.source, 32) || '公開ニュース',
        url: sanitizeHttpsUrl(raw.url),
        publishedAt:
          typeof raw.publishedAt === 'string' && Number.isFinite(Date.parse(raw.publishedAt))
            ? raw.publishedAt
            : fetchedAt,
        kind: 'real',
      })
    }
    if (Array.isArray(staticData.sources)) {
      for (const s of staticData.sources) {
        const clean = sanitizeSingleLine(s, 36)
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
      sources.push('Wikipedia 注目')
      liveConnected = true
    }
  }

  // 3. オカルト・一般記事の充実度を保つためフォールバック記事を補完マージ
  const fallbacks = buildFallbackArticles(nowMs)
  const existingTitles = new Set(realArticles.map((a) => a.title))
  const occultRealCount = realArticles.filter((a) => a.category === 'occult').length

  for (const fb of fallbacks) {
    if (existingTitles.has(fb.title)) continue
    const isSmallDecoy = fb.id.startsWith('fb-small-')
    if (
      realArticles.length < 14 ||
      isSmallDecoy ||
      (fb.category === 'occult' && occultRealCount < 4)
    ) {
      realArticles.push(fb)
      existingTitles.add(fb.title)
    }
  }
  if (sources.length === 0) {
    sources.push('DAILY PULSE 配信網')
  }

  // 4. 悪魔の事件記事を自然な時系列で混ぜ込む
  const incidentArticles = buildDevilIncidentArticles(nowMs)
  const merged = [...realArticles, ...incidentArticles]
  merged.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))

  return {
    articles: merged,
    sources: [...new Set(sources)],
    fetchedAt,
    liveConnected,
  }
}
