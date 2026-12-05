import type { NewsArticle } from '../data/fallbackNews'

const WIKI_TIMEOUT_MS = 3500

const EXCLUDE_PATTERNS = [
  '曖昧さ回避',
  '一覧',
  'Category:',
  'Template:',
  'Wikipedia:',
  'ファイル:',
  'Help:',
  'Portal:',
]

const STOP_WORDS = new Set([
  'こと',
  'もの',
  'ため',
  'これ',
  'それ',
  'あれ',
  'よう',
  'など',
  'ほか',
  'ところ',
  '記事',
  '詳細',
  '報道',
  '発表',
  '確認',
  '可能',
  '周辺',
  '現在',
  '関係',
  '専門',
  '住民',
  '目撃',
  '現象',
  '影響',
  '原因',
  '不明',
  '連続',
  '発生',
  '指摘',
  '説明',
  '話題',
  '調査',
  '最新',
  '配信',
  '意味',
  '名称',
  '概要',
  '歴史',
  '日本',
  '世界',
])

function isValidRelatedWord(candidate: string, baseWord: string): boolean {
  const s = candidate.replace(/\s*\([^)]*\)\s*/g, '').trim()
  if (s.length < 2 || s.length > 8) return false
  if (s === baseWord || s.includes(baseWord) && s.length === baseWord.length) return false
  if (/^[0-9０-９]+(?:年|月|日|世紀)?$/.test(s)) return false
  if (EXCLUDE_PATTERNS.some((p) => s.includes(p))) return false
  if (STOP_WORDS.has(s)) return false
  // 日本語または英数字の一般的な名詞らしきものだけを通す
  return /^[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9fffa-zA-Z0-9ー]+$/.test(s)
}

interface WikiQueryResponse {
  query?: {
    pages?: Record<
      string,
      {
        missing?: string
        title?: string
        extract?: string
        links?: Array<{ title?: string }>
      }
    >
  }
}

/**
 * 無料・CORS 対応の Wikipedia 日本語 API（origin=*）を使って、
 * 未知の自由入力語から関連する連鎖概念を最大 6 語リアルタイム取得する。
 */
export async function fetchWikipediaRelatedWords(rawWord: string): Promise<string[]> {
  const word = rawWord.trim()
  if (!word) return []

  const url =
    'https://ja.wikipedia.org/w/api.php' +
    `?action=query&format=json&origin=*&redirects=1&prop=extracts|links` +
    `&exintro=1&explaintext=1&plnamespace=0&pllimit=24&titles=${encodeURIComponent(word)}`

  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), WIKI_TIMEOUT_MS)

  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) return []
    const data = (await res.json()) as WikiQueryResponse
    const pages = data?.query?.pages
    if (!pages || typeof pages !== 'object') return []

    const picked = new Set<string>()
    for (const page of Object.values(pages)) {
      if (!page || 'missing' in page) continue

      if (Array.isArray(page.links)) {
        for (const lk of page.links) {
          const clean = (lk?.title ?? '').replace(/\s*\([^)]*\)\s*/g, '').trim()
          if (isValidRelatedWord(clean, word)) {
            picked.add(clean)
            if (picked.size >= 6) break
          }
        }
      }

      if (picked.size < 6 && typeof page.extract === 'string') {
        const candidates = [
          ...(page.extract.match(/[ァ-ヶー]{3,8}/g) ?? []),
          ...(page.extract.match(/[一-龥]{2,5}/g) ?? []),
        ]
        for (const c of candidates) {
          if (isValidRelatedWord(c, word)) {
            picked.add(c)
            if (picked.size >= 6) break
          }
        }
      }
    }

    return [...picked].slice(0, 6)
  } catch {
    return []
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * オフライン時や Wikipedia 未ヒット時の同期フォールバック：
 * 記事内で対象語と同じ文・近傍に登場した重要名詞（共起語）を最大 4 語抽出する。
 */
export function extractLocalCooccurrenceWords(
  rawWord: string,
  articles: readonly NewsArticle[],
): string[] {
  const word = rawWord.trim()
  if (!word) return []

  const freq = new Map<string, number>()

  for (const art of articles) {
    const full = `${art.title}。${art.summary}。${art.body}`
    if (!full.includes(word)) continue
    const sentences = full.split(/[。！？\n]+/)
    for (const sent of sentences) {
      if (!sent.includes(word)) continue
      const tokens = [
        ...(sent.match(/[ァ-ヶー]{3,7}/g) ?? []),
        ...(sent.match(/[一-龥]{2,4}/g) ?? []),
      ]
      for (const tok of tokens) {
        if (!isValidRelatedWord(tok, word)) continue
        freq.set(tok, (freq.get(tok) ?? 0) + 1)
      }
    }
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k)
}
