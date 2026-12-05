import { DEVILS, getDevilById } from '../data/devils'
import type { NewsArticle } from '../data/fallbackNews'
import { matchKnownDevilByWord, normalizeConceptWord } from './fear'

export type ErasureStyle = 'redact' | 'blank' | 'glitch'

export interface ErasureToken {
  type: 'text' | 'erased'
  text: string
  devilId?: string
  concept?: string
}

export interface ErasureMatcher {
  eatenIds: ReadonlySet<string>
  customWords: ReadonlySet<string>
  regex: RegExp | null
  wordToConcept: Map<string, { devilId?: string; concept: string }>
  numberEaten: boolean
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 捕食済みの既知悪魔＋自由入力で捕食したカスタム概念語から、最長一致マッチャーを構築する。
 */
export function buildErasureMatcher(
  eatenIds: ReadonlySet<string>,
  customWords: ReadonlySet<string> = new Set(),
): ErasureMatcher {
  const wordToConcept = new Map<string, { devilId?: string; concept: string }>()
  const words: string[] = []

  for (const devil of DEVILS) {
    if (!eatenIds.has(devil.id)) continue
    for (const w of devil.words) {
      if (!w) continue
      const key = w.toLowerCase()
      if (!wordToConcept.has(key)) {
        wordToConcept.set(key, { devilId: devil.id, concept: devil.concept })
        words.push(w)
      }
    }
  }

  for (const cw of customWords) {
    const clean = normalizeConceptWord(cw)
    if (!clean) continue
    const key = clean.toLowerCase()
    if (!wordToConcept.has(key)) {
      wordToConcept.set(key, { devilId: `custom:${clean}`, concept: clean })
      words.push(clean)
    }
  }

  words.sort((a, b) => b.length - a.length)

  const numberEaten = eatenIds.has('number')
  const parts = words.map(escapeRegExp)
  if (numberEaten) {
    parts.push('[0-9０-９]+(?:\\.[0-9０-９]+)?')
  }

  const regex = parts.length > 0 ? new RegExp(`(${parts.join('|')})`, 'gi') : null
  return { eatenIds, customWords, regex, wordToConcept, numberEaten }
}

export function tokenizeErasedText(text: string, matcher: ErasureMatcher): ErasureToken[] {
  if (!text || !matcher.regex) {
    return [{ type: 'text', text }]
  }

  const tokens: ErasureToken[] = []
  let lastIndex = 0
  matcher.regex.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = matcher.regex.exec(text)) !== null) {
    const start = match.index
    const matched = match[0]
    if (!matched) {
      matcher.regex.lastIndex += 1
      continue
    }
    if (start > lastIndex) {
      tokens.push({ type: 'text', text: text.slice(lastIndex, start) })
    }
    const lower = matched.toLowerCase()
    const info = matcher.wordToConcept.get(lower)
    const devilId = info?.devilId ?? (matcher.numberEaten ? 'number' : undefined)
    const concept =
      info?.concept ?? (devilId ? getDevilById(devilId)?.concept : undefined) ?? '概念'
    tokens.push({
      type: 'erased',
      text: matched,
      devilId,
      concept,
    })
    lastIndex = start + matched.length
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', text: text.slice(lastIndex) })
  }
  return tokens
}

export function countErasedInText(text: string, matcher: ErasureMatcher): { hits: number; chars: number } {
  if (!text || !matcher.regex) return { hits: 0, chars: 0 }
  let hits = 0
  let chars = 0
  matcher.regex.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = matcher.regex.exec(text)) !== null) {
    if (!match[0]) {
      matcher.regex.lastIndex += 1
      continue
    }
    hits += 1
    chars += match[0].length
  }
  return { hits, chars }
}

const GLITCH_GLYPHS = '░▒▓╳◇□'

function makeGlitchString(len: number): string {
  let out = ''
  for (let i = 0; i < Math.max(1, len); i += 1) {
    out += GLITCH_GLYPHS[(i * 7 + len * 3) % GLITCH_GLYPHS.length]
  }
  return out
}

/**
 * innerHTML を一切使わず、安全な DOM ノードだけで概念消滅テキストを描画する。
 */
export function renderErasedInto(
  el: HTMLElement,
  text: string,
  matcher: ErasureMatcher,
  style: ErasureStyle,
  highlightKey?: string,
): number {
  el.textContent = ''
  const tokens = tokenizeErasedText(text, matcher)
  let hitCount = 0

  for (const tok of tokens) {
    if (tok.type === 'text') {
      el.appendChild(document.createTextNode(tok.text))
      continue
    }
    hitCount += 1
    const span = document.createElement('span')
    span.className = `erased-token erased-${style}`
    if (highlightKey && tok.devilId === highlightKey) {
      span.classList.add('erased-fresh')
    }
    span.setAttribute('aria-label', '消滅した概念')
    span.title = `消失概念：${tok.concept ?? '不明'}`

    if (style === 'redact') {
      span.textContent = '█'.repeat(Math.max(1, Math.min(8, tok.text.length)))
    } else if (style === 'blank') {
      span.textContent = '\u3000'.repeat(Math.max(1, Math.min(5, tok.text.length)))
    } else {
      span.textContent = makeGlitchString(Math.min(8, tok.text.length))
    }
    el.appendChild(span)
  }

  return hitCount
}

export interface WorldErasureStats {
  totalHits: number
  totalErasedChars: number
  totalChars: number
  affectedArticles: number
  collapsePercent: number
}

export function computeWorldErasureStats(
  articles: readonly NewsArticle[],
  matcher: ErasureMatcher,
): WorldErasureStats {
  let totalHits = 0
  let totalErasedChars = 0
  let totalChars = 0
  let affectedArticles = 0

  for (const a of articles) {
    const combined = `${a.title}\n${a.summary}\n${a.body}`
    totalChars += combined.length
    const { hits, chars } = countErasedInText(combined, matcher)
    if (hits > 0) affectedArticles += 1
    totalHits += hits
    totalErasedChars += chars
  }

  const rawRatio = totalChars > 0 ? (totalErasedChars / totalChars) * 100 : 0
  const collapsePercent = Math.min(100, Math.round(rawRatio * 5.2 * 10) / 10)
  return {
    totalHits,
    totalErasedChars,
    totalChars,
    affectedArticles,
    collapsePercent,
  }
}

export function previewDevilImpact(articles: readonly NewsArticle[], devilId: string): number {
  const matcher = buildErasureMatcher(new Set([devilId]))
  let total = 0
  for (const a of articles) {
    total += countErasedInText(`${a.title}\n${a.summary}\n${a.body}`, matcher).hits
  }
  return total
}

/**
 * 自由入力や候補選択した任意の単語を捕食した時、現在の紙面全体から何箇所消えるかを計算する。
 */
export function previewConceptWordImpact(articles: readonly NewsArticle[], rawWord: string): number {
  const clean = normalizeConceptWord(rawWord)
  if (!clean) return 0
  const known = matchKnownDevilByWord(clean)
  const matcher = known
    ? buildErasureMatcher(new Set([known.id]))
    : buildErasureMatcher(new Set(), new Set([clean]))
  let total = 0
  for (const a of articles) {
    total += countErasedInText(`${a.title}\n${a.summary}\n${a.body}`, matcher).hits
  }
  return total
}
