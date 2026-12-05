import { DEVILS, getDevilById } from '../data/devils'
import type { NewsArticle } from '../data/fallbackNews'
import { collectActiveRippleState } from '../data/rippleGraph'
import { matchKnownDevilByWord, normalizeConceptWord } from './fear'

export type ErasureStyle = 'redact' | 'blank' | 'glitch'

export interface ErasureToken {
  type: 'text' | 'erased' | 'rewrite'
  text: string
  replacement?: string
  devilId?: string
  concept?: string
  isCascade?: boolean
}

export interface ErasureMatcherOptions {
  paradoxRewriteEnabled?: boolean
  muteQuotes?: boolean
}

export interface ErasureMatcher {
  eatenIds: ReadonlySet<string>
  customWords: ReadonlySet<string>
  regex: RegExp | null
  wordToConcept: Map<string, { devilId?: string; concept: string; isCascade: boolean }>
  rewriteMap: Map<string, { to: string; devilId: string; concept: string }>
  numberEaten: boolean
  muteQuotes: boolean
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 捕食済みの既知悪魔＋自由入力ワード＋連鎖波及語＋辻褄合わせ言い換えから、
 * 多重置換を起こさない 1 パスの最長一致マッチャーを構築する。
 */
export function buildErasureMatcher(
  eatenIds: ReadonlySet<string>,
  customWords: ReadonlySet<string> = new Set(),
  dynamicCascades: Readonly<Record<string, string[]>> = {},
  options: ErasureMatcherOptions = {},
): ErasureMatcher {
  const wordToConcept = new Map<string, { devilId?: string; concept: string; isCascade: boolean }>()
  const rewriteMap = new Map<string, { to: string; devilId: string; concept: string }>()
  const allPatterns: string[] = []
  const seenPatternKeys = new Set<string>()

  const ripple = collectActiveRippleState(eatenIds, customWords, dynamicCascades)
  const paradoxEnabled = options.paradoxRewriteEnabled !== false

  // 1. 辻褄合わせ言い換えルール（優先して1パス置換する）
  if (paradoxEnabled) {
    for (const [from, rw] of ripple.rewrites.entries()) {
      const key = from.toLowerCase()
      if (!rewriteMap.has(key)) {
        rewriteMap.set(key, { to: rw.to, devilId: rw.key, concept: rw.concept })
        if (!seenPatternKeys.has(key)) {
          seenPatternKeys.add(key)
          allPatterns.push(from)
        }
      }
    }
  }

  // 2. 既知悪魔の直接ワード
  for (const devil of DEVILS) {
    if (!eatenIds.has(devil.id)) continue
    for (const w of devil.words) {
      if (!w) continue
      const key = w.toLowerCase()
      if (!wordToConcept.has(key)) {
        wordToConcept.set(key, { devilId: devil.id, concept: devil.concept, isCascade: false })
      }
      if (!seenPatternKeys.has(key)) {
        seenPatternKeys.add(key)
        allPatterns.push(w)
      }
    }
  }

  // 3. カスタム捕食ワード
  for (const cw of customWords) {
    const clean = normalizeConceptWord(cw)
    if (!clean) continue
    const key = clean.toLowerCase()
    if (!wordToConcept.has(key)) {
      wordToConcept.set(key, { devilId: `custom:${clean}`, concept: clean, isCascade: false })
    }
    if (!seenPatternKeys.has(key)) {
      seenPatternKeys.add(key)
      allPatterns.push(clean)
    }
  }

  // 4. 連鎖波及ワード（手組＋Wikipedia動的連鎖）
  for (const [lowerKey, info] of ripple.cascadeWords.entries()) {
    if (!lowerKey || rewriteMap.has(lowerKey)) continue
    if (!wordToConcept.has(lowerKey)) {
      wordToConcept.set(lowerKey, {
        devilId: info.key,
        concept: info.concept,
        isCascade: true,
      })
    }
    if (!seenPatternKeys.has(lowerKey)) {
      seenPatternKeys.add(lowerKey)
      allPatterns.push(lowerKey)
    }
  }

  // 長い語彙から最長一致させる（例：「スマートフォン」→「黒いガラス板」が「スマホ」より先）
  allPatterns.sort((a, b) => b.length - a.length)

  const numberEaten = eatenIds.has('number')
  const parts = allPatterns.map(escapeRegExp)
  if (numberEaten) {
    parts.push('[0-9０-９]+(?:\\.[0-9０-９]+)?')
  }

  const regex = parts.length > 0 ? new RegExp(`(${parts.join('|')})`, 'gi') : null
  return {
    eatenIds,
    customWords,
    regex,
    wordToConcept,
    rewriteMap,
    numberEaten,
    muteQuotes: Boolean(options.muteQuotes),
  }
}

function tokenizeSegment(text: string, matcher: ErasureMatcher, out: ErasureToken[]): void {
  if (!text) return
  if (!matcher.regex) {
    out.push({ type: 'text', text })
    return
  }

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
      out.push({ type: 'text', text: text.slice(lastIndex, start) })
    }

    const lower = matched.toLowerCase()
    const rw = matcher.rewriteMap.get(lower)
    if (rw) {
      out.push({
        type: 'rewrite',
        text: matched,
        replacement: rw.to,
        devilId: rw.devilId,
        concept: rw.concept,
      })
    } else {
      const info = matcher.wordToConcept.get(lower)
      const devilId = info?.devilId ?? (matcher.numberEaten ? 'number' : undefined)
      const concept =
        info?.concept ?? (devilId ? getDevilById(devilId)?.concept : undefined) ?? '概念'
      out.push({
        type: 'erased',
        text: matched,
        devilId,
        concept,
        isCascade: info?.isCascade ?? false,
      })
    }
    lastIndex = start + matched.length
  }

  if (lastIndex < text.length) {
    out.push({ type: 'text', text: text.slice(lastIndex) })
  }
}

export function tokenizeErasedText(text: string, matcher: ErasureMatcher): ErasureToken[] {
  if (!text) return [{ type: 'text', text: '' }]
  const tokens: ErasureToken[] = []

  if (matcher.muteQuotes) {
    const parts = text.split(/(「[^」\n]{1,120}」)/g)
    for (const part of parts) {
      if (!part) continue
      if (part.startsWith('「') && part.endsWith('」')) {
        tokens.push({
          type: 'rewrite',
          text: part,
          replacement: '「（無言）」',
          devilId: 'voice',
          concept: '声・発言',
        })
      } else {
        tokenizeSegment(part, matcher, tokens)
      }
    }
    return tokens
  }

  tokenizeSegment(text, matcher, tokens)
  return tokens
}

export function countErasedInText(
  text: string,
  matcher: ErasureMatcher,
): { hits: number; chars: number; rewrites: number; cascadeHits: number } {
  if (!text) return { hits: 0, chars: 0, rewrites: 0, cascadeHits: 0 }
  const tokens = tokenizeErasedText(text, matcher)
  let hits = 0
  let chars = 0
  let rewrites = 0
  let cascadeHits = 0

  for (const tok of tokens) {
    if (tok.type === 'erased') {
      hits += 1
      chars += tok.text.length
      if (tok.isCascade) cascadeHits += 1
    } else if (tok.type === 'rewrite') {
      rewrites += 1
    }
  }
  return { hits, chars, rewrites, cascadeHits }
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
 * innerHTML を一切使わず、安全な DOM ノードだけで概念消滅＋辻褄合わせテキストを描画する。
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

    if (tok.type === 'rewrite') {
      hitCount += 1
      const span = document.createElement('span')
      span.className = 'rewritten-token'
      if (highlightKey && tok.devilId === highlightKey) {
        span.classList.add('rewritten-fresh')
      }
      span.textContent = tok.replacement ?? tok.text
      span.title = `概念改変による辻褄合わせ（元：「${tok.concept ?? '不明'}」消失）`
      el.appendChild(span)
      continue
    }

    hitCount += 1
    const span = document.createElement('span')
    span.className = `erased-token erased-${style}`
    if (tok.isCascade) {
      span.classList.add('erased-cascade')
    }
    if (highlightKey && tok.devilId === highlightKey) {
      span.classList.add('erased-fresh')
    }
    span.setAttribute('aria-label', '消滅した概念')
    span.title = tok.isCascade
      ? `連鎖消失（元概念：${tok.concept ?? '不明'}）`
      : `消失概念：${tok.concept ?? '不明'}`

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
  totalRewrites: number
  totalCascadeHits: number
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
  let totalRewrites = 0
  let totalCascadeHits = 0
  let totalErasedChars = 0
  let totalChars = 0
  let affectedArticles = 0

  for (const a of articles) {
    const combined = `${a.title}\n${a.summary}\n${a.body}`
    totalChars += combined.length
    const { hits, chars, rewrites, cascadeHits } = countErasedInText(combined, matcher)
    if (hits > 0 || rewrites > 0) affectedArticles += 1
    totalHits += hits
    totalRewrites += rewrites
    totalCascadeHits += cascadeHits
    totalErasedChars += chars
  }

  const rawRatio = totalChars > 0 ? (totalErasedChars / totalChars) * 100 : 0
  const collapsePercent = Math.min(100, Math.round(rawRatio * 5.2 * 10) / 10)
  return {
    totalHits,
    totalRewrites,
    totalCascadeHits,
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
    const res = countErasedInText(`${a.title}\n${a.summary}\n${a.body}`, matcher)
    total += res.hits + res.rewrites
  }
  return total
}

/**
 * 自由入力や候補選択した任意の単語を捕食した時、現在の紙面全体から何箇所消える/改変されるかを計算する。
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
    const res = countErasedInText(`${a.title}\n${a.summary}\n${a.body}`, matcher)
    total += res.hits + res.rewrites
  }
  return total
}
