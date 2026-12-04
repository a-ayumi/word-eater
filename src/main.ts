import './style.css'
import { DEVILS, getDevilById, type DevilSpec, type NewsCategory } from './data/devils'
import type { NewsArticle } from './data/fallbackNews'
import { BattleEngine, type BattleResult } from './game/battle'
import {
  buildErasureMatcher,
  computeWorldErasureStats,
  countErasedInText,
  previewDevilImpact,
  renderErasedInto,
  type ErasureStyle,
} from './game/erasure'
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
  science: '科学・IT',
  world: '国際',
  anomaly: '異変',
}

const TREND_KEYWORDS = [
  '#日銀会合と円相場',
  '#台風と豪雨警戒',
  '#臨海部の爆弾の悪魔',
  '#AI衛星通信と電波',
  '#電気自動車の充電時間',
  '#防犯カメラ監視ルール',
  '#鋼鉄リサイクル新工法',
  '#北日本の初雪と気温',
  '#旧花火工場の自然発火',
  '#時計台の停止現象',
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
let freshHighlightDevilId: string | undefined
let breakingMessage = '無料公開ニュースを受信中…'

let activeBattle: BattleEngine | null = null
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
const elModalDevilBox = mustEl<HTMLElement>('modal-devil-box')

const elBattleModal = mustEl<HTMLElement>('battle-modal')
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

// =========================================================
// トースト通知
// =========================================================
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
// ニュース画面全体の描画
// =========================================================
function renderAll(): void {
  const matcher = buildErasureMatcher(world.eatenDevilIds)
  const style = world.erasureStyle
  const stats = computeWorldErasureStats(articles, matcher)

  // ヘッダー日時・サブタイトル自体も概念消滅の影響を受ける！
  renderErasedInto(elHeaderDate, formatHeaderDate(new Date()), matcher, style, freshHighlightDevilId)
  renderErasedInto(elBrandSub, '国内・国際・経済・科学・社会ニュース', matcher, style, freshHighlightDevilId)
  elCodexBadge.textContent = `${world.eatenDevilIds.size}/${DEVILS.length}`
  elCollapseValue.textContent = `${stats.collapsePercent.toFixed(1)}%`

  // 速報バー
  renderErasedInto(elBreakingText, breakingMessage, matcher, style, freshHighlightDevilId)
  elBreakingTag.textContent = world.eatenDevilIds.size > 0 ? '概念異変' : '速報'

  // 自律巡回ステータスバー
  renderHunterStrip()

  // ソース情報バー
  elSourceStrip.textContent = ''
  const srcText = document.createElement('span')
  srcText.textContent = `情報源：${newsSources.join(' / ')}（無料公開フィード）`
  elSourceStrip.appendChild(srcText)
  if (stats.totalHits > 0) {
    const statPill = document.createElement('span')
    statPill.className = 'pill pill-erased-count'
    statPill.textContent = `紙面全体で ${stats.totalHits} 箇所の言葉が消失中`
    elSourceStrip.appendChild(statPill)
  }

  // カテゴリフィルタ
  const filtered = articles.filter((a) => {
    if (activeCategory === 'all') return true
    if (activeCategory === 'anomaly') return a.kind === 'anomaly'
    return a.category === activeCategory
  })

  // ヒーロー記事（1本目）
  elHeroArticle.textContent = ''
  const hero = filtered[0]
  if (hero) {
    elHeroArticle.appendChild(buildHeroCard(hero, matcher, style))
  }

  // 残りの記事リスト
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

  // サイドバー：トレンドワード（悪魔を食べるとトレンドからも言葉が消える！）
  elTrendList.textContent = ''
  for (const kw of TREND_KEYWORDS) {
    const tag = document.createElement('span')
    tag.className = 'trend-tag'
    renderErasedInto(tag, kw, matcher, style, freshHighlightDevilId)
    elTrendList.appendChild(tag)
  }

  // サイドバー：大悪魔 警戒ファイル
  renderBossBoard(matcher, style)

  // サイドバー：消失ログ
  renderErasureLog()

  // 開いているモーダルがあれば再描画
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
    elAutoHuntStatus.textContent = '顎刃・自律巡回：停止中（設定から再開可能）'
    return
  }
  if (remainingDaily === 0) {
    elAutoHuntDot.className = 'hunter-dot paused'
    elAutoHuntStatus.textContent = '顎刃・自律巡回：街の日常小悪魔をすべて捕食済み'
    return
  }
  elAutoHuntDot.className = 'hunter-dot'
  const sec = Math.max(1, Math.ceil(world.autoHuntTimerSec))
  elAutoHuntStatus.textContent = `自律巡回中（放置捕食）：次まで ${sec} 秒`
}

function buildMetaRow(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const row = document.createElement('div')
  row.className = 'card-meta-row'

  const catPill = document.createElement('span')
  catPill.className = art.kind === 'anomaly' ? 'pill pill-anomaly' : 'pill'
  catPill.textContent = art.kind === 'anomaly' ? '⚠ 異変' : CATEGORY_LABELS[art.category]
  row.appendChild(catPill)

  if (art.devilId && world.eatenDevilIds.has(art.devilId)) {
    const eatenPill = document.createElement('span')
    eatenPill.className = 'pill pill-eaten'
    eatenPill.textContent = '捕食済み'
    row.appendChild(eatenPill)
  }

  const hits = countErasedInText(`${art.title}\n${art.summary}\n${art.body}`, matcher).hits
  if (hits > 0) {
    const hitPill = document.createElement('span')
    hitPill.className = 'pill pill-erased-count'
    hitPill.textContent = `消失 ${hits}語`
    row.appendChild(hitPill)
  }

  const srcSpan = document.createElement('span')
  renderErasedInto(srcSpan, art.source, matcher, style, freshHighlightDevilId)
  row.appendChild(srcSpan)

  const timeSpan = document.createElement('span')
  renderErasedInto(timeSpan, formatRelativeTime(art.publishedAt), matcher, style, freshHighlightDevilId)
  row.appendChild(timeSpan)

  return row
}

function buildHeroCard(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const card = document.createElement('article')
  card.className = art.kind === 'anomaly' ? 'hero-card is-anomaly' : 'hero-card'
  card.addEventListener('click', () => openArticleModal(art.id))

  card.appendChild(buildMetaRow(art, matcher, style))

  const h2 = document.createElement('h2')
  h2.className = 'hero-title'
  renderErasedInto(h2, art.title, matcher, style, freshHighlightDevilId)
  card.appendChild(h2)

  const p = document.createElement('p')
  p.className = 'hero-summary'
  renderErasedInto(p, art.summary, matcher, style, freshHighlightDevilId)
  card.appendChild(p)

  if (art.devilId && !world.eatenDevilIds.has(art.devilId)) {
    card.appendChild(buildInlineHuntStrip(art.devilId))
  }

  return card
}

function buildArticleRow(
  art: NewsArticle,
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): HTMLElement {
  const row = document.createElement('article')
  row.className = art.kind === 'anomaly' ? 'article-row is-anomaly' : 'article-row'
  row.addEventListener('click', () => openArticleModal(art.id))

  row.appendChild(buildMetaRow(art, matcher, style))

  const h3 = document.createElement('h3')
  h3.className = 'article-row-title'
  renderErasedInto(h3, art.title, matcher, style, freshHighlightDevilId)
  row.appendChild(h3)

  const p = document.createElement('p')
  p.className = 'article-row-summary'
  renderErasedInto(p, art.summary, matcher, style, freshHighlightDevilId)
  row.appendChild(p)

  if (art.devilId && !world.eatenDevilIds.has(art.devilId)) {
    row.appendChild(buildInlineHuntStrip(art.devilId))
  }

  return row
}

function buildInlineHuntStrip(devilId: string): HTMLElement {
  const devil = getDevilById(devilId)
  const wrap = document.createElement('div')
  wrap.className = 'article-hunt-inline'

  const hint = document.createElement('span')
  hint.style.fontSize = '11px'
  hint.style.color = '#991b1b'
  hint.style.fontWeight = '700'
  if (devil) {
    const impact = previewDevilImpact(articles, devil.id)
    hint.textContent =
      devil.tier === 'boss'
        ? `大悪魔（危険度 ★${devil.danger}） / 捕食で ${impact} 語消失`
        : `出没確認（危険度 ★${devil.danger}） / 捕食で ${impact} 語消失`
  }
  wrap.appendChild(hint)

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'inline-hunt-btn'
  btn.textContent = '顎刃を出撃させる ⚔'
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    startBattle(devilId)
  })
  wrap.appendChild(btn)

  return wrap
}

function renderBossBoard(
  matcher: ReturnType<typeof buildErasureMatcher>,
  style: ErasureStyle,
): void {
  elBossBoard.textContent = ''
  const bosses = DEVILS.filter((d) => d.tier === 'boss')
  for (const boss of bosses) {
    const isEaten = world.eatenDevilIds.has(boss.id)
    const status = world.getBossCounterStatus(boss.id)

    const card = document.createElement('div')
    card.className = isEaten ? 'boss-item eaten' : 'boss-item'

    const head = document.createElement('div')
    head.className = 'boss-item-head'
    const nameEl = document.createElement('span')
    nameEl.className = 'boss-item-name'
    renderErasedInto(nameEl, boss.name, matcher, style, freshHighlightDevilId)
    head.appendChild(nameEl)

    const badge = document.createElement('span')
    badge.className = isEaten ? 'pill pill-eaten' : 'pill pill-anomaly'
    badge.textContent = isEaten ? '捕食済み' : `弱点 ${status.eaten}/${status.total}`
    head.appendChild(badge)
    card.appendChild(head)

    const sub = document.createElement('div')
    sub.className = 'boss-item-sub'
    renderErasedInto(sub, boss.subtitle, matcher, style, freshHighlightDevilId)
    card.appendChild(sub)

    const chips = document.createElement('div')
    chips.className = 'boss-counters-mini'
    for (const c of boss.counters) {
      const cDevil = getDevilById(c.devilId)
      if (!cDevil) continue
      const done = world.eatenDevilIds.has(c.devilId)
      const ch = document.createElement('button')
      ch.type = 'button'
      ch.className = done ? 'counter-chip done' : 'counter-chip'
      ch.textContent = done ? `✓ ${cDevil.concept} 消失済` : `未捕食：${cDevil.name}`
      ch.addEventListener('click', () => openArticleModal(`devil-news-${c.devilId}`))
      chips.appendChild(ch)
    }
    card.appendChild(chips)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = isEaten ? 'secondary-btn' : 'inline-hunt-btn'
    btn.style.width = '100%'
    btn.textContent = isEaten ? '詳細記事を見る' : '警戒記事を読む / 出撃'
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
    empty.textContent = 'まだ概念は失われていません。異変記事から悪魔を狩るか、自律巡回を待つとニュースから言葉が消え始めます。'
    elErasureLog.appendChild(empty)
    return
  }

  for (const rec of world.eatenLog.slice(0, 8)) {
    const d = getDevilById(rec.devilId)
    if (!d) continue
    const row = document.createElement('div')
    row.className = 'log-row'

    const left = document.createElement('span')
    left.textContent =
      rec.mode === 'auto'
        ? `【自律】${d.name}（${d.concept}）`
        : `【討伐】${d.name}（${d.concept}）`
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
// 記事詳細モーダル
// =========================================================
function openArticleModal(articleId: string): void {
  const art = articles.find((a) => a.id === articleId)
  if (!art) return
  openArticleId = articleId
  if (art.devilId) {
    world.discoverDevil(art.devilId)
  }
  renderArticleDetail(art)
  elArticleModal.classList.remove('hidden')
}

function renderArticleDetail(art: NewsArticle): void {
  const matcher = buildErasureMatcher(world.eatenDevilIds)
  const style = world.erasureStyle

  renderErasedInto(
    elModalArticleMeta,
    `${art.source} ・ ${formatRelativeTime(art.publishedAt)}`,
    matcher,
    style,
  )
  renderErasedInto(elModalArticleTitle, art.title, matcher, style, freshHighlightDevilId)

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
    renderErasedInto(p, para, matcher, style, freshHighlightDevilId)
    elModalArticleBody.appendChild(p)
  }

  if (art.url) {
    elModalArticleLinkWrap.classList.remove('hidden')
    elModalArticleLink.href = art.url
  } else {
    elModalArticleLinkWrap.classList.add('hidden')
  }

  // 異変記事の場合は悪魔インテル＆出撃ボタンを表示
  if (art.devilId) {
    const devil = getDevilById(art.devilId)
    if (devil) {
      renderDevilIntelBox(devil)
      elModalDevilBox.classList.remove('hidden')
      return
    }
  }
  elModalDevilBox.classList.add('hidden')
}

function renderDevilIntelBox(devil: DevilSpec): void {
  elModalDevilBox.textContent = ''
  const isEaten = world.eatenDevilIds.has(devil.id)

  const head = document.createElement('div')
  head.className = 'devil-intel-head'
  const title = document.createElement('div')
  title.className = 'devil-intel-title'
  title.textContent = `${devil.name}（概念：${devil.concept}）`
  head.appendChild(title)

  const danger = document.createElement('span')
  danger.className = 'pill pill-anomaly'
  danger.textContent = `危険度 ★${devil.danger}`
  head.appendChild(danger)
  elModalDevilBox.appendChild(head)

  const wordsDiv = document.createElement('div')
  wordsDiv.className = 'devil-words-preview'
  wordsDiv.textContent = `捕食で消失する主な語彙：${devil.words.slice(0, 7).join(' / ')}`
  elModalDevilBox.appendChild(wordsDiv)

  const impact = previewDevilImpact(articles, devil.id)
  const impactLine = document.createElement('div')
  impactLine.className = 'devil-impact-line'
  impactLine.textContent = isEaten
    ? `✓ 捕食済み — 現在ニュース紙面から ${impact} 箇所の言葉が消滅しています`
    : `▶ この悪魔を喰らうと、現在のニュース全体から ${impact} 箇所の言葉が消滅します`
  elModalDevilBox.appendChild(impactLine)

  // ボスの場合は「先に食べておくと有利になる悪魔」リストを表示
  if (devil.counters.length > 0) {
    const sub = document.createElement('div')
    sub.style.fontSize = '12px'
    sub.style.fontWeight = '700'
    sub.style.marginBottom = '4px'
    sub.textContent = '記事から判明した弱点構成（先に喰らうとボス戦が劇的に有利）'
    elModalDevilBox.appendChild(sub)

    const list = document.createElement('div')
    list.className = 'devil-counter-list'
    for (const c of devil.counters) {
      const cDevil = getDevilById(c.devilId)
      if (!cDevil) continue
      const done = world.eatenDevilIds.has(c.devilId)
      const row = document.createElement('div')
      row.className = done ? 'devil-counter-row done' : 'devil-counter-row'

      const info = document.createElement('div')
      const nameStrong = document.createElement('strong')
      nameStrong.textContent = done ? `✓ ${cDevil.name}（捕食済）` : `${cDevil.name}`
      info.appendChild(nameStrong)
      const eff = document.createElement('div')
      eff.style.fontSize = '11px'
      eff.style.color = '#cbd5e1'
      eff.textContent = c.effectLabel
      info.appendChild(eff)
      row.appendChild(info)

      if (!done) {
        const jump = document.createElement('button')
        jump.type = 'button'
        jump.className = 'jump-counter-btn'
        jump.textContent = '記事へ'
        jump.addEventListener('click', () => openArticleModal(`devil-news-${c.devilId}`))
        row.appendChild(jump)
      }
      list.appendChild(row)
    }
    elModalDevilBox.appendChild(list)
  }

  if (isEaten) {
    const restoreBtn = document.createElement('button')
    restoreBtn.type = 'button'
    restoreBtn.className = 'secondary-btn'
    restoreBtn.style.width = '100%'
    restoreBtn.textContent = `「${devil.concept}」を吐き戻してニュースへ復元する`
    restoreBtn.addEventListener('click', () => {
      world.restoreDevil(devil.id)
      pushToast(`概念「${devil.concept}」を復元しました。`)
    })
    elModalDevilBox.appendChild(restoreBtn)
  } else {
    const fightBtn = document.createElement('button')
    fightBtn.type = 'button'
    fightBtn.className = 'primary-btn'
    fightBtn.textContent = `顎刃を出撃させて「${devil.name}」と戦う ⚔`
    fightBtn.addEventListener('click', () => {
      elArticleModal.classList.add('hidden')
      startBattle(devil.id)
    })
    elModalDevilBox.appendChild(fightBtn)
  }
}

// =========================================================
// 手動アクションバトル
// =========================================================
function startBattle(devilId: string): void {
  const devil = getDevilById(devilId)
  if (!devil) return

  stopBattleLoop()
  world.inBattle = true
  elBattleResultCard.classList.add('hidden')
  elBattleModal.classList.remove('hidden')

  elBattleDevilName.textContent = devil.name
  elBattleEnemyConcept.textContent = `概念：${devil.concept}`

  activeBattle = new BattleEngine(devil, world.eatenDevilIds, world.quality, (res) => {
    handleBattleFinish(devil, res)
  })

  if (activeBattle.activeCounterNotes.length > 0) {
    elBattleSynergyBar.classList.remove('hidden')
    elBattleSynergyBar.textContent = `事前捕食シナジー発動：${activeBattle.activeCounterNotes.join(' ／ ')}`
  } else if (devil.counters.length > 0) {
    elBattleSynergyBar.classList.remove('hidden')
    elBattleSynergyBar.textContent = '⚠ 弱点となる関連悪魔が未捕食です（正面突破は高難度！）'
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
  if (!activeBattle) return
  const dt = Math.min(0.05, (now - lastBattleTime) / 1000)
  lastBattleTime = now

  activeBattle.update(dt)
  if (battleCtx) {
    activeBattle.render(battleCtx)
  }
  syncBattleHud()

  if (activeBattle && activeBattle.result === 'ongoing') {
    battleRafId = window.requestAnimationFrame(battleLoop)
  }
}

function syncBattleHud(): void {
  if (!activeBattle) return
  const snap = activeBattle.getSnapshot()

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

function handleBattleFinish(devil: DevilSpec, res: BattleResult): void {
  stopBattleLoop()
  world.inBattle = false

  if (res === 'retreated') {
    elBattleModal.classList.add('hidden')
    activeBattle = null
    return
  }

  elBattleResultCard.classList.remove('hidden')

  if (res === 'eaten') {
    const impact = previewDevilImpact(articles, devil.id)
    freshHighlightDevilId = devil.id
    world.eatDevil(devil.id, 'manual')
    breakingMessage = `【概念消失】「${devil.concept}」が世界から消滅 — ニュース記事 ${impact} 箇所が欠落`
    elBattleResultTitle.textContent = `「${devil.concept}」を捕食した！`
    elBattleResultDesc.textContent =
      `${devil.name}を完全に喰い尽くしました。世界から「${devil.words.slice(0, 5).join('・')}」などの概念が消滅し、ニュースサイトの ${impact} 箇所から言葉が失われました。`
    elBtnBattleRetry.classList.add('hidden')
    renderAll()
    window.setTimeout(() => {
      freshHighlightDevilId = undefined
    }, 1500)
  } else if (res === 'defeated') {
    elBattleResultTitle.textContent = '顎刃が撃退された…'
    const status = world.getBossCounterStatus(devil.id)
    if (status.total > 0 && status.remainingCounterIds.length > 0) {
      const names = status.remainingCounterIds
        .map((id) => getDevilById(id)?.name ?? id)
        .join('・')
      elBattleResultDesc.textContent =
        `${devil.name}の猛攻に押し切られました。ニュース記事から「${names}」を見つけて先に喰らっておくと、敵の装甲や大技そのものを世界から消して有利に戦えます！`
    } else {
      elBattleResultDesc.textContent =
        '敵の赤い予兆に合わせて「回避（Shift）」を押すとジャスト回避が発動し、敵が大きく怯みます！'
    }
    elBtnBattleRetry.classList.remove('hidden')
  }
}

// =========================================================
// 概念図鑑・設定・不在レポート
// =========================================================
function renderCodex(): void {
  elCodexBody.textContent = ''
  const groups: Array<{ title: string; list: DevilSpec[] }> = [
    { title: '大悪魔（ボス級）', list: DEVILS.filter((d) => d.tier === 'boss') },
    { title: '弱点関連の悪魔（先に喰らうと大悪魔が弱体化）', list: DEVILS.filter((d) => d.tier === 'counter') },
    { title: '日常の小悪魔（放置中・不在中にも自律捕食される）', list: DEVILS.filter((d) => d.tier === 'daily') },
  ]

  for (const g of groups) {
    const h = document.createElement('h3')
    h.className = 'codex-group-title'
    h.textContent = g.title
    elCodexBody.appendChild(h)

    const grid = document.createElement('div')
    grid.className = 'codex-grid'
    for (const d of g.list) {
      const eaten = world.eatenDevilIds.has(d.id)
      const impact = previewDevilImpact(articles, d.id)
      const card = document.createElement('div')
      card.className = eaten ? 'codex-card eaten' : 'codex-card'

      const head = document.createElement('div')
      head.className = 'codex-card-head'
      const nm = document.createElement('strong')
      nm.textContent = `${d.name}（${d.concept}）`
      head.appendChild(nm)
      const st = document.createElement('span')
      st.className = eaten ? 'pill pill-anomaly' : 'pill'
      st.textContent = eaten ? '消失中' : `${impact}語`
      head.appendChild(st)
      card.appendChild(head)

      const w = document.createElement('div')
      w.className = 'codex-words'
      w.textContent = `対象語：${d.words.slice(0, 6).join(' / ')}`
      card.appendChild(w)

      const actions = document.createElement('div')
      actions.className = 'codex-actions'

      const readBtn = document.createElement('button')
      readBtn.type = 'button'
      readBtn.className = 'codex-btn'
      readBtn.textContent = '記事を読む'
      readBtn.addEventListener('click', () => {
        elCodexModal.classList.add('hidden')
        openArticleModal(`devil-news-${d.id}`)
      })
      actions.appendChild(readBtn)

      if (eaten) {
        const resBtn = document.createElement('button')
        resBtn.type = 'button'
        resBtn.className = 'codex-btn'
        resBtn.textContent = '吐き戻す'
        resBtn.addEventListener('click', () => {
          world.restoreDevil(d.id)
          pushToast(`「${d.concept}」をニュースへ復元しました。`)
        })
        actions.appendChild(resBtn)
      } else {
        const huntBtn = document.createElement('button')
        huntBtn.type = 'button'
        huntBtn.className = 'codex-btn codex-btn-hunt'
        huntBtn.textContent = '出撃 ⚔'
        huntBtn.addEventListener('click', () => {
          elCodexModal.classList.add('hidden')
          startBattle(d.id)
        })
        actions.appendChild(huntBtn)
      }

      card.appendChild(actions)
      grid.appendChild(card)
    }
    elCodexBody.appendChild(grid)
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

  const note = document.createElement('p')
  note.style.fontSize = '12.5px'
  note.style.color = '#64748b'
  note.textContent = 'ニュース記事から該当する言葉がすでに消滅しています。必要なら概念図鑑からいつでも「吐き戻し（復元）」できます。'
  elOfflineBody.appendChild(note)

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
  if (ev.type === 'auto-hunt' && ev.devilId) {
    const d = getDevilById(ev.devilId)
    if (d) {
      const impact = previewDevilImpact(articles, d.id)
      freshHighlightDevilId = d.id
      breakingMessage = `【自律捕食】顎刃が「${d.name}」を喰らった — 紙面から「${d.concept}」${impact} 箇所が消失`
      pushToast(`顎刃が自律巡回で「${d.name}」を捕食！ニュースから ${impact} 語が消滅しました。`)
      window.setTimeout(() => {
        freshHighlightDevilId = undefined
      }, 1500)
    }
  }
  renderAll()
})

function bindEvents(): void {
  // カテゴリタブ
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
  mustEl('btn-quick-hunt').addEventListener('click', () => {
    renderCodex()
    elCodexModal.classList.remove('hidden')
  })
  mustEl('btn-close-codex').addEventListener('click', () => elCodexModal.classList.add('hidden'))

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

  // バトル操作ボタン
  elBtnSlash.addEventListener('click', () => activeBattle?.actionSlash())
  elBtnDodge.addEventListener('click', () => activeBattle?.actionDodge())
  elBtnBite.addEventListener('click', () => activeBattle?.actionBite())
  elBtnEat.addEventListener('click', () => activeBattle?.actionEat())
  mustEl('btn-battle-retreat').addEventListener('click', () => activeBattle?.retreat())
  elBtnBattleBack.addEventListener('click', () => {
    elBattleModal.classList.add('hidden')
    activeBattle = null
  })
  elBtnBattleRetry.addEventListener('click', () => {
    if (activeBattle) {
      startBattle(activeBattle.devil.id)
    }
  })

  // バトル用キーボード操作
  window.addEventListener('keydown', (ev) => {
    if (!activeBattle || elBattleModal.classList.contains('hidden')) return
    if (ev.code === 'Space' || ev.key === 'j' || ev.key === 'J') {
      ev.preventDefault()
      activeBattle.actionSlash()
    } else if (ev.key === 'Shift' || ev.key === 'k' || ev.key === 'K') {
      ev.preventDefault()
      activeBattle.actionDodge()
    } else if (ev.key === 'l' || ev.key === 'L') {
      ev.preventDefault()
      activeBattle.actionBite()
    } else if (ev.key === 'e' || ev.key === 'E') {
      ev.preventDefault()
      activeBattle.actionEat()
    }
  })

  // 設定コントロール
  document.querySelectorAll<HTMLButtonElement>('#seg-erasure-style button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.style as ErasureStyle
      world.setErasureStyle(st)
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
      activeBattle?.setQuality(q)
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
  if (world.eatenDevilIds.size > 0) {
    const matcher = buildErasureMatcher(world.eatenDevilIds)
    const stats = computeWorldErasureStats(articles, matcher)
    breakingMessage = `【概念異変】紙面全体で ${stats.totalHits} 箇所の言葉が消失中（捕食済み ${world.eatenDevilIds.size} 体）`
  } else if (articles[0]) {
    breakingMessage = `${articles[0].title}（${articles[0].source}）`
  }
  renderAll()
  if (showToast) {
    pushToast(`最新ニュース ${articles.length} 件を読み込みました（取得元: ${newsSources.join(', ')}）`)
  }
}

// 1秒ごとの自律巡回＆時刻更新
window.setInterval(() => {
  world.update(1)
  renderHunterStrip()
}, 1000)

// =========================================================
// デバッグ入口（AGENTS.md 準拠：早送り・検証・撮影用）
// =========================================================
declare global {
  interface Window {
    __wordEater?: {
      world: GameWorld
      state: () => ReturnType<GameWorld['getStateSummary']> & {
        articleCount: number
        erasedTotalHits: number
        collapsePercent: number
        sources: string[]
        fetchedAt: string
      }
      eat: (devilId: string) => boolean
      restore: (devilId: string) => boolean
      startBattle: (devilId: string) => void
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
    const matcher = buildErasureMatcher(world.eatenDevilIds)
    const stats = computeWorldErasureStats(articles, matcher)
    return {
      ...world.getStateSummary(),
      articleCount: articles.length,
      erasedTotalHits: stats.totalHits,
      collapsePercent: stats.collapsePercent,
      sources: newsSources,
      fetchedAt: newsFetchedAt,
    }
  },
  eat: (devilId: string) => {
    freshHighlightDevilId = devilId
    const ok = world.eatDevil(devilId, 'manual')
    const d = getDevilById(devilId)
    if (ok && d) {
      const impact = previewDevilImpact(articles, d.id)
      breakingMessage = `【概念消失】「${d.concept}」が世界から消滅 — 記事 ${impact} 箇所が欠落`
      renderAll()
    }
    return ok
  },
  restore: (devilId: string) => world.restoreDevil(devilId),
  startBattle: (devilId: string) => startBattle(devilId),
  getBattle: () => activeBattle,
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
    activeBattle?.setQuality(q)
  },
  reset: () => {
    world.resetAll()
    renderAll()
  },
}

// 起動
bindEvents()
void refreshNews(false).then(() => {
  showOfflineReportIfNeeded()
})
