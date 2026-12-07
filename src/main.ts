import './style.css'
import { getCommentsForArticle } from './data/comments'
import { DEVILS, getDevilById, type DevilSpec, type NewsCategory } from './data/devils'
import type { NewsArticle } from './data/fallbackNews'
import {
  buildRippleSummaryLines,
  collectActiveRippleState,
  getRippleRule,
} from './data/rippleGraph'
import {
  BATTLE_CANVAS_H,
  BATTLE_CANVAS_W,
  BattleEngine,
  type BattleResult,
} from './game/battle'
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
import { buildWorldHeadlineArticles, loadAllNews } from './game/newsService'
import {
  extractLocalCooccurrenceWords,
  fetchWikipediaRelatedWords,
} from './game/wikiRipple'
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
let baseArticles: NewsArticle[] = []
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
const elBtnRefreshNews = mustEl<HTMLButtonElement>('btn-refresh-news')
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
const elModalCommentsSection = mustEl<HTMLElement>('modal-comments-section')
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
const elBattleCollateralText = mustEl<HTMLElement>('battle-collateral-text')
const elBattleResultCard = mustEl<HTMLElement>('battle-result-card')
const elBattleResultBadge = mustEl<HTMLElement>('battle-result-badge')
const elBattleResultTitle = mustEl<HTMLElement>('battle-result-title')
const elBattleResultDesc = mustEl<HTMLElement>('battle-result-desc')
const elBattleRippleReport = mustEl<HTMLElement>('battle-ripple-report')
const elBtnBattleBack = mustEl<HTMLButtonElement>('btn-battle-back-news')
const elBtnBattleRetry = mustEl<HTMLButtonElement>('btn-battle-retry')

const elCodexModal = mustEl<HTMLElement>('codex-modal')
const elCodexBody = mustEl<HTMLElement>('codex-body')
const elSettingsModal = mustEl<HTMLElement>('settings-modal')
const elChkAutoHunt = mustEl<HTMLInputElement>('chk-auto-hunt')
const elChkParadoxRewrite = mustEl<HTMLInputElement>('chk-paradox-rewrite')
const elChkMetaErosion = mustEl<HTMLInputElement>('chk-meta-erosion')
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

function getActiveRipple() {
  return collectActiveRippleState(
    world.eatenDevilIds,
    world.customEatenWords,
    world.dynamicCascades,
  )
}

function getCurrentMatcher() {
  const ripple = getActiveRipple()
  const muteQuotes = world.metaErosionEnabled && ripple.uiEffects.has('mute-quotes')
  return buildErasureMatcher(
    world.eatenDevilIds,
    world.customEatenWords,
    world.dynamicCascades,
    {
      paradoxRewriteEnabled: world.paradoxRewriteEnabled,
      muteQuotes,
    },
  )
}

function rebuildVisibleArticles(): void {
  const worldHeadlines = buildWorldHeadlineArticles(world.eatenDevilIds)
  const combined = [...worldHeadlines, ...baseArticles]
  const ripple = getActiveRipple()

  if (world.metaErosionEnabled && ripple.uiEffects.has('shuffle-time')) {
    // 時間概念の消滅で記事の時系列順序が狂う
    combined.sort((a, b) => {
      const ha = (a.id.charCodeAt(0) * 31 + a.title.length * 17) % 101
      const hb = (b.id.charCodeAt(0) * 31 + b.title.length * 17) % 101
      return ha - hb
    })
  } else {
    combined.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  }
  articles = combined
}

/**
 * 自由入力ワードを捕食した際の非同期 Wikipedia 関連語波及（取得できたら即紙面に反映）。
 */
async function triggerWikipediaCascade(word: string): Promise<void> {
  const related = await fetchWikipediaRelatedWords(word)
  if (related.length === 0) return
  const existing = world.dynamicCascades[word] ?? []
  const merged = [...new Set([...existing, ...related])]
  world.setDynamicCascade(word, merged)
  pushToast(`「${word}」消失が連鎖波及：${merged.slice(0, 4).join('・')} なども紙面から欠落しました`)
}

// =========================================================
// ニュース画面全体の描画（本物の記事と悪魔の記事を外見上完全統一＋メタ侵食反映）
// =========================================================
function applyUiMetaErosion(stats: ReturnType<typeof computeWorldErasureStats>): void {
  const ripple = getActiveRipple()
  const metaOn = world.metaErosionEnabled

  const isPaper = metaOn && ripple.uiEffects.has('monochrome-paper')
  document.body.classList.toggle('meta-paper-print', isPaper)
  elBtnRefreshNews.textContent = isPaper ? '号外配達' : '更新'

  const hideNums = metaOn && ripple.uiEffects.has('hide-numbers')
  elCodexBadge.textContent = hideNums
    ? '██'
    : String(world.eatenDevilIds.size + world.customEatenWords.size)
  elCollapseValue.textContent = hideNums ? '██%' : `${stats.collapsePercent.toFixed(1)}%`

  const econTab = elCategoryNav.querySelector<HTMLButtonElement>('button[data-cat="economy"]')
  if (econTab) {
    const eroded = metaOn && ripple.uiEffects.has('drop-economy-tab')
    econTab.textContent = eroded ? '██' : '経済'
    econTab.classList.toggle('tab-eroded', eroded)
  }

  const worldTab = elCategoryNav.querySelector<HTMLButtonElement>('button[data-cat="world"]')
  if (worldTab) {
    const eroded = metaOn && ripple.uiEffects.has('drop-world-tab')
    worldTab.textContent = eroded ? '██' : '国際'
    worldTab.classList.toggle('tab-eroded', eroded)
  }
}

function renderAll(): void {
  rebuildVisibleArticles()
  const matcher = getCurrentMatcher()
  const style = world.erasureStyle
  const stats = computeWorldErasureStats(articles, matcher)

  renderErasedInto(elHeaderDate, formatHeaderDate(new Date()), matcher, style, freshHighlightKey)
  renderErasedInto(elBrandSub, '国内・国際・経済・科学・不思議ニュース', matcher, style, freshHighlightKey)
  applyUiMetaErosion(stats)

  renderErasedInto(elBreakingText, breakingMessage, matcher, style, freshHighlightKey)
  elBreakingTag.textContent =
    world.eatenDevilIds.size + world.customEatenWords.size > 0 ? '概念欠損' : '速報'

  renderHunterStrip()

  elSourceStrip.textContent = ''
  const srcText = document.createElement('span')
  srcText.textContent = `情報源：${newsSources.slice(0, 5).join(' / ')}${newsSources.length > 5 ? ' ほか' : ''}`
  elSourceStrip.appendChild(srcText)
  if (stats.totalHits > 0 || stats.totalRewrites > 0) {
    const statPill = document.createElement('span')
    statPill.className = 'pill pill-erased-count'
    const hideNums = world.metaErosionEnabled && getActiveRipple().uiEffects.has('hide-numbers')
    statPill.textContent = hideNums
      ? '紙面全体で ██ 箇所の言葉が消失・改変中'
      : `紙面全体で 消失 ${stats.totalHits}語 / 改変 ${stats.totalRewrites}箇所`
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

  elTrendList.textContent = ''
  for (const kw of TREND_KEYWORDS) {
    const tag = document.createElement('span')
    tag.className = 'trend-tag'
    renderErasedInto(tag, kw, matcher, style, freshHighlightKey)
    elTrendList.appendChild(tag)
  }

  renderIncidentBoard(matcher, style)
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
  const ripple = getActiveRipple()
  const timeLost =
    world.metaErosionEnabled &&
    (ripple.uiEffects.has('shuffle-time') || ripple.uiEffects.has('hide-numbers'))
  const sec = Math.max(1, Math.ceil(world.autoHuntTimerSec))
  elAutoHuntStatus.textContent = timeLost
    ? '自律巡回中（放置捕食）：次まで ?? 秒'
    : `自律巡回中（放置捕食）：次まで ${sec} 秒`
}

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

  const counts = countErasedInText(`${art.title}\n${art.summary}\n${art.body}`, matcher)
  const totalAffected = counts.hits + counts.rewrites
  if (totalAffected > 0) {
    const hitPill = document.createElement('span')
    hitPill.className = 'pill pill-erased-count'
    const hideNums = world.metaErosionEnabled && getActiveRipple().uiEffects.has('hide-numbers')
    hitPill.textContent = hideNums
      ? '変質 ██'
      : counts.rewrites > 0
        ? `消失${counts.hits} / 改変${counts.rewrites}`
        : `消失 ${counts.hits}語`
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
      ? `関連する概念「${boss.concept}」と波及語が世界から欠落しました。`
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
    empty.textContent =
      'まだ概念は失われていません。怪しい記事を開いて悪魔の正体を推理・討伐するか、自律巡回を待つと言葉が消え始めます。'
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
// 記事詳細モーダル（本文＋読者コメント欄＋正体推理パネル）
// =========================================================
function openArticleModal(articleId: string): void {
  const art = articles.find((a) => a.id === articleId)
  if (!art) return
  openArticleId = articleId
  renderArticleDetail(art)
  elArticleModal.classList.remove('hidden')
}

function renderArticleDetail(art: NewsArticle): void {
  const matcher = getCurrentMatcher()
  const style = world.erasureStyle

  renderErasedInto(
    elModalArticleMeta,
    `${CATEGORY_LABELS[art.category]} ・ ${art.source} ・ ${formatRelativeTime(art.publishedAt)}`,
    matcher,
    style,
  )
  renderErasedInto(elModalArticleTitle, art.title, matcher, style, freshHighlightKey)

  const counts = countErasedInText(`${art.title}\n${art.summary}\n${art.body}`, matcher)
  if (counts.hits > 0 || counts.rewrites > 0) {
    elModalArticleErasureNote.classList.remove('hidden')
    elModalArticleErasureNote.textContent =
      counts.rewrites > 0
        ? `⚠ この記事は概念波及を受けており、${counts.hits} 箇所の言葉が消失・${counts.rewrites} 箇所が別の意味に改変されています。`
        : `⚠ この記事は概念捕食の影響を受けており、${counts.hits} 箇所の言葉が世界から消失しています。`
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

  // 読者コメント欄を描画（コメントにも概念消失＆辻褄合わせが適用される）
  renderArticleComments(art, matcher, style)

  // 正体推理＆出撃パネルを描画
  renderDeductionPanel(elModalDeductionBox, art)
}

function renderArticleComments(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): void {
  const comments = getCommentsForArticle(art)
  elModalCommentsSection.textContent = ''

  const h3 = document.createElement('h3')
  h3.className = 'comments-title'
  const hideNums = world.metaErosionEnabled && getActiveRipple().uiEffects.has('hide-numbers')
  h3.textContent = hideNums ? '読者コメント（██件）' : `読者コメント（${comments.length}件）`
  elModalCommentsSection.appendChild(h3)

  for (const c of comments) {
    const item = document.createElement('div')
    item.className = 'comment-item'

    const head = document.createElement('div')
    head.className = 'comment-head'

    const authorSpan = document.createElement('span')
    authorSpan.className = 'comment-author'
    renderErasedInto(authorSpan, c.author, matcher, style, freshHighlightKey)
    head.appendChild(authorSpan)

    const metaSpan = document.createElement('span')
    const metaText = hideNums
      ? `${c.timeLabel} ・ 共感 ██`
      : `${c.timeLabel} ・ 共感 ${c.likes}`
    renderErasedInto(metaSpan, metaText, matcher, style, freshHighlightKey)
    head.appendChild(metaSpan)
    item.appendChild(head)

    const bodyP = document.createElement('p')
    bodyP.className = 'comment-text'
    renderErasedInto(bodyP, c.text, matcher, style, freshHighlightKey)
    item.appendChild(bodyP)

    elModalCommentsSection.appendChild(item)
  }
}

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
    ? '普通のニュースやただのオカルト記事なら空振りになります。間違えた単語を喰らってもその言葉と連鎖語は消えますが、悪さをしている元凶は死にません。強く恐れられる概念ほど手強い悪魔になります。'
    : '記事を読まずに直接概念を指定して戦えます。強敵の構成要素（火薬・鉄・雷など）を先に喰らって弱体化させるのにも有効です。'
  container.appendChild(sub)

  const candidates = sourceArticle
    ? extractCandidateWords(sourceArticle)
    : ['靴下', '傘', '蚊', '階段', '満員電車', '爆弾', '火薬', '導火線', '鉄', '台風', '監視', '地震', '幽霊']

  let selectedWord = candidates[0] || ''

  const chipGrid = document.createElement('div')
  chipGrid.className = 'word-chip-grid'

  const inputRow = document.createElement('div')
  inputRow.className = 'deduction-input-row'
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'deduction-input'
  input.maxLength = 16
  input.placeholder = '自分で考えた言葉を入力（例：爆弾、鉄、猫、地震…）'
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

    const evalFear = evaluateConceptFear(selectedWord, articles, world.eatenDevilIds)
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
    const boostParts: string[] = []
    if (evalFear.newsBoost > 0) boostParts.push(`報道+${evalFear.newsBoost}`)
    if (evalFear.rippleShift !== 0) {
      const sign = evalFear.rippleShift > 0 ? `+${evalFear.rippleShift}` : String(evalFear.rippleShift)
      boostParts.push(`波及${sign}: ${evalFear.rippleReasons.slice(0, 2).join('・')}`)
    }
    const boostText = boostParts.length > 0 ? `（${boostParts.join(' / ')}）` : ''
    metaLine.textContent = alreadyEaten
      ? '✓ この概念はすでに世界から消失しています'
      : `捕食すると紙面から約 ${impact} 箇所が消失・改変 ${boostText}`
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
// 手動アクションバトル
// =========================================================
function startConceptBattle(rawWord: string, sourceArticle?: NewsArticle): void {
  const cleanWord = normalizeConceptWord(rawWord)
  if (!cleanWord) return

  const { spec, fear } = buildBattleDevilSpec(cleanWord, articles, world.eatenDevilIds)
  stopBattleLoop()
  world.inBattle = true
  elBattleResultCard.classList.add('hidden')
  elBattleRippleReport.classList.add('hidden')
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
    world.metaErosionEnabled,
  )

  activeBattleCtx = { engine, targetWord: cleanWord, sourceArticle }

  if (engine.activeCounterNotes.length > 0) {
    elBattleSynergyBar.classList.remove('hidden')
    elBattleSynergyBar.textContent = `概念波及シナジー：${engine.activeCounterNotes.join(' ／ ')}`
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

  elBattlePlayerHpText.textContent = snap.hideNumbers
    ? '??? / ???'
    : `${snap.playerHp} / ${snap.playerMaxHp}`
  elBattlePlayerHpBar.style.width = `${(snap.playerHp / snap.playerMaxHp) * 100}%`

  elBattleEnemyHpText.textContent = snap.hideNumbers
    ? '??? / ???'
    : `${snap.enemyHp} / ${snap.enemyMaxHp}`
  elBattleEnemyHpBar.style.width = `${(snap.enemyHp / snap.enemyMaxHp) * 100}%`

  elBattleCombo.textContent = snap.hideNumbers ? '? HIT' : `${snap.combo} HIT`
  elBattleIntent.textContent = snap.enemyIntentText

  if (snap.hostagesSliced > 0 || snap.catsSliced > 0) {
    const parts: string[] = []
    if (snap.hostagesSliced > 0) parts.push(`人質巻込 ${snap.hostagesSliced}人`)
    if (snap.catsSliced > 0) parts.push(`猫被害 ${snap.catsSliced}匹`)
    elBattleCollateralText.textContent = parts.join(' ／ ')
  } else {
    elBattleCollateralText.textContent = 'スワイプで斬る・HP自動回復'
  }
}

function renderBattleRippleReport(
  eatenKey: string,
  conceptLabel: string,
  dynamicWords: readonly string[],
): void {
  const lines = buildRippleSummaryLines(eatenKey, conceptLabel, articles, dynamicWords)
  elBattleRippleReport.textContent = ''
  if (lines.length === 0) {
    elBattleRippleReport.classList.add('hidden')
    return
  }

  elBattleRippleReport.classList.remove('hidden')
  const title = document.createElement('div')
  title.className = 'ripple-report-title'
  title.textContent = `波及レポート：「${conceptLabel}」消失による連鎖`
  elBattleRippleReport.appendChild(title)

  for (const line of lines) {
    const div = document.createElement('div')
    div.className = 'ripple-line'
    div.textContent = line
    elBattleRippleReport.appendChild(div)
  }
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

  const hostagesSliced = activeBattleCtx?.engine.hostagesSliced ?? 0
  const hostageSuffix =
    hostagesSliced > 0
      ? `（※討伐中に現場の人質 ${hostagesSliced} 名がギアソーに巻き込まれました）`
      : ''
  const tickerHostageSuffix = hostagesSliced > 0 ? `（※現場巻込 ${hostagesSliced}名）` : ''

  elBattleResultCard.classList.remove('hidden')

  if (res === 'eaten') {
    const impact = previewConceptWordImpact(articles, targetWord)
    const outcome = world.eatConceptWord(targetWord, sourceArticle)
    freshHighlightKey = outcome.eatenKey

    // 自由入力のカスタム語は即座に記事内共起語で初期波及し、裏で Wikipedia API 連鎖も引く
    let dynamicWords: string[] = []
    if (outcome.eatenKey.startsWith('custom:')) {
      const localWords = extractLocalCooccurrenceWords(outcome.conceptLabel, articles)
      if (localWords.length > 0) {
        world.setDynamicCascade(outcome.conceptLabel, localWords)
        dynamicWords = localWords
      }
      void triggerWikipediaCascade(outcome.conceptLabel)
    }

    elBattleResultBadge.classList.remove('hidden', 'verdict-hit', 'verdict-wrong', 'verdict-false')

    if (outcome.verdict === 'culprit_killed') {
      elBattleResultBadge.classList.add('verdict-hit')
      elBattleResultBadge.textContent = '推理的中・元凶討伐'
      elBattleResultTitle.textContent = `元凶「${outcome.devilName}」を捕食した！`
      elBattleResultDesc.textContent =
        `推理が的中！ 悪さをしていた本当の悪魔を討伐し、概念「${outcome.conceptLabel}」を世界から消去しました。ニュース紙面から ${impact} 箇所の言葉が消失・改変されました。${hostageSuffix}`
      breakingMessage = `【元凶討伐】「${outcome.conceptLabel}」が世界から消滅 — 記事 ${impact} 箇所に波及${tickerHostageSuffix}`
    } else if (outcome.verdict === 'wrong_target') {
      elBattleResultBadge.classList.add('verdict-wrong')
      elBattleResultBadge.textContent = '誤推理・元凶はまだ健在'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」は消えた……が、元凶ではない！`
      elBattleResultDesc.textContent =
        `「${outcome.devilName}」を喰らったことで、紙面から ${impact} 箇所の「${outcome.conceptLabel}」関連語が消失しました。しかし、この記事で悪さをしている本当の悪魔はまだ死んでいません！${hostageSuffix}`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」が消失（${impact} 箇所に波及） — 異常事態はなお継続中${tickerHostageSuffix}`
    } else if (outcome.verdict === 'false_alarm') {
      elBattleResultBadge.classList.add('verdict-false')
      elBattleResultBadge.textContent = '空振り・ただのニュースだった'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」が世界から消えた`
      elBattleResultDesc.textContent =
        `「${outcome.devilName}」を喰らい、ニュースから ${impact} 箇所の言葉が失われました。……しかし、もともとこの記事に悪魔の仕業はなかったようです。${hostageSuffix}`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」に関する記述が ${impact} 箇所から消失${tickerHostageSuffix}`
    } else {
      elBattleResultBadge.classList.add('verdict-hit')
      elBattleResultBadge.textContent = '概念捕食完了'
      elBattleResultTitle.textContent = `「${outcome.conceptLabel}」を捕食した！`
      elBattleResultDesc.textContent =
        `${outcome.devilName}を喰い尽くし、ニュース紙面から ${impact} 箇所の言葉が消失・改変されました。${hostageSuffix}`
      breakingMessage = `【概念消失】「${outcome.conceptLabel}」が世界から消滅 — 記事 ${impact} 箇所に波及${tickerHostageSuffix}`
    }

    renderBattleRippleReport(outcome.eatenKey, outcome.conceptLabel, dynamicWords)
    elBtnBattleRetry.classList.add('hidden')
    renderAll()
    window.setTimeout(() => {
      freshHighlightKey = undefined
    }, 1500)
  } else if (res === 'defeated') {
    elBattleResultBadge.classList.add('hidden')
    elBattleRippleReport.classList.add('hidden')
    elBattleResultTitle.textContent = '顎刃が撃退された…'
    elBattleResultDesc.textContent =
      `${spec.name}の恐怖の反動に耐えきれませんでした！ HPは自動で回復するので少し様子を見つつ、人質を斬って回復したり、関連する構成概念の悪魔を先に喰らって弱体化しましょう。（※🐱猫だけは絶対に斬らないでください！）`
    elBtnBattleRetry.classList.remove('hidden')
  }
}

// =========================================================
// 消失図鑑
// =========================================================
function renderCodex(): void {
  elCodexBody.textContent = ''

  const eatenKnown = DEVILS.filter((d) => world.eatenDevilIds.has(d.id))
  const customList = [...world.customEatenWords]

  const intro = document.createElement('p')
  intro.style.fontSize = '12.5px'
  intro.style.color = '#5a6475'
  intro.style.marginTop = '0'
  intro.textContent = `これまでに世界から消去した概念：計 ${eatenKnown.length + customList.length} 件（うち街の事件元凶 ${eatenKnown.length} / ${DEVILS.length} 体）。ここから「吐き戻す」と、連鎖消失や UI メタ侵食も即座に元へ戻ります。`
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
      const rule = getRippleRule(d.id)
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
      const cascadeSample = rule?.cascadeWords.slice(0, 4).join(' / ')
      w.textContent = cascadeSample
        ? `直接：${d.words.slice(0, 4).join(' / ')} ｜ 連鎖：${cascadeSample}`
        : `消失中の語：${d.words.slice(0, 6).join(' / ')}`
      card.appendChild(w)

      const actions = document.createElement('div')
      actions.className = 'codex-actions'
      const resBtn = document.createElement('button')
      resBtn.type = 'button'
      resBtn.className = 'codex-btn'
      resBtn.textContent = '吐き戻して復元'
      resBtn.addEventListener('click', () => {
        world.restoreKey(d.id)
        pushToast(`概念「${d.concept}」と波及効果をすべて復元しました。`)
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
      const fear = evaluateConceptFear(word, articles, world.eatenDevilIds)
      const cascades = world.dynamicCascades[word] ?? []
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
      w.textContent =
        cascades.length > 0
          ? `直接：${word} ｜ 連鎖：${cascades.slice(0, 4).join(' / ')}`
          : `消失中の語：${word}`
      card.appendChild(w)

      const actions = document.createElement('div')
      actions.className = 'codex-actions'
      const resBtn = document.createElement('button')
      resBtn.type = 'button'
      resBtn.className = 'codex-btn'
      resBtn.textContent = '吐き戻して復元'
      resBtn.addEventListener('click', () => {
        world.restoreKey(`custom:${word}`)
        pushToast(`言葉「${word}」と連鎖波及を復元しました。`)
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
  elChkParadoxRewrite.checked = world.paradoxRewriteEnabled
  elChkMetaErosion.checked = world.metaErosionEnabled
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
      breakingMessage = `【自律捕食】顎刃が「${d.name}」を喰らった — 紙面から「${d.concept}」周辺 ${impact} 箇所が消失`
      pushToast(`顎刃が自律巡回で「${d.name}」を捕食！ニュース ${impact} 箇所に波及しました。`)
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

  elBtnRefreshNews.addEventListener('click', () => {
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

  // バトル操作：キャンバス上をスワイプ／タップしてギアソーで斬る
  let slicingPointerId: number | null = null
  let lastSlicePos: { x: number; y: number } | null = null
  let sliceMoved = false

  const toCanvasCoords = (ev: PointerEvent): { x: number; y: number } => {
    const rect = elBattleCanvas.getBoundingClientRect()
    const scaleX = BATTLE_CANVAS_W / Math.max(1, rect.width)
    const scaleY = BATTLE_CANVAS_H / Math.max(1, rect.height)
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    }
  }

  elBattleCanvas.addEventListener('pointerdown', (ev) => {
    if (!activeBattleCtx || activeBattleCtx.engine.result !== 'ongoing') return
    ev.preventDefault()
    slicingPointerId = ev.pointerId
    try {
      elBattleCanvas.setPointerCapture(ev.pointerId)
    } catch {
      // 一部環境で setPointerCapture が失敗しても継続
    }
    const pos = toCanvasCoords(ev)
    lastSlicePos = pos
    sliceMoved = false
    activeBattleCtx.engine.setPointerState(pos.x, pos.y, true)
  })

  elBattleCanvas.addEventListener('pointermove', (ev) => {
    if (!activeBattleCtx || activeBattleCtx.engine.result !== 'ongoing') return
    const pos = toCanvasCoords(ev)
    if (slicingPointerId !== ev.pointerId || !lastSlicePos) {
      if (ev.pointerType === 'mouse') {
        activeBattleCtx.engine.setPointerState(pos.x, pos.y, false)
      }
      return
    }
    ev.preventDefault()
    const dist = Math.hypot(pos.x - lastSlicePos.x, pos.y - lastSlicePos.y)
    if (dist >= 3) {
      sliceMoved = true
      activeBattleCtx.engine.sliceSegment(lastSlicePos.x, lastSlicePos.y, pos.x, pos.y)
      lastSlicePos = pos
    }
  })

  const endSlice = (ev: PointerEvent) => {
    if (slicingPointerId !== ev.pointerId) return
    if (activeBattleCtx && lastSlicePos && !sliceMoved) {
      // 短いタップでもその場を軽く一閃できる
      activeBattleCtx.engine.sliceAtPoint(lastSlicePos.x, lastSlicePos.y)
    }
    slicingPointerId = null
    lastSlicePos = null
    sliceMoved = false
    if (activeBattleCtx) {
      activeBattleCtx.engine.setPointerState(BATTLE_CANVAS_W * 0.5, BATTLE_CANVAS_H - 20, false)
    }
  }

  elBattleCanvas.addEventListener('pointerup', endSlice)
  elBattleCanvas.addEventListener('pointercancel', endSlice)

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
    if (ev.key === 'e' || ev.key === 'E' || ev.key === 'Enter') {
      if (activeBattleCtx.engine.canEat()) {
        ev.preventDefault()
        activeBattleCtx.engine.actionEat()
      }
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
  elChkParadoxRewrite.addEventListener('change', () => {
    world.setParadoxRewriteEnabled(elChkParadoxRewrite.checked)
    renderAll()
  })
  elChkMetaErosion.addEventListener('change', () => {
    world.setMetaErosionEnabled(elChkMetaErosion.checked)
    renderAll()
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
  baseArticles = res.articles
  newsSources = res.sources
  newsFetchedAt = res.fetchedAt
  rebuildVisibleArticles()
  const totalEaten = world.eatenDevilIds.size + world.customEatenWords.size
  if (totalEaten > 0) {
    const matcher = getCurrentMatcher()
    const stats = computeWorldErasureStats(articles, matcher)
    breakingMessage = `【概念欠損】紙面全体で ${stats.totalHits} 箇所消失・${stats.totalRewrites} 箇所改変（捕食済み ${totalEaten} 件）`
  } else if (articles[0]) {
    breakingMessage = `${articles[0].title}（${articles[0].source}）`
  }
  renderAll()
  if (showToast) {
    pushToast(`最新ニュース ${baseArticles.length} 件を読み込みました。`)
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
        worldHeadlineCount: number
        occultArticleCount: number
        erasedTotalHits: number
        rewrittenTotalHits: number
        cascadeTotalHits: number
        collapsePercent: number
        sources: string[]
        fetchedAt: string
      }
      getRippleState: () => {
        cascadeCount: number
        rewriteCount: number
        uiEffects: string[]
        battleEffects: string[]
        worldHeadlineIds: string[]
        fearDeltas: Record<string, number>
      }
      triggerWikiRipple: (word: string) => Promise<string[]>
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
    const matcher = getCurrentMatcher()
    const stats = computeWorldErasureStats(articles, matcher)
    return {
      ...world.getStateSummary(),
      articleCount: articles.length,
      worldHeadlineCount: articles.filter((a) => a.kind === 'world_ripple').length,
      occultArticleCount: articles.filter((a) => a.category === 'occult').length,
      erasedTotalHits: stats.totalHits,
      rewrittenTotalHits: stats.totalRewrites,
      cascadeTotalHits: stats.totalCascadeHits,
      collapsePercent: stats.collapsePercent,
      sources: newsSources,
      fetchedAt: newsFetchedAt,
    }
  },
  getRippleState: () => {
    const r = getActiveRipple()
    const fearDeltas: Record<string, number> = {}
    for (const [k, v] of r.fearDeltas.entries()) {
      fearDeltas[k] = v.delta
    }
    return {
      cascadeCount: r.cascadeWords.size,
      rewriteCount: r.rewrites.size,
      uiEffects: [...r.uiEffects],
      battleEffects: [...r.battleEffects],
      worldHeadlineIds: r.worldHeadlines.map((h) => h.template.id),
      fearDeltas,
    }
  },
  triggerWikiRipple: async (word: string) => {
    const clean = normalizeConceptWord(word)
    const related = await fetchWikipediaRelatedWords(clean)
    if (related.length > 0) {
      world.setDynamicCascade(clean, related)
    }
    return related
  },
  eatWord: (word: string, articleId?: string) => {
    const art = articleId ? articles.find((a) => a.id === articleId) : undefined
    const res = world.eatConceptWord(word, art)
    freshHighlightKey = res.eatenKey
    if (res.eatenKey.startsWith('custom:')) {
      const localWords = extractLocalCooccurrenceWords(res.conceptLabel, articles)
      if (localWords.length > 0) {
        world.setDynamicCascade(res.conceptLabel, localWords)
      }
      void triggerWikipediaCascade(res.conceptLabel)
    }
    const impact = previewConceptWordImpact(articles, word)
    breakingMessage = `【概念消失】「${res.conceptLabel}」が消失（${impact} 箇所に波及）`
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
  evalFear: (word: string) => evaluateConceptFear(word, articles, world.eatenDevilIds),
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
