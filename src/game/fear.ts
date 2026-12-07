import { DEVILS, type DevilSpec } from '../data/devils'
import type { NewsArticle } from '../data/fallbackNews'
import { collectActiveRippleState } from '../data/rippleGraph'

export interface FearEvaluation {
  word: string
  baseFear: number
  newsBoost: number
  rippleShift: number
  rippleReasons: string[]
  totalFear: number // 1..100
  rankLabel: '微弱' | '低' | '中' | '高' | '極大・根源級'
  color: string
  matchedKnownDevilId?: string
  articleMentions: number
}

// 人間が強く恐れる概念ほど基礎 FEAR が高い（1..100）
const BASE_FEAR_DICT: Record<string, number> = {
  // 極大の恐怖（85..100）
  死: 99,
  戦争: 98,
  核: 97,
  爆弾: 92,
  爆発: 90,
  地震: 94,
  津波: 93,
  闇: 92,
  恐怖: 96,
  支配: 91,
  監視: 86,
  銃: 91,
  兵器: 90,
  破滅: 93,
  疫病: 89,
  癌: 90,
  地獄: 92,
  墜落: 88,
  テロ: 91,
  殺人: 94,
  絶滅: 92,

  // 高い恐怖（65..84）
  台風: 80,
  暴風: 78,
  嵐: 75,
  竜巻: 79,
  火災: 80,
  火事: 79,
  炎: 74,
  火: 72,
  火薬: 73,
  雷: 74,
  落雷: 76,
  毒: 82,
  幽霊: 76,
  心霊: 72,
  呪い: 81,
  怪異: 74,
  悪夢: 72,
  血: 77,
  ナイフ: 75,
  刃: 72,
  事故: 76,
  停電: 68,
  災害: 82,
  感染: 78,
  孤独: 71,
  孤立: 68,
  宇宙人: 67,
  UFO: 65,
  未確認: 64,
  大雪: 66,
  豪雨: 70,

  // 中程度の恐怖（40..64）
  鉄: 54,
  鋼: 56,
  鋼鉄: 58,
  金属: 48,
  導火線: 58,
  線: 42,
  税金: 60,
  増税: 64,
  物価: 58,
  値上げ: 57,
  借金: 63,
  不況: 61,
  規制: 46,
  封鎖: 56,
  AI: 58,
  電波: 50,
  通信: 42,
  カメラ: 52,
  鏡: 55,
  ガラス: 46,
  レンズ: 48,
  寒波: 56,
  凍結: 52,
  氷: 46,
  雪: 42,
  渋滞: 44,
  試験: 54,
  締切: 59,
  影: 56,
  虫: 55,
  蛇: 62,
  蜘蛛: 60,
  注射: 54,
  深海: 63,
  高所: 62,
  国境: 50,
  政府: 48,
  報道: 44,

  // 低い恐怖（12..39）
  雨: 30,
  雨雲: 34,
  雲: 22,
  天気: 20,
  時計: 28,
  時間: 38,
  鍵: 32,
  扉: 28,
  車: 36,
  自動車: 34,
  電車: 30,
  鉄道: 28,
  声: 34,
  言葉: 32,
  数字: 26,
  円: 35,
  貨幣: 38,
  お金: 39,
  株価: 40,
  波動: 18,
  開運: 15,
  浄化: 16,
  満月: 24,
  占い: 20,
  パワースポット: 16,
  古代文明: 34,
  遺跡: 30,
  ムー: 26,
  南極: 36,
  トンネル: 48,
  井戸: 45,
  神社: 34,
  倉庫: 24,
  埠頭: 22,
  商店街: 18,
  観光: 14,
  市場: 26,
  匂い: 20,
  音: 26,
  光: 24,
  水: 28,
  花: 14,
  猫: 14,
  犬: 18,
  靴下: 12,
  傘: 16,
  階段: 26,
  目覚まし: 22,
  エレベーター: 34,
  蚊: 24,
  忘れ物: 25,
  レシート: 14,
  信号: 28,
  ハンコ: 18,
  虫歯: 46,
  満員電車: 44,
  通知: 32,
}

const SCARY_KANJI = /[死殺血火爆発毒呪闇霊鬼戦災病痛破壊墜落暗黒雷嵐銃剣牙恐怖絶滅葬墓獄魔怨祟疫]/g
const CRISIS_CONTEXT_WORDS = [
  '警戒',
  '被害',
  '危険',
  '事故',
  '異常',
  '恐れ',
  '急増',
  '懸念',
  '封鎖',
  '孤立',
  '停電',
  '高騰',
  '墜落',
  '発火',
  '爆音',
  '怪異',
  '未確認',
  '恐怖',
  '不気味',
  '行方不明',
]

export function normalizeConceptWord(raw: string): string {
  return raw
    .replace(/の悪魔$/u, '')
    .replace(/[「」『』【】()（）\[\]\s　]/g, '')
    .trim()
    .slice(0, 16)
}

/**
 * 入力された単語が既知の概念悪魔のどれかに該当するかを判定する。
 * 例：「爆発」「ボム」→ 'bomb'、「炎」「火」→ 'gunpowder'、「お金」「円」→ 'coin'
 */
export function matchKnownDevilByWord(rawWord: string): DevilSpec | undefined {
  const w = normalizeConceptWord(rawWord)
  if (!w) return undefined
  const lower = w.toLowerCase()

  // 1. 悪魔の代表概念・名前・主要語と完全一致
  for (const d of DEVILS) {
    if (d.id === lower || d.name === w || d.concept === w) return d
    if (d.words.some((dw) => dw.toLowerCase() === lower)) return d
  }
  return undefined
}

/**
 * 概念の恐怖度（FEAR 1..100）を算出する。
 * 基礎恐怖度 ＋ ニュース報道ブースト ＋ 他の概念消失による玉突き FEAR 変動（rippleShift）で決定。
 */
export function evaluateConceptFear(
  rawWord: string,
  articles: readonly NewsArticle[],
  eatenDevilIds: ReadonlySet<string> = new Set(),
): FearEvaluation {
  const word = normalizeConceptWord(rawWord)
  const known = matchKnownDevilByWord(word)

  let baseFear = known ? known.baseFear : BASE_FEAR_DICT[word] ?? 0
  if (baseFear === 0) {
    for (const [k, v] of Object.entries(BASE_FEAR_DICT)) {
      if (k.length >= 2 && word.includes(k)) {
        baseFear = Math.max(baseFear, v - 6)
      }
    }
    const scaryMatches = word.match(SCARY_KANJI)
    if (scaryMatches && scaryMatches.length > 0) {
      baseFear = Math.max(baseFear, 54 + scaryMatches.length * 14)
    }
    if (baseFear === 0) {
      let hash = 0
      for (let i = 0; i < word.length; i += 1) {
        hash = (hash * 31 + word.charCodeAt(i)) % 17
      }
      baseFear = 16 + hash
    }
  }

  // ニュース紙面での報道量と不穏文脈からリアルタイム恐怖ブーストを計算
  let mentions = 0
  let crisisMentions = 0
  const searchWords = known ? known.words.slice(0, 5) : word ? [word] : []

  if (searchWords.length > 0) {
    for (const art of articles) {
      const text = `${art.title}\n${art.summary}\n${art.body}`
      const hit = searchWords.some((sw) => sw.length > 0 && text.includes(sw))
      if (!hit) continue
      mentions += 1
      if (CRISIS_CONTEXT_WORDS.some((cw) => text.includes(cw))) {
        crisisMentions += 1
      }
    }
  }

  const newsBoost = Math.min(20, mentions * 2 + crisisMentions * 3)

  // 他の概念消失による恐怖度の玉突き変動
  let rippleShift = 0
  const rippleReasons: string[] = []
  if (eatenDevilIds.size > 0) {
    const ripple = collectActiveRippleState(eatenDevilIds)
    const keysToCheck = new Set<string>()
    if (word) keysToCheck.add(word)
    if (known) {
      keysToCheck.add(known.concept)
      for (const kw of known.words) keysToCheck.add(kw)
    }
    const matchedTargets = new Set<string>()
    for (const k of keysToCheck) {
      const entry = ripple.fearDeltas.get(k)
      if (entry && !matchedTargets.has(k)) {
        matchedTargets.add(k)
        rippleShift += entry.delta
        rippleReasons.push(...entry.reasons)
      }
    }
    rippleShift = Math.max(-35, Math.min(35, rippleShift))
  }

  const totalFear = Math.max(5, Math.min(100, Math.round(baseFear + newsBoost + rippleShift)))

  let rankLabel: FearEvaluation['rankLabel'] = '微弱'
  let color = '#64748b'
  if (totalFear >= 85) {
    rankLabel = '極大・根源級'
    color = '#ef4444'
  } else if (totalFear >= 65) {
    rankLabel = '高'
    color = '#f97316'
  } else if (totalFear >= 42) {
    rankLabel = '中'
    color = '#eab308'
  } else if (totalFear >= 24) {
    rankLabel = '低'
    color = '#38bdf8'
  }

  return {
    word: word || '不明',
    baseFear,
    newsBoost,
    rippleShift,
    rippleReasons: [...new Set(rippleReasons)],
    totalFear,
    rankLabel,
    color,
    matchedKnownDevilId: known?.id,
    articleMentions: mentions,
  }
}

/**
 * 自由入力や既知悪魔から、FEAR（恐怖度＋波及変動）を反映した戦闘用 DevilSpec を生成する。
 * 恐れられている概念ほど HP・攻撃力・装甲・速度が強くなる！
 */
export function buildBattleDevilSpec(
  rawWord: string,
  articles: readonly NewsArticle[],
  eatenDevilIds: ReadonlySet<string> = new Set(),
): { spec: DevilSpec; fear: FearEvaluation; isCustom: boolean } {
  const word = normalizeConceptWord(rawWord)
  const fear = evaluateConceptFear(word, articles, eatenDevilIds)
  const known = matchKnownDevilByWord(word)

  if (known) {
    // 報道ブースト＋玉突き FEAR 変動で既知悪魔の強さもリアルタイムに増減する
    const effectiveDelta = fear.newsBoost + fear.rippleShift
    const hpScale = Math.max(0.65, 1 + (effectiveDelta / 100) * 0.72)
    const atkScale = Math.max(0.7, 1 + (effectiveDelta / 100) * 0.55)
    const scaled: DevilSpec = {
      ...known,
      maxHp: Math.round(known.maxHp * hpScale),
      atk: Math.round(known.atk * atkScale),
      skills: known.skills.map((sk) => ({
        ...sk,
        damage: Math.round(sk.damage * atkScale),
      })),
    }
    return { spec: scaled, fear, isCustom: false }
  }

  // 未知の自由入力ワードから動的に「〇〇の悪魔」を生成（恐怖度 FEAR に完全比例！）
  const f = fear.totalFear
  const maxHp = Math.round(48 + f * 2.55)
  const atk = Math.round(7 + f * 0.28)
  const armor = f >= 75 ? 0.34 : f >= 50 ? 0.18 : f >= 30 ? 0.08 : 0
  const speed = 0.85 + (f / 100) * 0.48
  const danger: 1 | 2 | 3 | 4 | 5 =
    f >= 85 ? 5 : f >= 68 ? 4 : f >= 48 ? 3 : f >= 28 ? 2 : 1

  const customSpec: DevilSpec = {
    id: `custom:${word}`,
    name: `${word}の悪魔`,
    concept: word,
    subtitle: `推理によって引きずり出された「${word}」の概念体（恐怖度 ${f}）`,
    tier: f >= 80 ? 'boss' : f >= 48 ? 'counter' : 'daily',
    danger,
    baseFear: fear.baseFear,
    words: [word],
    maxHp,
    atk,
    armor,
    speed,
    skills: [
      {
        id: 'custom-strike',
        name: `${word}の侵食`,
        telegraphSec: Math.max(0.62, 0.98 - f * 0.003),
        damage: Math.round(atk * 1.1),
        visual: f >= 70 ? 'blast' : 'pulse',
      },
      {
        id: 'custom-heavy',
        name: f >= 65 ? `根源恐怖・${word}` : `${word}インパクト`,
        telegraphSec: Math.max(0.7, 1.08 - f * 0.003),
        damage: Math.round(atk * 1.48),
        visual: f >= 60 ? 'beam' : 'slash',
      },
    ],
    counters: [],
    colorPrimary: fear.color,
    colorSecondary: '#f8fafc',
    silhouette: f >= 80 ? 'eye' : 'powder',
    news: {
      title: '',
      summary: '',
      body: '',
      category: 'occult',
      source: '',
      minutesAgo: 0,
    },
  }

  return { spec: customSpec, fear, isCustom: true }
}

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
  '日本',
])

/**
 * 記事本文から「プレイヤーが正体推理の候補としてタップしやすい単語」を 8〜10 個抽出する。
 * 真犯人だけが露骨に先頭に来ないよう、ダミー語も自然に混ぜて並べる。
 */
export function extractCandidateWords(article: NewsArticle): string[] {
  const text = `${article.title} ${article.summary} ${article.body}`
  const found = new Set<string>()

  // 1. 恐怖度辞書＆既知悪魔の語彙で記事に含まれる語を優先的に拾う
  const vocab = new Set<string>(Object.keys(BASE_FEAR_DICT))
  for (const d of DEVILS) {
    for (const w of d.words) {
      if (w.length >= 2) vocab.add(w)
    }
  }
  const primaryHits: string[] = []
  for (const v of vocab) {
    if (v.length >= 2 && text.includes(v)) {
      primaryHits.push(v)
    }
  }
  for (const one of ['鉄', '火', '炎', '雨', '雷', '雪', '氷', '鏡', '鍵', '円', '声', '線', '車', '傘', '蚊', '影']) {
    if (text.includes(one) && !primaryHits.some((p) => p.includes(one))) {
      primaryHits.push(one)
    }
  }

  // 2. 記事中の自然なダミー名詞（カタカナ語や一般的な漢字2〜3文字語）も混ぜる
  const dummyHits: string[] = []
  const kataMatches = text.match(/[ァ-ヶー]{3,7}/g) || []
  for (const m of kataMatches) {
    if (!STOP_WORDS.has(m) && !primaryHits.includes(m) && !dummyHits.includes(m)) {
      dummyHits.push(m)
    }
  }
  const kanjiMatches = text.match(/[一-龥]{2,3}/g) || []
  for (const m of kanjiMatches) {
    if (
      !STOP_WORDS.has(m) &&
      !m.endsWith('第') &&
      !m.startsWith('第') &&
      !primaryHits.includes(m) &&
      !dummyHits.includes(m)
    ) {
      dummyHits.push(m)
    }
  }

  for (const p of primaryHits.slice(0, 7)) found.add(p)
  for (const d of dummyHits) {
    if (found.size >= 10) break
    found.add(d)
  }

  // 決定論的にシャッフルして、真犯人が特定位置に偏らないようにする
  const list = [...found]
  let seed = 0
  for (let i = 0; i < article.id.length; i += 1) {
    seed = (seed * 37 + article.id.charCodeAt(i)) % 997
  }
  list.sort((a, b) => {
    const ha = (a.charCodeAt(0) * 17 + a.length * 13 + seed) % 97
    const hb = (b.charCodeAt(0) * 17 + b.length * 13 + seed) % 97
    return ha - hb
  })

  return list.slice(0, 10)
}
