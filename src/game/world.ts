import { DEVILS, DEVIL_MAP, getDevilById } from '../data/devils'
import type { NewsArticle } from '../data/fallbackNews'
import type { ErasureStyle } from './erasure'
import { matchKnownDevilByWord, normalizeConceptWord } from './fear'

export type AutoHuntPace = 'calm' | 'normal' | 'glutton'
export type QualityMode = 'high' | 'low'

export interface EatenRecord {
  /** 既知悪魔のID、または自由入力語の場合は "custom:<word>" */
  key: string
  label: string
  concept: string
  eatenAt: number
  mode: 'manual' | 'auto'
  outcome?: 'culprit_killed' | 'wrong_target' | 'false_alarm' | 'pre_hunt'
}

export interface EatConceptOutcome {
  newlyEaten: boolean
  eatenKey: string
  conceptLabel: string
  devilName: string
  /** 記事に紐づけて狩った場合の推理結果 */
  verdict: 'culprit_killed' | 'wrong_target' | 'false_alarm' | 'standalone'
  /** 間違えた場合にまだ生きている元凶があるか */
  culpritStillAlive: boolean
}

export interface OfflineHuntReport {
  minutesAway: number
  autoEatenIds: string[]
}

export interface WorldEvent {
  type: 'eaten' | 'restored' | 'auto-hunt' | 'reset'
  key?: string
  concept?: string
  mode?: 'manual' | 'auto'
}

const SAVE_KEY = 'word-eater-save-v2'

export const AUTO_HUNT_INTERVAL_SEC: Record<AutoHuntPace, number> = {
  calm: 180,
  normal: 75,
  glutton: 28,
}

export const AUTO_HUNT_PACE_LABELS: Record<AutoHuntPace, string> = {
  calm: '静か（3分おき）',
  normal: '標準（75秒おき）',
  glutton: '暴食（28秒おき）',
}

const MAX_OFFLINE_AUTO_EATS = 3
const OFFLINE_MIN_TRIGGER_SEC = 90
const MAX_CUSTOM_WORDS = 40

interface PersistedSave {
  version: number
  eatenDevilIds: string[]
  customEatenWords: string[]
  solvedArticleIds: string[]
  eatenLog: EatenRecord[]
  autoHuntEnabled: boolean
  autoHuntPace: AutoHuntPace
  autoHuntTimerSec: number
  erasureStyle: ErasureStyle
  quality: QualityMode
  lastSavedAt: number
}

export class GameWorld {
  eatenDevilIds = new Set<string>()
  /** プレイヤーが誤推理や自由入力で捕食した任意ワード */
  customEatenWords = new Set<string>()
  /** 元凶の悪魔を正しく撃破して解決した記事ID */
  solvedArticleIds = new Set<string>()
  eatenLog: EatenRecord[] = []
  autoHuntEnabled = true
  autoHuntPace: AutoHuntPace = 'normal'
  autoHuntTimerSec = AUTO_HUNT_INTERVAL_SEC.normal
  erasureStyle: ErasureStyle = 'redact'
  quality: QualityMode = 'high'
  offlineReport: OfflineHuntReport | null = null
  inBattle = false
  elapsedSec = 0

  private lastSavedAt = Date.now()
  private listeners = new Set<(ev: WorldEvent) => void>()

  constructor() {
    this.load()
  }

  subscribe(fn: (ev: WorldEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(ev: WorldEvent): void {
    for (const fn of this.listeners) fn(ev)
  }

  getAutoHuntInterval(): number {
    return AUTO_HUNT_INTERVAL_SEC[this.autoHuntPace]
  }

  setAutoHuntEnabled(enabled: boolean): void {
    this.autoHuntEnabled = enabled
    this.save()
  }

  setAutoHuntPace(pace: AutoHuntPace): void {
    this.autoHuntPace = pace
    const interval = this.getAutoHuntInterval()
    if (this.autoHuntTimerSec > interval) {
      this.autoHuntTimerSec = interval
    }
    this.save()
  }

  setErasureStyle(style: ErasureStyle): void {
    this.erasureStyle = style
    this.save()
  }

  setQuality(q: QualityMode): void {
    this.quality = q
    this.save()
  }

  isConceptEaten(rawWord: string): boolean {
    const clean = normalizeConceptWord(rawWord)
    if (!clean) return false
    const known = matchKnownDevilByWord(clean)
    if (known) return this.eatenDevilIds.has(known.id)
    return this.customEatenWords.has(clean)
  }

  /**
   * 既知悪魔IDを指定して直接捕食する（自律捕食・デバッグ用）。
   */
  eatDevil(devilId: string, mode: 'manual' | 'auto' = 'manual', nowMs = Date.now()): boolean {
    const devil = getDevilById(devilId)
    if (!devil) return false
    if (this.eatenDevilIds.has(devilId)) return false

    this.eatenDevilIds.add(devilId)
    this.solvedArticleIds.add(`devil-news-${devilId}`)
    this.eatenLog.unshift({
      key: devilId,
      label: devil.name,
      concept: devil.concept,
      eatenAt: nowMs,
      mode,
      outcome: 'culprit_killed',
    })
    if (this.eatenLog.length > 60) this.eatenLog.length = 60
    this.save(nowMs)
    this.emit({
      type: mode === 'auto' ? 'auto-hunt' : 'eaten',
      key: devilId,
      concept: devil.concept,
      mode,
    })
    return true
  }

  /**
   * プレイヤーが推理して指定した単語（既知悪魔でも自由入力語でもOK）を捕食し、
   * 対象記事の元凶だったかどうか（的中／誤推理／空振り）を判定する。
   */
  eatConceptWord(
    rawWord: string,
    sourceArticle?: NewsArticle,
    nowMs = Date.now(),
  ): EatConceptOutcome {
    const clean = normalizeConceptWord(rawWord)
    const known = matchKnownDevilByWord(clean)

    let newlyEaten = false
    let eatenKey = ''
    let conceptLabel = clean
    let devilName = `${clean}の悪魔`

    if (known) {
      eatenKey = known.id
      conceptLabel = known.concept
      devilName = known.name
      if (!this.eatenDevilIds.has(known.id)) {
        this.eatenDevilIds.add(known.id)
        this.solvedArticleIds.add(`devil-news-${known.id}`)
        newlyEaten = true
      }
    } else if (clean) {
      eatenKey = `custom:${clean}`
      conceptLabel = clean
      devilName = `${clean}の悪魔`
      if (!this.customEatenWords.has(clean) && this.customEatenWords.size < MAX_CUSTOM_WORDS) {
        this.customEatenWords.add(clean)
        newlyEaten = true
      }
    }

    // 記事に対する推理結果の判定
    let verdict: EatConceptOutcome['verdict'] = 'standalone'
    let culpritStillAlive = false

    if (sourceArticle) {
      if (sourceArticle.kind === 'devil_incident' && sourceArticle.devilId) {
        if (known && known.id === sourceArticle.devilId) {
          verdict = 'culprit_killed'
          this.solvedArticleIds.add(sourceArticle.id)
        } else {
          // 間違えた悪魔（単語）を食べた！その単語は消えるが、元凶はまだ死んでいない！
          verdict = 'wrong_target'
          culpritStillAlive = !this.eatenDevilIds.has(sourceArticle.devilId)
        }
      } else {
        // もともと悪魔の仕業ではない普通のニュース／オカルト記事だった！
        verdict = 'false_alarm'
      }
    }

    if (newlyEaten) {
      this.eatenLog.unshift({
        key: eatenKey,
        label: devilName,
        concept: conceptLabel,
        eatenAt: nowMs,
        mode: 'manual',
        outcome: verdict === 'standalone' ? 'pre_hunt' : verdict,
      })
      if (this.eatenLog.length > 60) this.eatenLog.length = 60
      this.save(nowMs)
      this.emit({ type: 'eaten', key: eatenKey, concept: conceptLabel, mode: 'manual' })
    } else {
      this.save(nowMs)
    }

    return {
      newlyEaten,
      eatenKey,
      conceptLabel,
      devilName,
      verdict,
      culpritStillAlive,
    }
  }

  /**
   * 捕食した既知悪魔またはカスタム語を吐き戻して復元する。
   */
  restoreKey(key: string): boolean {
    if (key.startsWith('custom:')) {
      const word = key.slice('custom:'.length)
      if (!this.customEatenWords.has(word)) return false
      this.customEatenWords.delete(word)
      this.save()
      this.emit({ type: 'restored', key, concept: word })
      return true
    }
    if (!this.eatenDevilIds.has(key)) return false
    this.eatenDevilIds.delete(key)
    this.solvedArticleIds.delete(`devil-news-${key}`)
    this.save()
    this.emit({ type: 'restored', key, concept: getDevilById(key)?.concept ?? key })
    return true
  }

  resetAll(): void {
    this.eatenDevilIds.clear()
    this.customEatenWords.clear()
    this.solvedArticleIds.clear()
    this.eatenLog = []
    this.autoHuntTimerSec = this.getAutoHuntInterval()
    this.offlineReport = null
    this.save()
    this.emit({ type: 'reset' })
  }

  getRemainingDailyDevils(): string[] {
    return DEVILS.filter((d) => d.tier === 'daily' && !this.eatenDevilIds.has(d.id)).map((d) => d.id)
  }

  update(dt: number, nowMs = Date.now()): void {
    if (!Number.isFinite(dt) || dt <= 0) return
    const clampedDt = Math.min(dt, 60)
    this.elapsedSec += clampedDt

    if (!this.autoHuntEnabled || this.inBattle) return

    const candidates = this.getRemainingDailyDevils()
    if (candidates.length === 0) return

    this.autoHuntTimerSec -= clampedDt
    if (this.autoHuntTimerSec <= 0) {
      const idx = Math.floor(this.elapsedSec * 13 + this.eatenDevilIds.size * 7) % candidates.length
      const chosenId = candidates[Math.abs(idx)]
      this.autoHuntTimerSec = this.getAutoHuntInterval()
      this.eatDevil(chosenId, 'auto', nowMs)
    }
  }

  getBossCounterStatus(bossId: string): {
    total: number
    eaten: number
    eatenCounterIds: string[]
    remainingCounterIds: string[]
  } {
    const boss = getDevilById(bossId)
    if (!boss || boss.counters.length === 0) {
      return { total: 0, eaten: 0, eatenCounterIds: [], remainingCounterIds: [] }
    }
    const eatenCounterIds: string[] = []
    const remainingCounterIds: string[] = []
    for (const c of boss.counters) {
      if (this.eatenDevilIds.has(c.devilId)) {
        eatenCounterIds.push(c.devilId)
      } else {
        remainingCounterIds.push(c.devilId)
      }
    }
    return {
      total: boss.counters.length,
      eaten: eatenCounterIds.length,
      eatenCounterIds,
      remainingCounterIds,
    }
  }

  getStateSummary() {
    return {
      eatenCount: this.eatenDevilIds.size,
      customEatenCount: this.customEatenWords.size,
      totalEatenConcepts: this.eatenDevilIds.size + this.customEatenWords.size,
      totalDevils: DEVILS.length,
      eatenDevilIds: [...this.eatenDevilIds],
      customEatenWords: [...this.customEatenWords],
      solvedIncidentCount: this.solvedArticleIds.size,
      bossesEaten: DEVILS.filter((d) => d.tier === 'boss' && this.eatenDevilIds.has(d.id)).length,
      autoHuntEnabled: this.autoHuntEnabled,
      autoHuntPace: this.autoHuntPace,
      autoHuntTimerSec: Math.round(this.autoHuntTimerSec * 10) / 10,
      erasureStyle: this.erasureStyle,
      quality: this.quality,
      elapsedSec: Math.round(this.elapsedSec * 10) / 10,
    }
  }

  save(nowMs = Date.now()): void {
    this.lastSavedAt = nowMs
    try {
      const payload: PersistedSave = {
        version: 2,
        eatenDevilIds: [...this.eatenDevilIds],
        customEatenWords: [...this.customEatenWords],
        solvedArticleIds: [...this.solvedArticleIds],
        eatenLog: this.eatenLog,
        autoHuntEnabled: this.autoHuntEnabled,
        autoHuntPace: this.autoHuntPace,
        autoHuntTimerSec: Math.max(1, Math.min(3600, this.autoHuntTimerSec)),
        erasureStyle: this.erasureStyle,
        quality: this.quality,
        lastSavedAt: this.lastSavedAt,
      }
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload))
    } catch {
      // ignore
    }
  }

  load(nowMs = Date.now()): void {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<PersistedSave>
      if (!parsed || typeof parsed !== 'object') return

      this.eatenDevilIds.clear()
      if (Array.isArray(parsed.eatenDevilIds)) {
        for (const id of parsed.eatenDevilIds) {
          if (typeof id === 'string' && DEVIL_MAP.has(id)) {
            this.eatenDevilIds.add(id)
          }
        }
      }

      this.customEatenWords.clear()
      if (Array.isArray(parsed.customEatenWords)) {
        for (const w of parsed.customEatenWords.slice(0, MAX_CUSTOM_WORDS)) {
          if (typeof w === 'string') {
            const clean = normalizeConceptWord(w)
            if (clean) this.customEatenWords.add(clean)
          }
        }
      }

      this.solvedArticleIds.clear()
      if (Array.isArray(parsed.solvedArticleIds)) {
        for (const sid of parsed.solvedArticleIds.slice(0, 64)) {
          if (typeof sid === 'string' && sid.length > 0 && sid.length <= 64) {
            this.solvedArticleIds.add(sid)
          }
        }
      }

      this.eatenLog = []
      if (Array.isArray(parsed.eatenLog)) {
        for (const rec of parsed.eatenLog.slice(0, 60)) {
          if (
            rec &&
            typeof rec.key === 'string' &&
            typeof rec.label === 'string' &&
            typeof rec.concept === 'string' &&
            typeof rec.eatenAt === 'number' &&
            Number.isFinite(rec.eatenAt) &&
            (rec.mode === 'manual' || rec.mode === 'auto')
          ) {
            this.eatenLog.push({
              key: rec.key.slice(0, 48),
              label: rec.label.slice(0, 40),
              concept: rec.concept.slice(0, 24),
              eatenAt: rec.eatenAt,
              mode: rec.mode,
              outcome: rec.outcome,
            })
          }
        }
      }

      if (typeof parsed.autoHuntEnabled === 'boolean') {
        this.autoHuntEnabled = parsed.autoHuntEnabled
      }
      if (parsed.autoHuntPace === 'calm' || parsed.autoHuntPace === 'normal' || parsed.autoHuntPace === 'glutton') {
        this.autoHuntPace = parsed.autoHuntPace
      }
      if (parsed.erasureStyle === 'redact' || parsed.erasureStyle === 'blank' || parsed.erasureStyle === 'glitch') {
        this.erasureStyle = parsed.erasureStyle
      }
      if (parsed.quality === 'high' || parsed.quality === 'low') {
        this.quality = parsed.quality
      }

      const interval = this.getAutoHuntInterval()
      if (typeof parsed.autoHuntTimerSec === 'number' && Number.isFinite(parsed.autoHuntTimerSec)) {
        this.autoHuntTimerSec = Math.max(5, Math.min(interval, parsed.autoHuntTimerSec))
      } else {
        this.autoHuntTimerSec = interval
      }

      // 不在中の自律捕食
      if (
        this.autoHuntEnabled &&
        typeof parsed.lastSavedAt === 'number' &&
        Number.isFinite(parsed.lastSavedAt) &&
        parsed.lastSavedAt > 0 &&
        nowMs > parsed.lastSavedAt
      ) {
        const awaySec = Math.min(86_400, (nowMs - parsed.lastSavedAt) / 1000)
        if (awaySec >= OFFLINE_MIN_TRIGGER_SEC) {
          const possibleEats = Math.min(MAX_OFFLINE_AUTO_EATS, Math.floor(awaySec / interval))
          const autoEatenIds: string[] = []
          for (let i = 0; i < possibleEats; i += 1) {
            const remaining = this.getRemainingDailyDevils()
            if (remaining.length === 0) break
            const pick = remaining[i % remaining.length]
            const d = getDevilById(pick)
            this.eatenDevilIds.add(pick)
            this.solvedArticleIds.add(`devil-news-${pick}`)
            this.eatenLog.unshift({
              key: pick,
              label: d?.name ?? pick,
              concept: d?.concept ?? pick,
              eatenAt: Math.round(parsed.lastSavedAt + (i + 1) * interval * 1000),
              mode: 'auto',
              outcome: 'culprit_killed',
            })
            autoEatenIds.push(pick)
          }
          if (autoEatenIds.length > 0) {
            this.offlineReport = {
              minutesAway: Math.max(1, Math.round(awaySec / 60)),
              autoEatenIds,
            }
            this.save(nowMs)
          }
        }
      }
    } catch {
      // 壊れたセーブは無視
    }
  }
}
