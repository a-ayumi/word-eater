import { DEVILS, DEVIL_MAP, getDevilById } from '../data/devils'
import type { ErasureStyle } from './erasure'

export type AutoHuntPace = 'calm' | 'normal' | 'glutton'
export type QualityMode = 'high' | 'low'

export interface EatenRecord {
  devilId: string
  eatenAt: number
  mode: 'manual' | 'auto'
}

export interface OfflineHuntReport {
  minutesAway: number
  autoEatenIds: string[]
}

export interface WorldEvent {
  type: 'eaten' | 'restored' | 'auto-hunt' | 'reset'
  devilId?: string
  mode?: 'manual' | 'auto'
}

const SAVE_KEY = 'word-eater-save-v1'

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

interface PersistedSave {
  version: number
  eatenDevilIds: string[]
  eatenLog: EatenRecord[]
  discoveredDevilIds: string[]
  autoHuntEnabled: boolean
  autoHuntPace: AutoHuntPace
  autoHuntTimerSec: number
  erasureStyle: ErasureStyle
  quality: QualityMode
  lastSavedAt: number
}

export class GameWorld {
  eatenDevilIds = new Set<string>()
  eatenLog: EatenRecord[] = []
  discoveredDevilIds = new Set<string>(['bomb', 'gunpowder', 'fuse', 'steel'])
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

  discoverDevil(devilId: string): void {
    if (!DEVIL_MAP.has(devilId)) return
    if (!this.discoveredDevilIds.has(devilId)) {
      this.discoveredDevilIds.add(devilId)
      this.save()
    }
  }

  /**
   * 悪魔を捕食して概念を世界から消滅させる。
   */
  eatDevil(devilId: string, mode: 'manual' | 'auto' = 'manual', nowMs = Date.now()): boolean {
    if (!DEVIL_MAP.has(devilId)) return false
    if (this.eatenDevilIds.has(devilId)) return false

    this.eatenDevilIds.add(devilId)
    this.discoveredDevilIds.add(devilId)
    this.eatenLog.unshift({ devilId, eatenAt: nowMs, mode })
    if (this.eatenLog.length > 60) {
      this.eatenLog.length = 60
    }
    this.save(nowMs)
    this.emit({ type: mode === 'auto' ? 'auto-hunt' : 'eaten', devilId, mode })
    return true
  }

  /**
   * 捕食した概念を吐き戻してニュースへ復元する（再戦・読みやすさ調整用）。
   */
  restoreDevil(devilId: string): boolean {
    if (!this.eatenDevilIds.has(devilId)) return false
    this.eatenDevilIds.delete(devilId)
    this.save()
    this.emit({ type: 'restored', devilId })
    return true
  }

  resetAll(): void {
    this.eatenDevilIds.clear()
    this.eatenLog = []
    this.discoveredDevilIds = new Set(['bomb', 'gunpowder', 'fuse', 'steel'])
    this.autoHuntTimerSec = this.getAutoHuntInterval()
    this.offlineReport = null
    this.save()
    this.emit({ type: 'reset' })
  }

  /**
   * まだ捕食されていない「日常の小悪魔」一覧（自律捕食の候補）。
   */
  getRemainingDailyDevils(): string[] {
    return DEVILS.filter((d) => d.tier === 'daily' && !this.eatenDevilIds.has(d.id)).map((d) => d.id)
  }

  /**
   * 描画なしで早送り可能な純粋シミュレーション更新。
   * プレイしていない待機時間にも顎刃が自律的に日常の小悪魔を捕食する。
   */
  update(dt: number, nowMs = Date.now()): void {
    if (!Number.isFinite(dt) || dt <= 0) return
    const clampedDt = Math.min(dt, 60)
    this.elapsedSec += clampedDt

    if (!this.autoHuntEnabled || this.inBattle) return

    const candidates = this.getRemainingDailyDevils()
    if (candidates.length === 0) return

    this.autoHuntTimerSec -= clampedDt
    if (this.autoHuntTimerSec <= 0) {
      // 決定論的かつ偏らない選択（経過時間と残り候補数に基づく）
      const idx = Math.floor(this.elapsedSec * 13 + this.eatenDevilIds.size * 7) % candidates.length
      const chosenId = candidates[Math.abs(idx)]
      this.autoHuntTimerSec = this.getAutoHuntInterval()
      this.eatDevil(chosenId, 'auto', nowMs)
    }
  }

  /**
   * ボスに対する事前捕食済み弱点の数を返す。
   */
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
      totalDevils: DEVILS.length,
      eatenDevilIds: [...this.eatenDevilIds],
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
        version: 1,
        eatenDevilIds: [...this.eatenDevilIds],
        eatenLog: this.eatenLog,
        discoveredDevilIds: [...this.discoveredDevilIds],
        autoHuntEnabled: this.autoHuntEnabled,
        autoHuntPace: this.autoHuntPace,
        autoHuntTimerSec: Math.max(1, Math.min(3600, this.autoHuntTimerSec)),
        erasureStyle: this.erasureStyle,
        quality: this.quality,
        lastSavedAt: this.lastSavedAt,
      }
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload))
    } catch {
      // プライベートブラウジング等で localStorage が使えない場合は無視
    }
  }

  /**
   * 読み込んだセーブデータは信用せず型・範囲・存在チェックを徹底する。
   * また前回の保存から一定時間経過していれば、不在中の自律捕食を処理する。
   */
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

      if (Array.isArray(parsed.discoveredDevilIds)) {
        for (const id of parsed.discoveredDevilIds) {
          if (typeof id === 'string' && DEVIL_MAP.has(id)) {
            this.discoveredDevilIds.add(id)
          }
        }
      }

      this.eatenLog = []
      if (Array.isArray(parsed.eatenLog)) {
        for (const rec of parsed.eatenLog.slice(0, 60)) {
          if (
            rec &&
            typeof rec.devilId === 'string' &&
            DEVIL_MAP.has(rec.devilId) &&
            typeof rec.eatenAt === 'number' &&
            Number.isFinite(rec.eatenAt) &&
            (rec.mode === 'manual' || rec.mode === 'auto')
          ) {
            this.eatenLog.push(rec)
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

      // 不在中の自律捕食（前回保存から 90 秒以上空いていれば 1〜3 体の小悪魔を自動捕食）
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
            this.eatenDevilIds.add(pick)
            this.discoveredDevilIds.add(pick)
            this.eatenLog.unshift({
              devilId: pick,
              eatenAt: Math.round(parsed.lastSavedAt + (i + 1) * interval * 1000),
              mode: 'auto',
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
      // 壊れたセーブは無視して初期状態から開始
    }
  }
}
