import './style.css'
import { DEVILS, getDevilById, type DevilSpec, type NewsCategory } from './data/devils'
import type { NewsArticle } from './data/fallbackNews'
import { BattleEngine, type BattleResult } from './game/battle'
import {
  buildErasureMatcher,
  computeWorldErasureStats,
  countErasedInText,
  previewConceptWordImpact,
  previewDevilImpact,
  renderErasedInto,
  type ErasureStyle,
} from './game/erasure'
import {
  buildBattleDevilSpec,
  evaluateConceptFear,
  extractCandidateWords,
  normalizeConceptWord,
} from './game/fear'
import { loadAllNews } from './game/newsService'
import {
  AUTO_HUNT_PACE_LABELS,
  GameWorld,
  type AutoHuntPace,
  type QualityMode,
} from './game/world'

const CATEGORY_LABELS: Record<NewsCategory | 'all', string> = {
  all: '総合',
  top: '主要',
  society: '社会',
  economy: '経済',
  science: '科学',
  world: '国際',
  occult: '不思議・怪異',
}

const TREND_KEYWORDS = [
  '#日銀会合と円相場',
  '#臨海第4埠頭の連続爆音',
  '#満月の波動と開運',
  '#南極の幾何学遺跡',
  '#沿岸沖の異常な渦',
  '#防犯カメラ追尾現象',
  '#旧トンネルの白い影',
  '#AI衛星通信の実証',
  '#地下共同溝の燃える紐',
  '#古井戸の鐘の音',
]

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Element #${id} not found`)
  return el as T
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return 'たった今'
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60_000))
  if (diffMin < 1) return 'たった今'
  if (diffMin < 60) return `${diffMin}分前`
  const hours = Math.floor(diffMin / 60)
  if (hours < 24) return `${hours}時間前`
  return `${Math.floor(hours / 24)}日前`
}

function formatHeaderDate(now: Date): string {
  const w = ['日', '月', '火', '水', '木', '金', '土'][now.getDay()]
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日(${w}) ${hh}:${mm}`
}

// =========================================================
// アプリ状態
// =========================================================
const world = new GameWorld()
let articles: NewsArticle[] = []
let newsSources: string[] = []
let newsFetchedAt = ''
let activeCategory: NewsCategory | 'all' = 'all'
let openArticleId: string | null = null
let freshHighlightKey: string | undefined
let breakingMessage = '無料公開ニュースを受信中…'

interface BattleContext {
  engine: BattleEngine
  targetWord: string
  sourceArticle?: NewsArticle
}

let activeBattleCtx: BattleContext | null = null
let battleRafId = 0
let lastBattleTime = 0

// DOM 参照
const elHeaderDate = mustEl<HTMLElement>('header-date')
const elBrandSub = mustEl<HTMLElement>('brand-sub')
const elCodexBadge = mustEl<HTMLElement>('codex-badge')
const elCollapseValue = mustEl<HTMLElement>('collapse-value')
const elBreakingTag = mustEl<HTMLElement>('breaking-tag')
const elBreakingText = mustEl<HTMLElement>('breaking-text')
const elCategoryNav = mustEl<HTMLElement>('category-nav')
const elAutoHuntDot = mustEl<HTMLElement>('auto-hunt-dot')
const elAutoHuntStatus = mustEl<HTMLElement>('auto-hunt-status')
const elSourceStrip = mustEl<HTMLElement>('source-strip')
const elHeroArticle = mustEl<HTMLElement>('hero-article')
const elArticleList = mustEl<HTMLElement>('article-list')
const elTrendList = mustEl<HTMLElement>('trend-list')
const elBossBoard = mustEl<HTMLElement>('boss-board')
const elErasureLog = mustEl<HTMLElement>('erasure-log')
const elToastStack = mustEl<HTMLElement>('toast-stack')

// モーダル DOM
const elArticleModal = mustEl<HTMLElement>('article-modal')
const elModalArticleMeta = mustEl<HTMLElement>('modal-article-meta')
const elModalArticleTitle = mustEl<HTMLElement>('modal-article-title')
const elModalArticleErasureNote = mustEl<HTMLElement>('modal-article-erasure-note')
const elModalArticleBody = mustEl<HTMLElement>('modal-article-body')
const elModalArticleLinkWrap = mustEl<HTMLElement>('modal-article-link-wrap')
const elModalArticleLink = mustEl<HTMLAnchorElement>('modal-article-link')
const elModalDeductionBox = mustEl<HTMLElement>('modal-deduction-box')

const elFreeHuntModal = mustEl<HTMLElement>('free-hunt-modal')
const elFreeHuntBody = mustEl<HTMLElement>('free-hunt-body')

const elBattleModal = mustEl<HTMLElement>('battle-modal')
const elBattleKicker = mustEl<HTMLElement>('battle-kicker')
const elBattleDevilName = mustEl<HTMLElement>('battle-devil-name')
const elBattleSynergyBar = mustEl<HTMLElement>('battle-synergy-bar')
const elBattlePlayerHpText = mustEl<HTMLElement>('battle-player-hp-text')
const elBattlePlayerHpBar = mustEl<HTMLElement>('battle-player-hp-bar')
const elBattleEnemyConcept = mustEl<HTMLElement>('battle-enemy-concept')
const elBattleEnemyHpText = mustEl<HTMLElement>('battle-enemy-hp-text')
const elBattleEnemyHpBar = mustEl<HTMLElement>('battle-enemy-hp-bar')
const elBattleCombo = mustEl<HTMLElement>('battle-combo')
const elBattleCanvas = mustEl<HTMLCanvasElement>('battle-canvas')
const elBattleIntent = mustEl<HTMLElement>('battle-intent')
const elBtnSlash = mustEl<HTMLButtonElement>('btn-act-slash')
const elBtnDodge = mustEl<HTMLButtonElement>('btn-act-dodge')
const elBtnBite = mustEl<HTMLButtonElement>('btn-act-bite')
const elBtnBiteSub = mustEl<HTMLElement>('btn-act-bite-sub')
const elBtnEat = mustEl<HTMLButtonElement>('btn-act-eat')
const elBtnEatSub = mustEl<HTMLElement>('btn-act-eat-sub')
const elBattleResultCard = mustEl<HTMLElement>('battle-result-card')
const elBattleResultBadge = mustEl<HTMLElement>('battle-result-badge')
const elBattleResultTitle = mustEl<HTMLElement>('battle-result-title')
const elBattleResultDesc = mustEl<HTMLElement>('battle-result-desc')
const elBtnBattleBack = mustEl<HTMLButtonElement>('btn-battle-back-news')
const elBtnBattleRetry = mustEl<HTMLButtonElement>('btn-battle-retry')

const elCodexModal = mustEl<HTMLElement>('codex-modal')
const elCodexBody = mustEl<HTMLElement>('codex-body')
const elSettingsModal = mustEl<HTMLElement>('settings-modal')
const elChkAutoHunt = mustEl<HTMLInputElement>('chk-auto-hunt')
const elOfflineModal = mustEl<HTMLElement>('offline-modal')
const elOfflineBody = mustEl<HTMLElement>('offline-body')

const battleCtx = elBattleCanvas.getContext('2d')

function pushToast(text: string): void {
  while (elToastStack.children.length >= 2) {
    elToastStack.firstElementChild?.remove()
  }
  const item = document.createElement('div')
  item.className = 'toast-item'
  item.textContent = text
  elToastStack.appendChild(item)
  window.setTimeout(() => {
    item.remove()
  }, 4600)
}

// =========================================================
// ニュース画面全体の描画（本物の記事と悪魔の記事を外見上完全統一！）
// =========================================================
function renderAll(): void {
  const matcher = buildErasureMatcher(world.eatenDevilIds, world.customEatenWords)
  const style = world.erasureStyle
  const stats = computeWorldErasureStats(articles, matcher)

  renderErasedInto(elHeaderDate, formatHeaderDate(new Date()), matcher, style, freshHighlightKey)
  renderErasedInto(elBrandSub, '国内・国際・経済・科学・不思議ニュース', matcher, style, freshHighlightKey)
  elCodexBadge.textContent = String(world.eatenDevilIds.size + world.customEatenWords.size)
  elCollapseValue.textContent = `${stats.collapsePercent.toFixed(1)}%`

  renderErasedInto(elBreakingText, breakingMessage, matcher, style, freshHighlightKey)
  elBreakingTag.textContent =
    world.eatenDevilIds.size + world.customEatenWords.size > 0 ? '概念欠損' : '速報'

  renderHunterStrip()

  elSourceStrip.textContent = ''
  const srcText = document.createElement('span')
  srcText.textContent = `情報源：${newsSources.slice(0, 5).join(' / ')}${newsSources.length > 5 ? ' ほか' : ''}`
  elSourceStrip.appendChild(srcText)
  if (stats.totalHits > 0) {
    const statPill = document.createElement('span')
    statPill.className = 'pill pill-erased-count'
    statPill.textContent = `紙面全体で ${stats.totalHits} 箇所の言葉が消失中`
    elSourceStrip.appendChild(statPill)
  }

  const filtered = articles.filter((a) => {
    if (activeCategory === 'all') return true
    return a.category === activeCategory
  })

  elHeroArticle.textContent = ''
  const hero = filtered[0]
  if (hero) {
    elHeroArticle.appendChild(buildHeroCard(hero, matcher, style))
  }

  elArticleList.textContent = ''
  const rest = filtered.slice(1)
  if (rest.length === 0 && !hero) {
    const empty = document.createElement('div')
    empty.className = 'article-row'
    empty.textContent = '該当するカテゴリの記事がありません。'
    elArticleList.appendChild(empty)
  } else {
    for (const art of rest) {
      elArticleList.appendChild(buildArticleRow(art, matcher, style))
    }
  }

  // トレンドワード
  elTrendList.textContent = ''
  for (const kw of TREND_KEYWORDS) {
    const tag = document.createElement('span')
    tag.className = 'trend-tag'
    renderErasedInto(tag, kw, matcher, style, freshHighlightKey)
    elTrendList.appendChild(tag)
  }

  // 未解決の異常気配（正体ネタバレなし）
  renderIncidentBoard(matcher, style)

  // 消失ログ
  renderErasureLog()

  if (openArticleId && !elArticleModal.classList.contains('hidden')) {
    const found = articles.find((a) => a.id === openArticleId)
    if (found) renderArticleDetail(found)
  }
  if (!elCodexModal.classList.contains('hidden')) {
    renderCodex()
  }
}

function renderHunterStrip(): void {
  const remainingDaily = world.getRemainingDailyDevils().length
  if (!world.autoHuntEnabled) {
    elAutoHuntDot.className = 'hunter-dot paused'
    elAutoHuntStatus.textContent = '自律巡回：停止中（設定から再開可能）'
    return
  }
  if (remainingDaily === 0) {
    elAutoHuntDot.className = 'hunter-dot paused'
    elAutoHuntStatus.textContent = '自律巡回：街の日常小悪魔をすべて捕食済み'
    return
  }
  elAutoHuntDot.className = 'hunter-dot'
  const sec = Math.max(1, Math.ceil(world.autoHuntTimerSec))
  elAutoHuntStatus.textContent = `自律巡回中（放置捕食）：次まで ${sec} 秒`
}

/**
 * 悪魔の仕業かどうかを一覧上で一切ネタバレしない、完全統一されたメタ行。
 */
function buildMetaRow(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const row = document.createElement('div')
  row.className = 'card-meta-row'

  const catPill = document.createElement('span')
  catPill.className = 'pill'
  catPill.textContent = CATEGORY_LABELS[art.category]
  row.appendChild(catPill)

  if (world.solvedArticleIds.has(art.id)) {
    const solvedPill = document.createElement('span')
    solvedPill.className = 'pill pill-solved'
    solvedPill.textContent = '元凶討伐済'
    row.appendChild(solvedPill)
  }

  const hits = countErasedInText(`${art.title}\n${art.summary}\n${art.body}`, matcher).hits
  if (hits > 0) {
    const hitPill = document.createElement('span')
    hitPill.className = 'pill pill-erased-count'
    hitPill.textContent = `消失 ${hits}語`
    row.appendChild(hitPill)
  }

  const srcSpan = document.createElement('span')
  renderErasedInto(srcSpan, art.source, matcher, style, freshHighlightKey)
  row.appendChild(srcSpan)

  const timeSpan = document.createElement('span')
  renderErasedInto(timeSpan, formatRelativeTime(art.publishedAt), matcher, style, freshHighlightKey)
  row.appendChild(timeSpan)

  return row
}

function buildHeroCard(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const card = document.createElement('article')
  card.className = 'hero-card'
  card.addEventListener('click', () => openArticleModal(art.id))

  card.appendChild(buildMetaRow(art, matcher, style))

  const h2 = document.createElement('h2')
  h2.className = 'hero-title'
  renderErasedInto(h2, art.title, matcher, style, freshHighlightKey)
  card.appendChild(h2)

  const p = document.createElement('p')
  p.className = 'hero-summary'
  renderErasedInto(p, art.summary, matcher, style, freshHighlightKey)
  card.appendChild(p)

  return card
}

function buildArticleRow(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const row = document.createElement('article')
  row.className = 'article-row'
  row.addEventListener('click', () => openArticleModal(art.id))

  row.appendChild(buildMetaRow(art, matcher, style))

  const h3 = document.createElement('h3')
  h3.className = 'article-row-title'
  renderErasedInto(h3, art.title, matcher, style, freshHighlightKey)
  row.appendChild(h3)

  const p = document.createElement('p')
  p.className = 'article-row-summary'
  renderErasedInto(p, art.summary, matcher, style, freshHighlightKey)
  row.appendChild(p)

  return row
}

/**
 * 正体を伏せた「未解決の異常気配」ボード（大悪魔の名前や弱点は討伐まで非公開）。
 */
function renderIncidentBoard(
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): void {
  elBossBoard.textContent = ''
  const bosses = DEVILS.filter((d) => d.tier === 'boss')
  for (const boss of bosses) {
    const isSolved = world.eatenDevilIds.has(boss.id)
    const card = document.createElement('div')
    card.className = isSolved ? 'boss-item eaten' : 'boss-item'

    const head = document.createElement('div')
    head.className = 'boss-item-head'
    const nameEl = document.createElement('span')
    nameEl.className = 'boss-item-name'
    renderErasedInto(
      nameEl,
      isSolved ? `解決済（正体：${boss.name}）` : boss.incidentLabel || '未特定の異常気配',
      matcher,
      style,
      freshHighlightKey,
    )
    head.appendChild(nameEl)

    const badge = document.createElement('span')
    badge.className = isSolved ? 'pill pill-solved' : 'pill pill-anomaly'
    badge.textContent = isSolved ? '収束' : '未特定'
    head.appendChild(badge)
    card.appendChild(head)

    const sub = document.createElement('div')
    sub.className = 'boss-item-sub'
    sub.textContent = isSolved
      ? `関連する概念「${boss.concept}」は世界から消滅しました。`
      : '関連する記事から正体と弱点になりそうな概念を推理してください。'
    card.appendChild(sub)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'secondary-btn'
    btn.style.width = '100%'
    btn.textContent = isSolved ? '該当記事を読み返す' : '関連報道を読む'
    btn.addEventListener('click', () => openArticleModal(`devil-news-${boss.id}`))
    card.appendChild(btn)

    elBossBoard.appendChild(card)
  }
}

function renderErasureLog(): void {
  elErasureLog.textContent = ''
  if (world.eatenLog.length === 0) {
    const empty = document.createElement('div')
    empty.style.color = '#64748b'
    empty.textContent = 'まだ概念は失われていません。怪しい記事を開いて悪魔の正体を推理・討伐するか、自律巡回を待つと言葉が消え始めます。'
    elErasureLog.appendChild(empty)
    return
  }

  for (const rec of world.eatenLog.slice(0, 8)) {
    const row = document.createElement('div')
    row.className = 'log-row'

    const tag =
      rec.mode === 'auto'
        ? '【自律】'
        : rec.outcome === 'culprit_killed'
          ? '【的中】'
          : rec.outcome === 'wrong_target'
            ? '【誤食】'
            : rec.outcome === 'false_alarm'
              ? '【空振】'
              : '【捕食】'

    const left = document.createElement('span')
    left.textContent = `${tag}${rec.label}`
    row.appendChild(left)

    const right = document.createElement('span')
    right.style.color = '#64748b'
    right.style.flexShrink = '0'
    right.textContent = formatRelativeTime(new Date(rec.eatenAt).toISOString())
    row.appendChild(right)

    elErasureLog.appendChild(row)
  }
}

// =========================================================
// 記事詳細モーダル ＆ 全記事共通「正体推理・出撃パネル」
// =========================================================
function openArticleModal(articleId: string): void {
  const art = articles.find((a) => a.id === articleId)
  if (!art) return
  openArticleId = articleId
  renderArticleDetail(art)
  elArticleModal.classList.remove('hidden')
}

function renderArticleDetail(art: NewsArticle): void {
  const matcher = buildErasureMatcher(world.eatenDevilIds, world.customEatenWords)
  const style = world.erasureStyle

  renderErasedInto(
    elModalArticleMeta,
    `${CATEGORY_LABELS[art.category]} ・ ${art.source} ・ ${formatRelativeTime(art.publishedAt)}`,
    matcher,
    style,
  )
  renderErasedInto(elModalArticleTitle, art.title, matcher, style, freshHighlightKey)

  const hits = countErasedInText(`${art.title}\n${art.summary}\n${art.body}`, matcher).hits
  if (hits > 0) {
    elModalArticleErasureNote.classList.remove('hidden')
    elModalArticleErasureNote.textContent = `⚠ この記事は概念捕食の影響を受けており、${hits} 箇所の言葉が世界から消失しています。`
  } else {
    elModalArticleErasureNote.classList.add('hidden')
  }

  elModalArticleBody.textContent = ''
  for (const para of art.body.split('\n').filter((s) => s.trim().length > 0)) {
    const p = document.createElement('p')
    renderErasedInto(p, para, matcher, style, freshHighlightKey)
    elModalArticleBody.appendChild(p)
  }

  if (art.url) {
    elModalArticleLinkWrap.classList.remove('hidden')
    elModalArticleLink.href = art.url
  } else {
    elModalArticleLinkWrap.classList.add('hidden')
  }

  renderDeductionPanel(elModalDeductionBox, art)
}

/**
 * プレイヤー自身が「この記事は悪魔の仕業か？ 何の悪魔か？」を推理して単語を選ぶ/入力する共通パネル。
 * 本物のニュースでも悪魔の事件記事でも、見た目は完全に同一。
 */
function renderDeductionPanel(container: HTMLElement, sourceArticle?: NewsArticle): void {
  container.textContent = ''

  const head = document.createElement('div')
  head.className = 'deduction-head'
  const title = document.createElement('div')
  title.className = 'deduction-title'
  title.textContent = sourceArticle
    ? 'この記事の裏に「悪魔」がいると推理して出撃する'
    : '好きな概念（言葉）を指定して悪魔を引きずり出す'
  head.appendChild(title)

  if (sourceArticle && world.solvedArticleIds.has(sourceArticle.id)) {
    const solved = document.createElement('span')
    solved.className = 'pill pill-solved'
    solved.textContent = '元凶討伐済み'
    head.appendChild(solved)
  }
  container.appendChild(head)

  const sub = document.createElement('p')
  sub.className = 'deduction-sub'
  sub.textContent = sourceArticle
    ? '普通のニュースやただのオカルト記事なら空振りになります。間違えた単語を喰らってもその言葉はニュースから消えますが、悪さをしている元凶は死にません。強く恐れられる概念ほど手強い悪魔になります。'
    : '記事を読まずに直接概念を指定して戦えます。強敵の構成要素（火薬・鉄・雷など）を先に喰らって弱体化させるのにも有効です。'
  container.appendChild(sub)

  const candidates = sourceArticle
    ? extractCandidateWords(sourceArticle)
    : ['爆弾', '火薬', '導火線', '鉄', '台風', '雨', '雷', '監視', 'レンズ', '電波', '地震', '幽霊', '波動']

  let selectedWord = candidates[0] || ''

  const chipGrid = document.createElement('div')
  chipGrid.className = 'word-chip-grid'

  const inputRow = document.createElement('div')
  inputRow.className = 'deduction-input-row'
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'deduction-input'
  input.maxLength = 16
  input.placeholder = '自分で考えた言葉を入力（例：爆弾、鉄、波動、地震…）'
  input.value = selectedWord
  inputRow.appendChild(input)

  const previewCard = document.createElement('div')
  previewCard.className = 'fear-preview-card'

  const fightBtn = document.createElement('button')
  fightBtn.type = 'button'
  fightBtn.className = 'primary-btn'

  const updateSelection = (wordRaw: string) => {
    selectedWord = normalizeConceptWord(wordRaw)
    chipGrid.querySelectorAll<HTMLButtonElement>('.word-chip').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.word === selectedWord)
    })

    previewCard.textContent = ''
    if (!selectedWord) {
      previewCard.textContent = '候補をタップするか、狩りたい概念の言葉を入力してください。'
      fightBtn.disabled = true
      fightBtn.textContent = '概念を選択してください'
      return
    }

    const evalFear = evaluateConceptFear(selectedWord, articles)
    const impact = previewConceptWordImpact(articles, selectedWord)
    const alreadyEaten = world.isConceptEaten(selectedWord)

    const top = document.createElement('div')
    top.className = 'fear-preview-top'
    const nameStrong = document.createElement('strong')
    nameStrong.textContent = `対象：「${selectedWord}の悪魔」`
    top.appendChild(nameStrong)

    const fearPill = document.createElement('span')
    fearPill.className = 'fear-pill'
    fearPill.style.background = evalFear.color
    fearPill.textContent = `恐怖度 FEAR ${evalFear.totalFear}（${evalFear.rankLabel}）`
    top.appendChild(fearPill)
    previewCard.appendChild(top)

    const barTrack = document.createElement('div')
    barTrack.className = 'fear-bar-track'
    const barFill = document.createElement('div')
    barFill.className = 'fear-bar-fill'
    barFill.style.width = `${evalFear.totalFear}%`
    barFill.style.background = evalFear.color
    barTrack.appendChild(barFill)
    previewCard.appendChild(barTrack)

    const metaLine = document.createElement('div')
    metaLine.style.color = '#cbd5e1'
    metaLine.style.fontSize = '11.5px'
    const boostText =
      evalFear.newsBoost > 0 ? `（報道恐怖ブースト +${evalFear.newsBoost}）` : ''
    metaLine.textContent = alreadyEaten
      ? `✓ この概念はすでに世界から消失しています`
      : `捕食すると現在の紙面から ${impact} 箇所が消失 ${boostText}`
    previewCard.appendChild(metaLine)

    fightBtn.disabled = alreadyEaten
    fightBtn.textContent = alreadyEaten
      ? `「${selectedWord}」はすでに捕食済み`
      : `「${selectedWord}の悪魔」として出撃・討伐する ⚔`
  }

  for (const w of candidates) {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = world.isConceptEaten(w) ? 'word-chip eaten' : 'word-chip'
    chip.dataset.word = w
    chip.textContent = w
    chip.addEventListener('click', () => {
      input.value = w
      updateSelection(w)
    })
    chipGrid.appendChild(chip)
  }

  input.addEventListener('input', () => {
    updateSelection(input.value)
  })

  fightBtn.addEventListener('click', () => {
    if (!selectedWord || world.isConceptEaten(selectedWord)) return
    elArticleModal.classList.add('hidden')
    elFreeHuntModal.classList.add('hidden')
    startConceptBattle(selectedWord, sourceArticle)
  })

  container.appendChild(chipGrid)
  container.appendChild(inputRow)
  container.appendChild(previewCard)
  container.appendChild(fightBtn)

  updateSelection(selectedWord)
}

// =========================================================
// 手動アクションバトル（既知悪魔も自由入力悪魔も恐怖度FEAR連動で戦闘！）
// =========================================================
function startConceptBattle(rawWord: string, sourceArticle?: NewsArticle): void {
  const cleanWord = normalizeConceptWord(rawWord)
  if (!cleanWord) return

  const { spec, fear } = buildBattleDevilSpec(cleanWord, articles)
  stopBattleLoop()
  world.inBattle = true
  elBattleResultCard.classList.add('hidden')
  elBattleModal.classList.remove('hidden')

  elBattleKicker.textContent = `CONCEPT HUNT // FEAR ${fear.totalFear}（${fear.rankLabel}）`
  elBattleDevilName.textContent = spec.name
  elBattleEnemyConcept.textContent = `概念：${spec.concept}`

  const engine = new BattleEngine(
    spec,
    world.eatenDevilIds,
    world.quality,
    (res) => {
      handleBattleFinish(cleanWord, spec, res, sourceArticle)
    },
    fear.totalFear,
    fear.rankLabel,
  )

  activeBattleCtx = { engine, targetWord: cleanWord, sourceArticle }

  if (engine.activeCounterNotes.length > 0) {
    elBattleSynergyBar.classList.remove('hidden')
    elBattleSynergyBar.textContent = `事前捕食シナジー発動：${engine.activeCounterNotes.join(' ／ ')}`
  } else if (fear.totalFear >= 78) {
    elBattleSynergyBar.classList.remove('hidden')
    elBattleSynergyBar.textContent = `⚠ 強い恐怖を集める概念（FEAR ${fear.totalFear}）。関連する構成概念を先に喰らうと弱体化できる可能性があります`
  } else {
    elBattleSynergyBar.classList.add('hidden')
  }

  syncBattleHud()
  lastBattleTime = performance.now()
  battleRafId = window.requestAnimationFrame(battleLoop)
}

function stopBattleLoop(): void {
  if (battleRafId) {
    window.cancelAnimationFrame(battleRafId)
    battleRafId = 0
  }
}

function battleLoop(now: number): void {
  if (!activeBattleCtx) return
  const dt = Math.min(0.05, (now - lastBattleTime) / 1000)
  lastBattleTime = now

  activeBattleCtx.engine.update(dt)
  if (battleCtx) {
    activeBattleCtx.engine.render(battleCtx)
  }
  syncBattleHud()

  if (activeBattleCtx && activeBattleCtx.engine.result === 'ongoing') {
    battleRafId = window.requestAnimationFrame(battleLoop)
  }
}

function syncBattleHud(): void {
  if (!activeBattleCtx) return
  const snap = activeBattleCtx.engine.getSnapshot()

  elBattlePlayerHpText.textContent = `${snap.playerHp} / ${snap.playerMaxHp}`
  elBattlePlayerHpBar.style.width = `${(snap.playerHp / snap.playerMaxHp) * 100}%`

  elBattleEnemyHpText.textContent = `${snap.enemyHp} / ${snap.enemyMaxHp}`
  elBattleEnemyHpBar.style.width = `${(snap.enemyHp / snap.enemyMaxHp) * 100}%`

  elBattleCombo.textContent = `${snap.combo} HIT`
  elBattleIntent.textContent = snap.enemyIntentText

  elBtnBite.disabled = snap.biteCooldown > 0 || snap.result !== 'ongoing'
  elBtnBiteSub.textContent =
    snap.biteCooldown > 0 ? `準備中 ${snap.biteCooldown.toFixed(1)}秒` : '装甲貫通 [L]'

  elBtnDodge.disabled = snap.dodgeCooldown > 0 || snap.result !== 'ongoing'

  elBtnEat.disabled = !snap.canEat
  elBtnEat.classList.toggle('ready', snap.canEat)
  elBtnEatSub.textContent = snap.canEat ? '今すぐ喰らえ！ [E]' : 'HP28%以下で解禁 [E]'
}

function handleBattleFinish(
  targetWord: string,
  spec: DevilSpec,
  res: BattleResult,
  sourceArticle?: NewsArticle,
): void {
  stopBattleLoop()
  world.inBattle = false

  if (res === 'retreated') {
    elBattleModal.classList.add('hidden')
    activeBattleCtx = null
    return
  }

  elBattleResultCard.classList.remove('hidden')

  if (res === 'eaten') {
    const impact = previewConceptWordImpact(articles, targetWord)
    const outcome = world.eatConceptWord(targetWord, sourceArticle)
    freshHighlightKey = outcome.eatenKey

    elBattleResultBadge.classList.remove('hidden', 'verdict-hit', 'verdict-wrong', 'verdict-false')

    if (outcome.verdict === 'culprit_killed') {
      elBattleResultBadge.classList.add('verdict-hit')
      elBattleResultBadge.textContent = '推理的中・元凶討伐'
      elBattleResultTitle.textContent = `元凶「${outcome.devilName}」を捕食した！`
      elBattleResultDesc.textContent =
        `推理が的中！ 悪さをしていた本当の悪魔を討伐し、概念「${outcome.conceptLabel}」を世界から消去しました。ニュース紙面から ${impact} 箇所の言葉が消滅し、この事件は収束しました。`
      breakingMessage = `【元凶討伐】「${outcome.conceptLabel}」が世界から消滅 — 記事 ${impact} 箇所が欠落`
    } else if (outcome.verdict === 'wrong_target') {
      elBattleResultBadge.classList.add('verdict-wrong')
      elBattleResultBadge.textContent = '誤推理・元凶はまだ健在'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」は消えた……が、元凶ではない！`
      elBattleResultDesc.textContent =
        `「${outcome.devilName}」を喰らったことで、紙面から ${impact} 箇所の「${outcome.conceptLabel}」が消滅しました。しかし、この記事で悪さをしている本当の悪魔はまだ死んでいません！（もし関連する構成概念なら、本命の弱体化には役立ちます）`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」が消失（${impact} 箇所） — 異常事態はなお継続中`
    } else if (outcome.verdict === 'false_alarm') {
      elBattleResultBadge.classList.add('verdict-false')
      elBattleResultBadge.textContent = '空振り・ただのニュースだった'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」が世界から消えた`
      elBattleResultDesc.textContent =
        `「${outcome.devilName}」を喰らい、ニュースから ${impact} 箇所の言葉が失われました。……しかし、もともとこの記事に悪魔の仕業はなかったようです（本物の報道・オカルト記事でした）。`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」に関する記述が ${impact} 箇所から消失`
    } else {
      elBattleResultBadge.classList.add('verdict-hit')
      elBattleResultBadge.textContent = '概念捕食完了'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」を捕食した！`
      elBattleResultDesc.textContent =
        `${outcome.devilName}を喰い尽くし、ニュース紙面から ${impact} 箇所の言葉が消滅しました。`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」が世界から消滅 — 記事 ${impact} 箇所が欠落`
    }

    elBtnBattleRetry.classList.add('hidden')
    renderAll()
    window.setTimeout(() => {
      freshHighlightKey = undefined
    }, 1500)
  } else if (res === 'defeated') {
    elBattleResultBadge.classList.add('hidden')
    elBattleResultTitle.textContent = '顎刃が撃退された…'
    elBattleResultDesc.textContent =
      `${spec.name}は強い恐怖を集めており正面突破は容易ではありません。ニュースから関連する構成概念の悪魔を先に喰らって弱体化させるか、赤い予兆に合わせた「回避（Shift）」でジャスト回避を狙いましょう！`
    elBtnBattleRetry.classList.remove('hidden')
  }
}

// =========================================================
// 消失図鑑（捕食した概念の確認＆吐き戻し復元。未捕食の正体はネタバレ防止で伏せる）
// =========================================================
function renderCodex(): void {
  elCodexBody.textContent = ''

  const eatenKnown = DEVILS.filter((d) => world.eatenDevilIds.has(d.id))
  const customList = [...world.customEatenWords]

  const intro = document.createElement('p')
  intro.style.fontSize = '12.5px'
  intro.style.color = '#5a6475'
  intro.style.marginTop = '0'
  intro.textContent = `これまでに世界から消去した概念：計 ${eatenKnown.length + customList.length} 件（うち街の事件元凶 ${eatenKnown.length} / ${DEVILS.length} 体）。間違えて食べてしまった言葉もここから「吐き戻す」ことで元に戻せます。`
  elCodexBody.appendChild(intro)

  if (eatenKnown.length === 0 && customList.length === 0) {
    const empty = document.createElement('p')
    empty.style.fontSize = '13px'
    empty.textContent = 'まだ捕食した概念はありません。怪しい記事を開いて、どの悪魔の仕業か推理して出撃してみましょう。'
    elCodexBody.appendChild(empty)
    return
  }

  if (eatenKnown.length > 0) {
    const h1 = document.createElement('h3')
    h1.className = 'codex-group-title'
    h1.textContent = '捕食済みの概念悪魔'
    elCodexBody.appendChild(h1)

    const grid = document.createElement('div')
    grid.className = 'codex-grid'
    for (const d of eatenKnown) {
      const card = document.createElement('div')
      card.className = 'codex-card eaten'

      const head = document.createElement('div')
      head.className = 'codex-card-head'
      const nm = document.createElement('strong')
      nm.textContent = `${d.name}（${d.concept}）`
      head.appendChild(nm)
      const st = document.createElement('span')
      st.className = 'pill pill-anomaly'
      st.textContent = `FEAR ${d.baseFear}`
      head.appendChild(st)
      card.appendChild(head)

      const w = document.createElement('div')
      w.className = 'codex-words'
      w.textContent = `消失中の語：${d.words.slice(0, 6).join(' / ')}`
      card.appendChild(w)

      const actions = document.createElement('div')
      actions.className = 'codex-actions'
      const resBtn = document.createElement('button')
      resBtn.type = 'button'
      resBtn.className = 'codex-btn'
      resBtn.textContent = '吐き戻して復元'
      resBtn.addEventListener('click', () => {
        world.restoreKey(d.id)
        pushToast(`概念「${d.concept}」をニュースへ復元しました。`)
      })
      actions.appendChild(resBtn)
      card.appendChild(actions)
      grid.appendChild(card)
    }
    elCodexBody.appendChild(grid)
  }

  if (customList.length > 0) {
    const h2 = document.createElement('h3')
    h2.className = 'codex-group-title'
    h2.textContent = '誤推理・自由指定で捕食した言葉'
    elCodexBody.appendChild(h2)

    const grid2 = document.createElement('div')
    grid2.className = 'codex-grid'
    for (const word of customList) {
      const fear = evaluateConceptFear(word, articles)
      const card = document.createElement('div')
      card.className = 'codex-card eaten'

      const head = document.createElement('div')
      head.className = 'codex-card-head'
      const nm = document.createElement('strong')
      nm.textContent = `${word}の悪魔`
      head.appendChild(nm)
      const st = document.createElement('span')
      st.className = 'pill'
      st.textContent = `FEAR ${fear.totalFear}`
      head.appendChild(st)
      card.appendChild(head)

      const w = document.createElement('div')
      w.className = 'codex-words'
      w.textContent = `消失中の語：${word}`
      card.appendChild(w)

      const actions = document.createElement('div')
      actions.className = 'codex-actions'
      const resBtn = document.createElement('button')
      resBtn.type = 'button'
      resBtn.className = 'codex-btn'
      resBtn.textContent = '吐き戻して復元'
      resBtn.addEventListener('click', () => {
        world.restoreKey(`custom:${word}`)
        pushToast(`言葉「${word}」をニュースへ復元しました。`)
      })
      actions.appendChild(resBtn)
      card.appendChild(actions)
      grid2.appendChild(card)
    }
    elCodexBody.appendChild(grid2)
  }
}

function syncSettingsUi(): void {
  elChkAutoHunt.checked = world.autoHuntEnabled
  document.querySelectorAll<HTMLButtonElement>('#seg-erasure-style button').forEach((b) => {
    b.classList.toggle('active', b.dataset.style === world.erasureStyle)
  })
  document.querySelectorAll<HTMLButtonElement>('#seg-auto-pace button').forEach((b) => {
    b.classList.toggle('active', b.dataset.pace === world.autoHuntPace)
  })
  document.querySelectorAll<HTMLButtonElement>('#seg-quality button').forEach((b) => {
    b.classList.toggle('active', b.dataset.quality === world.quality)
  })
}

function showOfflineReportIfNeeded(): void {
  const rep = world.offlineReport
  if (!rep || rep.autoEatenIds.length === 0) return

  elOfflineBody.textContent = ''
  const p = document.createElement('p')
  p.textContent = `あなたが紙面から離れていた約 ${rep.minutesAway} 分のあいだに、顎刃が自律巡回して以下の小悪魔を喰らいました：`
  elOfflineBody.appendChild(p)

  const ul = document.createElement('ul')
  for (const id of rep.autoEatenIds) {
    const d = getDevilById(id)
    if (!d) continue
    const li = document.createElement('li')
    li.textContent = `${d.name}（消失した言葉：${d.words.slice(0, 5).join('・')} など）`
    ul.appendChild(li)
  }
  elOfflineBody.appendChild(ul)

  const ok = document.createElement('button')
  ok.type = 'button'
  ok.className = 'primary-btn'
  ok.textContent = '紙面を確認する'
  ok.addEventListener('click', () => {
    world.offlineReport = null
    elOfflineModal.classList.add('hidden')
  })
  elOfflineBody.appendChild(ok)

  elOfflineModal.classList.remove('hidden')
}

// =========================================================
// イベント購読＆初期化
// =========================================================
world.subscribe((ev) => {
  if (ev.type === 'auto-hunt' && ev.key) {
    const d = getDevilById(ev.key)
    if (d) {
      const impact = previewDevilImpact(articles, d.id)
      freshHighlightKey = d.id
      breakingMessage = `【自律捕食】顎刃が「${d.name}」を喰らった — 紙面から「${d.concept}」${impact} 箇所が消失`
      pushToast(`顎刃が自律巡回で「${d.name}」を捕食！ニュースから ${impact} 語が消滅しました。`)
      window.setTimeout(() => {
        freshHighlightKey = undefined
      }, 1500)
    }
  }
  renderAll()
})

function bindEvents(): void {
  elCategoryNav.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('.cat-tab')
    if (!btn || !btn.dataset.cat) return
    activeCategory = btn.dataset.cat as NewsCategory | 'all'
    elCategoryNav.querySelectorAll('.cat-tab').forEach((t) => {
      t.classList.toggle('active', t === btn)
    })
    renderAll()
  })

  mustEl('btn-refresh-news').addEventListener('click', () => {
    void refreshNews(true)
  })
  mustEl('btn-open-codex').addEventListener('click', () => {
    renderCodex()
    elCodexModal.classList.remove('hidden')
  })
  mustEl('btn-close-codex').addEventListener('click', () => elCodexModal.classList.add('hidden'))

  mustEl('btn-free-hunt').addEventListener('click', () => {
    renderDeductionPanel(elFreeHuntBody)
    elFreeHuntModal.classList.remove('hidden')
  })
  mustEl('btn-close-free-hunt').addEventListener('click', () => elFreeHuntModal.classList.add('hidden'))

  mustEl('btn-open-settings').addEventListener('click', () => {
    syncSettingsUi()
    elSettingsModal.classList.remove('hidden')
  })
  mustEl('btn-close-settings').addEventListener('click', () => elSettingsModal.classList.add('hidden'))
  mustEl('btn-close-article').addEventListener('click', () => elArticleModal.classList.add('hidden'))
  mustEl('btn-close-offline').addEventListener('click', () => {
    world.offlineReport = null
    elOfflineModal.classList.add('hidden')
  })

  // バトル操作
  elBtnSlash.addEventListener('click', () => activeBattleCtx?.engine.actionSlash())
  elBtnDodge.addEventListener('click', () => activeBattleCtx?.engine.actionDodge())
  elBtnBite.addEventListener('click', () => activeBattleCtx?.engine.actionBite())
  elBtnEat.addEventListener('click', () => activeBattleCtx?.engine.actionEat())
  mustEl('btn-battle-retreat').addEventListener('click', () => activeBattleCtx?.engine.retreat())
  elBtnBattleBack.addEventListener('click', () => {
    elBattleModal.classList.add('hidden')
    activeBattleCtx = null
  })
  elBtnBattleRetry.addEventListener('click', () => {
    if (activeBattleCtx) {
      startConceptBattle(activeBattleCtx.targetWord, activeBattleCtx.sourceArticle)
    }
  })

  window.addEventListener('keydown', (ev) => {
    if (!activeBattleCtx || elBattleModal.classList.contains('hidden')) return
    if (ev.code === 'Space' || ev.key === 'j' || ev.key === 'J') {
      ev.preventDefault()
      activeBattleCtx.engine.actionSlash()
    } else if (ev.key === 'Shift' || ev.key === 'k' || ev.key === 'K') {
      ev.preventDefault()
      activeBattleCtx.engine.actionDodge()
    } else if (ev.key === 'l' || ev.key === 'L') {
      ev.preventDefault()
      activeBattleCtx.engine.actionBite()
    } else if (ev.key === 'e' || ev.key === 'E') {
      ev.preventDefault()
      activeBattleCtx.engine.actionEat()
    }
  })

  // 設定
  document.querySelectorAll<HTMLButtonElement>('#seg-erasure-style button').forEach((btn) => {
    btn.addEventListener('click', () => {
      world.setErasureStyle(btn.dataset.style as ErasureStyle)
      syncSettingsUi()
      renderAll()
    })
  })
  elChkAutoHunt.addEventListener('change', () => {
    world.setAutoHuntEnabled(elChkAutoHunt.checked)
    renderHunterStrip()
  })
  document.querySelectorAll<HTMLButtonElement>('#seg-auto-pace button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pace = btn.dataset.pace as AutoHuntPace
      world.setAutoHuntPace(pace)
      syncSettingsUi()
      renderHunterStrip()
      pushToast(`自律捕食ペースを「${AUTO_HUNT_PACE_LABELS[pace]}」に変更しました。`)
    })
  })
  document.querySelectorAll<HTMLButtonElement>('#seg-quality button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quality as QualityMode
      world.setQuality(q)
      activeBattleCtx?.engine.setQuality(q)
      syncSettingsUi()
    })
  })
  mustEl('btn-reset-world').addEventListener('click', () => {
    world.resetAll()
    breakingMessage = '世界の概念がすべて復元されました。'
    pushToast('捕食履歴をすべてリセットしました。')
    elSettingsModal.classList.add('hidden')
    renderAll()
  })
}

async function refreshNews(showToast = false): Promise<void> {
  const res = await loadAllNews(true)
  articles = res.articles
  newsSources = res.sources
  newsFetchedAt = res.fetchedAt
  const totalEaten = world.eatenDevilIds.size + world.customEatenWords.size
  if (totalEaten > 0) {
    const matcher = buildErasureMatcher(world.eatenDevilIds, world.customEatenWords)
    const stats = computeWorldErasureStats(articles, matcher)
    breakingMessage = `【概念欠損】紙面全体で ${stats.totalHits} 箇所の言葉が消失中（捕食済み ${totalEaten} 件）`
  } else if (articles[0]) {
    breakingMessage = `${articles[0].title}（${articles[0].source}）`
  }
  renderAll()
  if (showToast) {
    pushToast(`最新ニュース ${articles.length} 件を読み込みました。`)
  }
}

window.setInterval(() => {
  world.update(1)
  renderHunterStrip()
}, 1000)

// =========================================================
// デバッグ入口
// =========================================================
declare global {
  interface Window {
    __wordEater?: {
      world: GameWorld
      state: () => ReturnType<GameWorld['getStateSummary']> & {
        articleCount: number
        occultArticleCount: number
        erasedTotalHits: number
        collapsePercent: number
        sources: string[]
        fetchedAt: string
      }
      eatWord: (word: string, articleId?: string) => ReturnType<GameWorld['eatConceptWord']>
      eat: (devilId: string) => boolean
      restore: (key: string) => boolean
      evalFear: (word: string) => ReturnType<typeof evaluateConceptFear>
      startBattle: (word: string, articleId?: string) => void
      getBattle: () => BattleEngine | null
      openArticle: (articleId: string) => void
      step: (dt: number, n?: number) => void
      setErasureStyle: (style: ErasureStyle) => void
      setQuality: (q: QualityMode) => void
      reset: () => void
    }
  }
}

window.__wordEater = {
  world,
  state: () => {
    const matcher = buildErasureMatcher(world.eatenDevilIds, world.customEatenWords)
    const stats = computeWorldErasureStats(articles, matcher)
    return {
      ...world.getStateSummary(),
      articleCount: articles.length,
      occultArticleCount: articles.filter((a) => a.category === 'occult').length,
      erasedTotalHits: stats.totalHits,
      collapsePercent: stats.collapsePercent,
      sources: newsSources,
      fetchedAt: newsFetchedAt,
    }
  },
  eatWord: (word: string, articleId?: string) => {
    const art = articleId ? articles.find((a) => a.id === articleId) : undefined
    const res = world.eatConceptWord(word, art)
    freshHighlightKey = res.eatenKey
    const impact = previewConceptWordImpact(articles, word)
    breakingMessage = `【概念消失】「${res.conceptLabel}」が消失（${impact} 箇所）`
    renderAll()
    return res
  },
  eat: (devilId: string) => {
    freshHighlightKey = devilId
    const ok = world.eatDevil(devilId, 'manual')
    renderAll()
    return ok
  },
  restore: (key: string) => world.restoreKey(key),
  evalFear: (word: string) => evaluateConceptFear(word, articles),
  startBattle: (word: string, articleId?: string) => {
    const art = articleId ? articles.find((a) => a.id === articleId) : undefined
    startConceptBattle(word, art)
  },
  getBattle: () => activeBattleCtx?.engine ?? null,
  openArticle: (articleId: string) => openArticleModal(articleId),
  step: (dt: number, n = 1) => {
    for (let i = 0; i < n; i += 1) {
      world.update(dt)
    }
    renderAll()
  },
  setErasureStyle: (style: ErasureStyle) => {
    world.setErasureStyle(style)
    renderAll()
  },
  setQuality: (q: QualityMode) => {
    world.setQuality(q)
    activeBattleCtx?.engine.setQuality(q)
  },
  reset: () => {
    world.resetAll()
    renderAll()
  },
}

bindEvents()
void refreshNews(false).then(() => {
  showOfflineReportIfNeeded()
})
