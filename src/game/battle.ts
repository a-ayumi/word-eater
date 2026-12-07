import type { DevilSpec } from '../data/devils'
import {
  BATTLE_EFFECT_LABELS,
  collectActiveRippleState,
  getRippleRule,
  type BattleRippleEffect,
} from '../data/rippleGraph'
import type { QualityMode } from './world'

export type BattleResult = 'ongoing' | 'eaten' | 'defeated' | 'retreated'

export type SliceEntityKind =
  | 'word_low'
  | 'word_mid'
  | 'word_high'
  | 'word_weakness'
  | 'hostage'
  | 'cat'
  | 'core'

export interface SliceEntity {
  id: number
  kind: SliceEntityKind
  label: string
  subLabel: string
  fear: number
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  age: number
  phase: number
  bobAmp: number
  bobFreq: number
  enemyDmg: number
  selfDmg: number
  playerHeal: number
  enemyHealOnMiss: number
  enemyHealOnSlice: number
}

export interface BattleSnapshot {
  devilId: string
  devilName: string
  playerHp: number
  playerMaxHp: number
  enemyHp: number
  enemyMaxHp: number
  combo: number
  canEat: boolean
  activeCounters: string[]
  result: BattleResult
  enemyIntentText: string
  hostagesSliced: number
  catsSliced: number
  wordsSliced: number
  staggerTimer: number
  hideNumbers: boolean
  unstableClock: boolean
  monochromeArena: boolean
  steelWeakened: boolean
}

interface SlicedHalf {
  label: string
  kind: SliceEntityKind
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  rot: number
  vrot: number
  side: -1 | 1
  life: number
  maxLife: number
}

interface BladePoint {
  x: number
  y: number
  life: number
  maxLife: number
}

interface FloatingPopup {
  x: number
  y: number
  vy: number
  text: string
  color: string
  life: number
  maxLife: number
  big?: boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
}

export const BATTLE_CANVAS_W = 420
export const BATTLE_CANVAS_H = 360

// バランス調整用定数
const PLAYER_MAX_HP = 100
const PLAYER_REGEN_PER_SEC = 6.2
const HOSTAGE_HEAL_PLAYER = 14
const HOSTAGE_DMG_ENEMY = 10
const CAT_PENALTY_SELF_DMG = 36
const CAT_PENALTY_ENEMY_HEAL = 20
const CAT_STAGGER_SEC = 0.65
const RED_MISS_BASE_HEAL = 14
const MAX_ACTIVE_ENTITIES = 9

const HOSTAGE_LABELS = ['通行人', '現場記者', '作業員', '野次馬', '通勤客', '目撃者']
const CAT_LABELS = ['三毛猫', '黒猫', '野良猫', '茶トラ猫']
const HIGH_FEAR_GENERIC_WORDS = ['大災害', '破滅', '絶望', '崩壊', '恐怖', '惨劇']
const MID_FEAR_GENERIC_WORDS = ['警戒', '混乱', '異常', '故障', '損失', '遅延']
const LOW_FEAR_GENERIC_WORDS = ['噂', '違和感', 'ノイズ', '気配', '記録', '断片']

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const minX = rx
  const maxX = rx + rw
  const minY = ry
  const maxY = ry + rh

  // 端点が矩形内
  if (
    (x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY) ||
    (x2 >= minX && x2 <= maxX && y2 >= minY && y2 <= maxY)
  ) {
    return true
  }

  // Liang-Barsky 線分-AABB 交差判定
  const dx = x2 - x1
  const dy = y2 - y1
  let t0 = 0
  let t1 = 1
  const checks: Array<[number, number]> = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ]
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return false
        if (r > t0) t0 = r
      } else {
        if (r < t0) return false
        if (r < t1) t1 = r
      }
    }
  }
  return t0 <= t1
}

export class BattleEngine {
  readonly devil: DevilSpec
  readonly fearScore: number
  readonly fearRankLabel: string
  readonly activeBattleEffects: ReadonlySet<BattleRippleEffect>
  private readonly eatenIds: ReadonlySet<string>
  private quality: QualityMode

  playerHp = PLAYER_MAX_HP
  playerMaxHp = PLAYER_MAX_HP
  enemyHp: number
  enemyMaxHp: number
  enemyEffectiveArmor: number
  enemyPowerScale = 1.0
  activeCounterNotes: string[] = []
  private readonly counterSynergyCount: number

  combo = 0
  comboResetTimer = 0
  hostagesSliced = 0
  catsSliced = 0
  wordsSliced = 0
  redWordsMissed = 0

  staggerTimer = 0
  playerHurtFlash = 0
  playerHealFlash = 0
  enemyHurtAnim = 0
  enemyHealFlash = 0
  coreReady = false
  eatSequenceTimer = 0
  result: BattleResult = 'ongoing'

  private entities: SliceEntity[] = []
  private halves: SlicedHalf[] = []
  private bladeTrail: BladePoint[] = []
  private popups: FloatingPopup[] = []
  private particles: Particle[] = []
  private nextEntityId = 1

  private spawnTimer = 0.25
  private specialTimer = 2.6
  private lastSpecialKind: 'hostage' | 'cat' = 'cat'
  private sawAngle = 0
  private pointerPos: { x: number; y: number; active: boolean } = {
    x: BATTLE_CANVAS_W * 0.5,
    y: BATTLE_CANVAS_H * 0.85,
    active: false,
  }

  private lowWordPool: string[] = []
  private midWordPool: string[] = []
  private highWordPool: string[] = []
  private weaknessWordPool: string[] = []
  private poolCursor = 0

  private shakeTimer = 0
  private shakeStrength = 0
  private hitstopTimer = 0
  private time = 0
  private lastStatusMessage = ''
  private onFinish?: (result: BattleResult) => void

  constructor(
    devil: DevilSpec,
    eatenIds: ReadonlySet<string>,
    quality: QualityMode,
    onFinish?: (result: BattleResult) => void,
    fearScore = devil.baseFear,
    fearRankLabel = '中',
    metaErosionEnabled = true,
  ) {
    this.devil = devil
    this.eatenIds = eatenIds
    this.quality = quality
    this.onFinish = onFinish
    this.fearScore = fearScore
    this.fearRankLabel = fearRankLabel

    const ripple = collectActiveRippleState(eatenIds)
    this.activeBattleEffects = metaErosionEnabled
      ? ripple.battleEffects
      : new Set<BattleRippleEffect>()

    this.enemyMaxHp = devil.maxHp
    this.enemyHp = devil.maxHp
    this.enemyEffectiveArmor = devil.armor

    // 事前捕食による弱体化シナジーを適用
    let counterCount = 0
    if (devil.armorBrokenByDevilId && eatenIds.has(devil.armorBrokenByDevilId)) {
      this.enemyEffectiveArmor = 0
      this.activeCounterNotes.push('装甲概念消滅（防御0%）')
      counterCount += 1
    }
    if (devil.powerCutByDevilId && eatenIds.has(devil.powerCutByDevilId)) {
      this.enemyPowerScale = 0.65
      this.activeCounterNotes.push('出力概念消滅（反動ダメージ軽減）')
      counterCount += 1
    }
    for (const sk of devil.skills) {
      if (sk.blockedByDevilId && eatenIds.has(sk.blockedByDevilId)) {
        this.activeCounterNotes.push(`「${sk.name}」不発→金文字ボーナス化`)
        counterCount += 1
      }
    }
    for (const c of devil.counters) {
      if (eatenIds.has(c.devilId)) {
        counterCount += 1
      }
    }
    this.counterSynergyCount = counterCount

    // 概念消失の戦場副作用を反映
    for (const eff of this.activeBattleEffects) {
      this.activeCounterNotes.push(BATTLE_EFFECT_LABELS[eff])
    }

    this.buildWordPools()

    // 開幕からすぐ斬れるように 3 つ流しておく
    this.spawnWordEntity('word_low', BATTLE_CANVAS_W * 0.72, 108)
    this.spawnWordEntity(this.fearScore >= 55 ? 'word_mid' : 'word_low', BATTLE_CANVAS_W * 0.34, 198)
    if (this.counterSynergyCount > 0) {
      this.spawnWordEntity('word_weakness', BATTLE_CANVAS_W * 0.56, 266)
      this.addPopup(
        BATTLE_CANVAS_W * 0.5,
        52,
        `弱点シナジー発動 ×${this.counterSynergyCount}`,
        '#fde047',
        2.0,
        true,
      )
    }
    this.lastStatusMessage = '画面をスワイプして流れる言葉をギアソーで斬れ！'
  }

  private buildWordPools(): void {
    const rule = getRippleRule(this.devil.id)
    const devilWords = this.devil.words.filter((w) => w.length >= 1 && w.length <= 7)
    const cascadeWords = (rule?.cascadeWords ?? []).filter((w) => w.length >= 2 && w.length <= 7)
    const skillWords = this.devil.skills.map((s) => s.name.slice(0, 7))

    // 低恐怖プール（日常語・周辺語）
    this.lowWordPool = [...new Set([...cascadeWords.slice(0, 5), ...devilWords.slice(1, 5), ...LOW_FEAR_GENERIC_WORDS])]
    // 中恐怖プール（悪魔の中核語）
    this.midWordPool = [...new Set([...devilWords.slice(0, 5), ...cascadeWords.slice(0, 3), ...MID_FEAR_GENERIC_WORDS])]
    // 高恐怖プール（スキル名・代表概念・根源語）
    this.highWordPool = [
      ...new Set([this.devil.concept, ...skillWords, ...devilWords.slice(0, 3), ...HIGH_FEAR_GENERIC_WORDS]),
    ]

    // 事前捕食済みの弱点語プール
    const eatenCounterLabels: string[] = []
    for (const c of this.devil.counters) {
      if (this.eatenIds.has(c.devilId)) {
        eatenCounterLabels.push(`██${c.devilId.slice(0, 3).toUpperCase()}██`)
      }
    }
    for (const sk of this.devil.skills) {
      if (sk.blockedByDevilId && this.eatenIds.has(sk.blockedByDevilId)) {
        eatenCounterLabels.push(`【不発】${sk.name.slice(0, 5)}`)
      }
    }
    if (this.counterSynergyCount > 0 && eatenCounterLabels.length === 0) {
      eatenCounterLabels.push('【概念欠損】')
    }
    this.weaknessWordPool = eatenCounterLabels
  }

  setQuality(q: QualityMode): void {
    this.quality = q
  }

  canEat(): boolean {
    return this.result === 'ongoing' && this.coreReady && this.eatSequenceTimer <= 0
  }

  getEntities(): ReadonlyArray<SliceEntity> {
    return this.entities
  }

  getSnapshot(): BattleSnapshot {
    let intent = this.lastStatusMessage || 'スワイプで言葉を斬れ！赤文字の見逃しは敵が回復するぞ'
    if (this.eatSequenceTimer > 0) {
      intent = `概念【${this.devil.concept}】を噛み砕き中…！`
    } else if (this.coreReady) {
      intent = `中心の核【${this.devil.concept}】を斬って捕食（EAT）せよ！`
    } else if (this.staggerTimer > 0) {
      intent = '🐱 猫を斬ってしまい刃が停止中！猫だけは絶対に斬るな！'
    }

    return {
      devilId: this.devil.id,
      devilName: this.devil.name,
      playerHp: Math.max(0, Math.ceil(this.playerHp)),
      playerMaxHp: this.playerMaxHp,
      enemyHp: Math.max(0, Math.ceil(this.enemyHp)),
      enemyMaxHp: this.enemyMaxHp,
      combo: this.combo,
      canEat: this.canEat(),
      activeCounters: this.activeCounterNotes,
      result: this.result,
      enemyIntentText: intent,
      hostagesSliced: this.hostagesSliced,
      catsSliced: this.catsSliced,
      wordsSliced: this.wordsSliced,
      staggerTimer: this.staggerTimer,
      hideNumbers: this.activeBattleEffects.has('hide-hp-nums'),
      unstableClock: this.activeBattleEffects.has('unstable-clock'),
      monochromeArena: this.activeBattleEffects.has('monochrome-arena'),
      steelWeakened: this.activeBattleEffects.has('weaken-steel-blade'),
    }
  }

  /** ポインター状態更新（刃の追従描画用） */
  setPointerState(x: number, y: number, active: boolean): void {
    this.pointerPos.x = x
    this.pointerPos.y = y
    this.pointerPos.active = active
  }

  /** スワイプ線分で流れる単語・人質・猫・核を斬る */
  sliceSegment(x1: number, y1: number, x2: number, y2: number): number {
    if (this.result !== 'ongoing' || this.eatSequenceTimer > 0) return 0

    // 軌跡を追加
    this.pushBladePoint(x1, y1)
    this.pushBladePoint(x2, y2)
    this.pointerPos.x = x2
    this.pointerPos.y = y2
    this.pointerPos.active = true

    if (this.staggerTimer > 0) {
      return 0
    }

    let hitCount = 0
    for (let i = this.entities.length - 1; i >= 0; i -= 1) {
      const ent = this.entities[i]
      if (!ent) continue
      // 当たり判定はスマホ操作向けに少しだけ寛容（+6px）
      // ただし猫は誤爆しにくいよう少し厳密（-4px）にする！
      const pad = ent.kind === 'cat' ? -4 : ent.kind === 'core' ? 10 : 6
      const rx = ent.x - ent.w * 0.5 - pad
      const ry = ent.y - ent.h * 0.5 - pad
      const rw = Math.max(8, ent.w + pad * 2)
      const rh = Math.max(8, ent.h + pad * 2)

      if (segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh)) {
        const wasCoreReady = this.coreReady
        this.entities.splice(i, 1)
        this.resolveEntitySlice(ent)
        hitCount += 1
        if (
          this.result !== 'ongoing' ||
          this.eatSequenceTimer > 0 ||
          this.staggerTimer > 0 ||
          (!wasCoreReady && this.coreReady)
        ) {
          break
        }
      }
    }

    return hitCount
  }

  /** タップ（短いスラッシュ）で対象を斬る */
  sliceAtPoint(x: number, y: number): number {
    return this.sliceSegment(x - 24, y - 16, x + 24, y + 16)
  }

  /** デバッグ・自動テスト用：指定種別を強制スポーン */
  forceSpawn(kind: SliceEntityKind, x = BATTLE_CANVAS_W * 0.5, y = 175): SliceEntity {
    return this.spawnWordEntity(kind, x, y)
  }

  /** デバッグ・自動テスト用：画面上の指定種別の最初のエンティティを斬る */
  sliceFirstOfKind(kind: SliceEntityKind): boolean {
    const target = this.entities.find((e) => e.kind === kind)
    if (!target) return false
    return this.sliceSegment(target.x - 36, target.y - 18, target.x + 36, target.y + 18) > 0
  }

  /** 必殺「捕食（EAT）」ショートカット（核出現中なら即斬って捕食） */
  actionEat(): boolean {
    if (!this.canEat()) return false
    const coreIdx = this.entities.findIndex((e) => e.kind === 'core')
    if (coreIdx >= 0) {
      const core = this.entities[coreIdx]
      this.entities.splice(coreIdx, 1)
      this.resolveEntitySlice(core)
      return true
    }
    this.beginEatSequence()
    return true
  }

  retreat(): void {
    if (this.result !== 'ongoing') return
    this.result = 'retreated'
    this.onFinish?.('retreated')
  }

  private pushBladePoint(x: number, y: number): void {
    const last = this.bladeTrail[this.bladeTrail.length - 1]
    if (last) {
      const dist = Math.hypot(x - last.x, y - last.y)
      if (dist < 4) return
    }
    this.bladeTrail.push({ x, y, life: 0.22, maxLife: 0.22 })
    if (this.bladeTrail.length > 26) {
      this.bladeTrail.shift()
    }
    if (this.quality === 'high' && Math.random() < 0.35) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 90 - 20,
        size: 2.2,
        color: '#fef08a',
        life: 0.18,
        maxLife: 0.18,
      })
    }
  }

  private resolveEntitySlice(ent: SliceEntity): void {
    const hideNums = this.activeBattleEffects.has('hide-hp-nums')

    // 1. 核（フィニッシュ捕食）
    if (ent.kind === 'core') {
      this.spawnHalves(ent)
      this.beginEatSequence()
      return
    }

    // 2. 猫（絶対に斬ってはいけない！）
    if (ent.kind === 'cat') {
      this.catsSliced += 1
      this.combo = 0
      this.staggerTimer = CAT_STAGGER_SEC
      this.playerHurtFlash = 0.45
      this.enemyHealFlash = 0.4

      const selfDmg = ent.selfDmg
      const enemyHeal = ent.enemyHealOnSlice
      this.playerHp = Math.max(0, this.playerHp - selfDmg)
      this.enemyHp = Math.min(this.enemyMaxHp, this.enemyHp + enemyHeal)

      this.triggerShake(10, 0.32)
      this.spawnBurst(ent.x, ent.y, '#fb7185', 22)
      const txt = hideNums
        ? '🐱 猫を斬ってしまった!!'
        : `🐱 猫を斬った!! 自-${selfDmg} / 敵+${enemyHeal}`
      this.addPopup(ent.x, ent.y - 10, txt, '#ff2a55', 1.55, true)
      this.lastStatusMessage = '🐱 猫を斬ってしまい大反動！猫だけは避けて斬れ！'

      if (this.playerHp <= 0) {
        this.result = 'defeated'
        this.onFinish?.('defeated')
      }
      return
    }

    // 3. 人質（斬ってもOK！ノーリスクで自分回復＋敵に小ダメージ）
    if (ent.kind === 'hostage') {
      this.hostagesSliced += 1
      this.combo = Math.min(99, this.combo + 1)
      this.comboResetTimer = 3.0
      this.playerHealFlash = 0.32
      this.enemyHurtAnim = 0.18

      const heal = ent.playerHeal
      const eDmg = Math.max(4, Math.round(ent.enemyDmg * (1 - this.enemyEffectiveArmor * 0.4)))
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + heal)
      this.enemyHp = Math.max(0, this.enemyHp - eDmg)

      this.spawnHalves(ent)
      this.spawnBurst(ent.x, ent.y, '#4ade80', 14)
      const txt = hideNums
        ? `人質切断！ HP回復＆敵ダメ`
        : `人質「${ent.label}」切断！ HP+${heal} / 敵-${eDmg}`
      this.addPopup(ent.x, ent.y - 8, txt, '#4ade80', 1.25, true)
      this.lastStatusMessage = `人質「${ent.label}」を巻き込みHP回復＆敵に小ダメージ！`

      this.checkEnemyCoreTrigger()
      return
    }

    // 4. 言葉タイル（低・中・高恐怖・弱点金文字）
    this.wordsSliced += 1
    this.combo = Math.min(99, this.combo + 1)
    this.comboResetTimer = 2.8

    const comboMult = 1 + Math.min(0.45, (this.combo - 1) * 0.04)
    const steelMult =
      ent.kind !== 'word_weakness' && this.activeBattleEffects.has('weaken-steel-blade')
        ? 0.8
        : 1.0
    const armorFactor = ent.kind === 'word_weakness' ? 1.0 : 1 - this.enemyEffectiveArmor * 0.7
    const enemyDmg = Math.max(3, Math.round(ent.enemyDmg * comboMult * steelMult * armorFactor))
    const selfDmg =
      ent.kind === 'word_weakness'
        ? 0
        : Math.max(1, Math.round(ent.selfDmg * this.enemyPowerScale))

    this.enemyHp = Math.max(0, this.enemyHp - enemyDmg)
    this.enemyHurtAnim = 0.22
    if (selfDmg > 0) {
      this.playerHp = Math.max(0, this.playerHp - selfDmg)
      this.playerHurtFlash = ent.kind === 'word_high' ? 0.34 : 0.14
    }

    this.spawnHalves(ent)
    const burstColor =
      ent.kind === 'word_weakness'
        ? '#fde047'
        : ent.kind === 'word_high'
          ? '#ff3b5c'
          : ent.kind === 'word_mid'
            ? '#fb923c'
            : '#38bdf8'
    this.spawnBurst(ent.x, ent.y, burstColor, ent.kind === 'word_high' ? 20 : 11)

    if (ent.kind === 'word_high') {
      this.triggerShake(7.5, 0.22)
      if (this.quality === 'high') this.hitstopTimer = 0.032
    } else if (ent.kind === 'word_weakness') {
      this.triggerShake(5, 0.16)
    }

    const dmgLabel = hideNums
      ? ent.kind === 'word_weakness'
        ? '弱点破砕！'
        : `両者被弾！`
      : selfDmg === 0
        ? `弱点破砕！ 敵-${enemyDmg}`
        : `敵-${enemyDmg} ／ 自-${selfDmg}`

    this.addPopup(
      ent.x,
      ent.y - 6,
      dmgLabel,
      burstColor,
      ent.kind === 'word_high' ? 1.2 : 0.95,
      ent.kind === 'word_high' || ent.kind === 'word_weakness',
    )

    if (ent.kind === 'word_high') {
      this.lastStatusMessage = `高恐怖「${ent.label}」を両断！特大ダメージ＆強烈な反動！`
    } else if (ent.kind === 'word_weakness') {
      this.lastStatusMessage = `事前捕食した弱点概念を粉砕！ノーリスク大ダメージ！`
    } else {
      this.lastStatusMessage = `「${ent.label}」を切断（${this.combo} HIT）— HP自動回復中`
    }

    if (this.playerHp <= 0) {
      this.result = 'defeated'
      this.onFinish?.('defeated')
      return
    }

    this.checkEnemyCoreTrigger()
  }

  private checkEnemyCoreTrigger(): void {
    if (this.enemyHp > 0 || this.coreReady) return
    this.coreReady = true
    this.entities = []
    this.spawnWordEntity('core', BATTLE_CANVAS_W * 0.5, BATTLE_CANVAS_H * 0.5)
    this.triggerShake(6, 0.24)
    this.addPopup(
      BATTLE_CANVAS_W * 0.5,
      92,
      `核が露出！斬って捕食（EAT）せよ！`,
      '#ff3b5c',
      1.8,
      true,
    )
    this.lastStatusMessage = `中心の核【${this.devil.concept}】をスワイプして捕食せよ！`
  }

  private beginEatSequence(): void {
    if (this.eatSequenceTimer > 0) return
    this.eatSequenceTimer = 0.85
    this.triggerShake(10, 0.42)
    this.addPopup(
      BATTLE_CANVAS_W * 0.5,
      BATTLE_CANVAS_H * 0.5 - 38,
      `概念捕食：【${this.devil.concept}】`,
      '#ff3b5c',
      1.2,
      true,
    )
    this.spawnBurst(BATTLE_CANVAS_W * 0.5, BATTLE_CANVAS_H * 0.5, '#ff3b5c', 28)
  }

  private spawnHalves(ent: SliceEntity): void {
    for (const side of [-1, 1] as const) {
      this.halves.push({
        label: ent.label,
        kind: ent.kind,
        x: ent.x + side * 6,
        y: ent.y,
        vx: side * (65 + Math.random() * 55),
        vy: -55 - Math.random() * 50,
        w: ent.w,
        h: ent.h,
        rot: 0,
        vrot: side * (2.6 + Math.random() * 2.2),
        side,
        life: 0.48,
        maxLife: 0.48,
      })
    }
    if (this.halves.length > 24) {
      this.halves.splice(0, this.halves.length - 24)
    }
  }

  private pickFrom(pool: string[], fallback: string): string {
    if (pool.length === 0) return fallback
    const item = pool[this.poolCursor % pool.length]
    this.poolCursor += 1
    return item
  }

  private pickRandomWordKind(): SliceEntityKind {
    // 弱点シナジーがある場合、一定確率で黄金の弱点語が混ざる
    if (this.counterSynergyCount > 0 && Math.random() < Math.min(0.32, 0.14 + this.counterSynergyCount * 0.06)) {
      return 'word_weakness'
    }

    const f = this.fearScore
    const r = Math.random()
    if (f >= 78) {
      // ボス・高恐怖悪魔：赤い高恐怖ワードが多め
      if (r < 0.36) return 'word_high'
      if (r < 0.78) return 'word_mid'
      return 'word_low'
    }
    if (f >= 45) {
      // 中堅悪魔
      if (r < 0.24) return 'word_high'
      if (r < 0.68) return 'word_mid'
      return 'word_low'
    }
    // 雑魚・日常小悪魔：低〜中恐怖が中心でサクサク斬れる
    if (r < 0.12) return 'word_high'
    if (r < 0.45) return 'word_mid'
    return 'word_low'
  }

  private spawnWordEntity(kind: SliceEntityKind, overrideX?: number, overrideY?: number): SliceEntity {
    const fromLeft = Math.random() < 0.5
    const baseSpeed = 52 + (this.fearScore / 100) * 44
    const dir = fromLeft ? 1 : -1

    let label = this.devil.concept
    let subLabel = ''
    let fear = this.fearScore
    let enemyDmg = 14
    let selfDmg = 4
    let playerHeal = 0
    let enemyHealOnMiss = 0
    let enemyHealOnSlice = 0
    let speedMult = 1.0
    let h = 42

    if (kind === 'word_low') {
      label = this.pickFrom(this.lowWordPool, this.devil.concept)
      fear = Math.max(8, Math.min(34, Math.round(12 + Math.random() * 18)))
      subLabel = `FEAR ${fear}`
      enemyDmg = 12 + Math.round(fear * 0.18)
      selfDmg = 3 + Math.round(fear * 0.08)
      speedMult = 0.92
      h = 40
    } else if (kind === 'word_mid') {
      label = this.pickFrom(this.midWordPool, this.devil.concept)
      fear = Math.max(38, Math.min(68, Math.round(42 + (this.fearScore / 100) * 24)))
      subLabel = `FEAR ${fear}`
      enemyDmg = 22 + Math.round(fear * 0.26)
      selfDmg = 10 + Math.round(fear * 0.1)
      speedMult = 1.04
      h = 44
    } else if (kind === 'word_high') {
      label = this.pickFrom(this.highWordPool, this.devil.concept)
      fear = Math.max(72, Math.min(99, Math.round(70 + (this.fearScore / 100) * 28)))
      subLabel = `恐怖${fear} ⚠逃すと敵回復`
      enemyDmg = 38 + Math.round(fear * 0.38)
      selfDmg = 21 + Math.round(fear * 0.14)
      enemyHealOnMiss = RED_MISS_BASE_HEAL + Math.round((this.fearScore / 100) * 10)
      speedMult = 0.86
      h = 52
    } else if (kind === 'word_weakness') {
      label = this.pickFrom(this.weaknessWordPool, '【概念欠損】')
      fear = 0
      subLabel = '弱点ボーナス・反動0'
      enemyDmg = 34 + Math.round(this.enemyMaxHp * 0.08)
      selfDmg = 0
      speedMult = 0.95
      h = 46
    } else if (kind === 'hostage') {
      label = HOSTAGE_LABELS[Math.floor(Math.random() * HOSTAGE_LABELS.length)]
      fear = 0
      subLabel = '人質・回復＆敵小ダメ'
      enemyDmg = HOSTAGE_DMG_ENEMY
      selfDmg = 0
      playerHeal = HOSTAGE_HEAL_PLAYER
      speedMult = 0.88
      h = 46
    } else if (kind === 'cat') {
      label = CAT_LABELS[Math.floor(Math.random() * CAT_LABELS.length)]
      fear = 0
      subLabel = '🐱 猫・絶対斬るな！'
      enemyDmg = 0
      selfDmg = CAT_PENALTY_SELF_DMG
      enemyHealOnSlice = CAT_PENALTY_ENEMY_HEAL
      speedMult = 0.78
      h = 48
    } else if (kind === 'core') {
      label = `【${this.devil.concept}】`
      fear = this.fearScore
      subLabel = '核を斬って捕食（EAT）'
      enemyDmg = 0
      selfDmg = 0
      speedMult = 0
      h = 68
    }

    const estW =
      kind === 'core'
        ? Math.max(164, Math.min(250, label.length * 26 + 48))
        : Math.max(
            98,
            Math.min(
              196,
              Math.max(label.length * 20, subLabel.length * 10.2) + (kind === 'hostage' ? 38 : 26),
            ),
          )

    // 他のエンティティと Y 座標が重なりにくいレーンを選ぶ
    const lanes = [78, 134, 190, 246, 300]
    let chosenY = lanes[Math.floor(Math.random() * lanes.length)] + (Math.random() - 0.5) * 14
    if (overrideY !== undefined) {
      chosenY = overrideY
    } else {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const cand = lanes[Math.floor(Math.random() * lanes.length)] + (Math.random() - 0.5) * 14
        const crowded = this.entities.some(
          (e) => Math.abs(e.y - cand) < 34 && Math.abs(e.x - (fromLeft ? 0 : BATTLE_CANVAS_W)) < 140,
        )
        if (!crowded) {
          chosenY = cand
          break
        }
      }
    }

    const x =
      overrideX !== undefined
        ? overrideX
        : fromLeft
          ? -estW * 0.5 - 6
          : BATTLE_CANVAS_W + estW * 0.5 + 6

    const ent: SliceEntity = {
      id: this.nextEntityId++,
      kind,
      label,
      subLabel,
      fear,
      x,
      y: chosenY,
      vx: kind === 'core' ? 0 : dir * baseSpeed * speedMult,
      vy: 0,
      w: estW,
      h,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      bobAmp: kind === 'core' ? 5 : kind === 'cat' ? 4 : 7,
      bobFreq: kind === 'cat' ? 4.2 : 2.5,
      enemyDmg,
      selfDmg,
      playerHeal,
      enemyHealOnMiss,
      enemyHealOnSlice,
    }
    this.entities.push(ent)
    return ent
  }

  private triggerShake(strength: number, duration: number): void {
    if (this.quality === 'low') return
    this.shakeStrength = Math.max(this.shakeStrength, strength)
    this.shakeTimer = Math.max(this.shakeTimer, duration)
  }

  private addPopup(x: number, y: number, text: string, color: string, life: number, big = false): void {
    const safeX = Math.max(76, Math.min(BATTLE_CANVAS_W - 76, x))
    const safeY = Math.max(34, Math.min(BATTLE_CANVAS_H - 24, y))
    this.popups.push({ x: safeX, y: safeY, vy: -28, text, color, life, maxLife: life, big })
    if (this.popups.length > 18) this.popups.shift()
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    const actual = this.quality === 'low' ? Math.max(3, Math.floor(count / 3)) : count
    for (let i = 0; i < actual; i += 1) {
      const ang = (Math.PI * 2 * i) / actual + (Math.random() - 0.5) * 0.45
      const spd = 55 + Math.random() * 130
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        size: 2.2 + Math.random() * 3.5,
        color,
        life: 0.32 + Math.random() * 0.25,
        maxLife: 0.57,
      })
    }
    if (this.particles.length > 90) {
      this.particles.splice(0, this.particles.length - 90)
    }
  }

  update(dt: number): void {
    if (this.result !== 'ongoing') return
    const clamped = Math.min(0.05, Math.max(0, dt))
    this.time += clamped
    this.sawAngle += clamped * (this.staggerTimer > 0 ? 1.5 : 18)

    // 軌跡・パーティクル・破片・ポップアップ更新
    for (let i = this.bladeTrail.length - 1; i >= 0; i -= 1) {
      this.bladeTrail[i].life -= clamped
      if (this.bladeTrail[i].life <= 0) this.bladeTrail.splice(i, 1)
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]
      p.y += p.vy * clamped
      p.life -= clamped
      if (p.life <= 0) this.popups.splice(i, 1)
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]
      pt.x += pt.vx * clamped
      pt.y += pt.vy * clamped
      pt.vy += 210 * clamped
      pt.life -= clamped
      if (pt.life <= 0) this.particles.splice(i, 1)
    }
    for (let i = this.halves.length - 1; i >= 0; i -= 1) {
      const hf = this.halves[i]
      hf.x += hf.vx * clamped
      hf.y += hf.vy * clamped
      hf.vy += 280 * clamped
      hf.rot += hf.vrot * clamped
      hf.life -= clamped
      if (hf.life <= 0) this.halves.splice(i, 1)
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - clamped)
      if (this.shakeTimer === 0) this.shakeStrength = 0
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clamped)
      return
    }

    // 捕食フィニッシュ演出
    if (this.eatSequenceTimer > 0) {
      this.eatSequenceTimer -= clamped
      if (this.eatSequenceTimer <= 0) {
        this.result = 'eaten'
        this.onFinish?.('eaten')
      }
      return
    }

    // フラッシュ・タイマー減衰
    this.staggerTimer = Math.max(0, this.staggerTimer - clamped)
    this.playerHurtFlash = Math.max(0, this.playerHurtFlash - clamped)
    this.playerHealFlash = Math.max(0, this.playerHealFlash - clamped)
    this.enemyHurtAnim = Math.max(0, this.enemyHurtAnim - clamped)
    this.enemyHealFlash = Math.max(0, this.enemyHealFlash - clamped)

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= clamped
      if (this.comboResetTimer <= 0) this.combo = 0
    }

    // プレイヤーHP自動回復（様子を見ながら斬るペースメーカー）
    if (!this.coreReady && this.playerHp > 0 && this.playerHp < this.playerMaxHp) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + PLAYER_REGEN_PER_SEC * clamped)
    }

    // 流れる単語の移動＆画面外判定
    const clockWave = this.activeBattleEffects.has('unstable-clock')
      ? 1 + Math.sin(this.time * 7) * 0.28
      : 1

    for (let i = this.entities.length - 1; i >= 0; i -= 1) {
      const ent = this.entities[i]
      ent.age += clamped
      if (ent.kind === 'core') {
        ent.y = BATTLE_CANVAS_H * 0.5 + Math.sin(this.time * 4.5) * ent.bobAmp
        continue
      }

      ent.x += ent.vx * clockWave * clamped
      ent.y += Math.sin(ent.age * ent.bobFreq + ent.phase) * ent.bobAmp * 1.4 * clamped
      ent.y = Math.max(54, Math.min(BATTLE_CANVAS_H - 42, ent.y))

      const outRight = ent.vx > 0 && ent.x - ent.w * 0.5 > BATTLE_CANVAS_W + 18
      const outLeft = ent.vx < 0 && ent.x + ent.w * 0.5 < -18
      if (outRight || outLeft) {
        this.entities.splice(i, 1)
        this.handleEntityEscaped(ent)
      }
    }

    // 核フェーズ中は新規スポーン停止
    if (this.coreReady) return

    // 単語スポーン管理
    this.spawnTimer -= clamped
    if (this.spawnTimer <= 0 && this.entities.length < MAX_ACTIVE_ENTITIES) {
      const kind = this.pickRandomWordKind()
      this.spawnWordEntity(kind)
      const baseInterval = Math.max(0.58, 1.08 - (this.fearScore / 100) * 0.36)
      this.spawnTimer = baseInterval * (0.82 + Math.random() * 0.36)
    }

    // 人質＆猫の定期スポーン（交互気味に混ぜてリズムを作る）
    this.specialTimer -= clamped
    if (this.specialTimer <= 0 && this.entities.length < MAX_ACTIVE_ENTITIES) {
      const needHeal = this.playerHp < 68
      const nextKind: 'hostage' | 'cat' =
        needHeal && Math.random() < 0.65
          ? 'hostage'
          : this.lastSpecialKind === 'hostage'
            ? 'cat'
            : 'hostage'
      this.lastSpecialKind = nextKind
      this.spawnWordEntity(nextKind)
      this.specialTimer = 2.7 + Math.random() * 1.6
    }
  }

  private handleEntityEscaped(ent: SliceEntity): void {
    const hideNums = this.activeBattleEffects.has('hide-hp-nums')
    // 赤い高恐怖ワードを見逃すと悪魔が回復！
    if (ent.kind === 'word_high' && ent.enemyHealOnMiss > 0 && !this.coreReady) {
      this.redWordsMissed += 1
      this.enemyHp = Math.min(this.enemyMaxHp, this.enemyHp + ent.enemyHealOnMiss)
      this.enemyHealFlash = 0.42
      const edgeX = ent.vx > 0 ? BATTLE_CANVAS_W - 86 : 86
      const txt = hideNums
        ? `見逃し！悪魔が恐怖を吸収`
        : `見逃し！敵HP +${ent.enemyHealOnMiss}`
      this.addPopup(edgeX, ent.y, txt, '#c084fc', 1.25, true)
      this.lastStatusMessage = `高恐怖「${ent.label}」を見逃し、悪魔が回復してしまった！`
    } else if (ent.kind === 'cat') {
      const edgeX = ent.vx > 0 ? BATTLE_CANVAS_W - 64 : 64
      this.addPopup(edgeX, ent.y, '🐱 無事通過', '#fde68a', 0.8, false)
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const w = BATTLE_CANVAS_W
    const h = BATTLE_CANVAS_H

    ctx.save()
    if (this.activeBattleEffects.has('monochrome-arena')) {
      ctx.filter = 'grayscale(100%) contrast(1.12)'
    }
    if (this.shakeTimer > 0 && this.shakeStrength > 0) {
      const sx = (Math.random() - 0.5) * this.shakeStrength * 2
      const sy = (Math.random() - 0.5) * this.shakeStrength * 2
      ctx.translate(sx, sy)
    }

    // 1. 背景：新聞紙面の深層にある概念切断空間
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h)
    bgGrad.addColorStop(0, '#120f1a')
    bgGrad.addColorStop(0.55, '#1b1424')
    bgGrad.addColorStop(1, '#0c0912')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, w, h)

    // うっすらと新聞カラム罫線＋流れ線
    ctx.strokeStyle = 'rgba(255,255,255,0.045)'
    ctx.lineWidth = 1
    for (let x = 28; x < w; x += 52) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 78; y <= 300; y += 56) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }

    // 2. 背景中央に佇む敵悪魔の巨大概念シルエット（存在感＆被弾・回復リアクション）
    this.drawDevilBackdrop(ctx, w * 0.5, h * 0.5)

    // 3. 画面縁のフラッシュ（被弾：赤 / 回復：緑 / 敵回復：紫）
    if (this.playerHurtFlash > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.42, this.playerHurtFlash)})`
      ctx.fillRect(0, 0, w, h)
    } else if (this.playerHealFlash > 0) {
      ctx.fillStyle = `rgba(74, 222, 128, ${Math.min(0.22, this.playerHealFlash * 0.7)})`
      ctx.fillRect(0, 0, w, h)
    }
    if (this.enemyHealFlash > 0) {
      ctx.strokeStyle = `rgba(192, 132, 252, ${Math.min(0.85, this.enemyHealFlash * 2)})`
      ctx.lineWidth = 8
      ctx.strokeRect(4, 4, w - 8, h - 8)
    }

    // 4. 斬られた単語の真っ二つ破片
    for (const hf of this.halves) {
      this.drawSlicedHalf(ctx, hf)
    }

    // 5. 流れてくる単語・人質・猫・核エンティティ
    for (const ent of this.entities) {
      this.drawSliceEntity(ctx, ent)
    }

    // 6. ギアソー（回転歯刃）のスワイプ軌跡
    this.drawBladeTrail(ctx)

    // 7. 画面下端またはポインター先の回転ギアソー刃先
    this.drawGearSawHead(ctx)

    // 8. パーティクル
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife)
      ctx.fillStyle = pt.color
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size)
    }
    ctx.globalAlpha = 1

    // 9. 猫斬りペナルティの刃ジャム表示
    if (this.staggerTimer > 0) {
      ctx.save()
      ctx.fillStyle = 'rgba(127, 29, 29, 0.55)'
      ctx.fillRect(0, h * 0.5 - 24, w, 48)
      ctx.fillStyle = '#fecdd3'
      ctx.font = '900 16px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('🐱 猫を斬った衝撃でギアソー停止中…', w * 0.5, h * 0.5 + 6)
      ctx.restore()
    }

    // 10. 捕食フィニッシュ巨大顎カットイン
    if (this.eatSequenceTimer > 0) {
      this.drawEatCutIn(ctx, w, h)
    }

    // 11. ポップアップテキスト
    for (const pop of this.popups) {
      ctx.save()
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4)
      ctx.font = pop.big ? '900 14.5px sans-serif' : 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.strokeStyle = 'rgba(0,0,0,0.9)'
      ctx.lineWidth = 3.5
      ctx.strokeText(pop.text, pop.x, pop.y)
      ctx.fillStyle = pop.color
      ctx.fillText(pop.text, pop.x, pop.y)
      ctx.restore()
    }

    ctx.restore()
    ctx.filter = 'none'
  }

  private drawDevilBackdrop(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    ctx.save()
    const shakeX = this.enemyHurtAnim > 0 ? (Math.random() - 0.5) * 14 : 0
    const pulse = 1 + Math.sin(this.time * 3.2) * 0.035
    ctx.translate(cx + shakeX, cy)
    ctx.scale(pulse, pulse)

    // 禍々しい概念オーラ
    const auraRadius = 92 + (this.fearScore / 100) * 34
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, auraRadius)
    if (this.enemyHurtAnim > 0) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.36)')
      grad.addColorStop(1, 'rgba(255, 59, 92, 0)')
    } else if (this.enemyHealFlash > 0) {
      grad.addColorStop(0, 'rgba(192, 132, 252, 0.42)')
      grad.addColorStop(1, 'rgba(192, 132, 252, 0)')
    } else {
      grad.addColorStop(0, `${this.devil.colorPrimary}38`)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
    }
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2)
    ctx.fill()

    // 装甲リング（装甲概念が残っていれば鉄の六角枠）
    if (this.enemyEffectiveArmor >= 0.25 && !this.coreReady) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(0, 0, 82, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 悪魔の巨大な代表漢字・概念文字を背景エンブレムとして薄く刻印
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '900 72px "Yu Mincho", "Hiragino Mincho ProN", serif'
    ctx.fillStyle =
      this.enemyHurtAnim > 0
        ? 'rgba(255, 255, 255, 0.32)'
        : this.coreReady
          ? 'rgba(255, 59, 92, 0.24)'
          : 'rgba(255, 255, 255, 0.08)'
    ctx.fillText(this.devil.concept.slice(0, 3), 0, -4)

    // 敵の目のような光点
    if (!this.coreReady) {
      ctx.fillStyle = this.enemyHurtAnim > 0 ? '#ffffff' : `${this.devil.colorPrimary}88`
      ctx.beginPath()
      ctx.ellipse(-28, -58, 11, 4, 0.2, 0, Math.PI * 2)
      ctx.ellipse(28, -58, 11, 4, -0.2, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.restore()
  }

  private drawSliceEntity(ctx: CanvasRenderingContext2D, ent: SliceEntity): void {
    const hideNums = this.activeBattleEffects.has('hide-hp-nums')
    const x = ent.x - ent.w * 0.5
    const y = ent.y - ent.h * 0.5

    ctx.save()

    // 種別ごとのパレット＆見た目
    let bg = '#1e293b'
    let border = '#64748b'
    let textCol = '#f8fafc'
    let subCol = '#94a3b8'

    if (ent.kind === 'word_low') {
      bg = '#172536'
      border = '#38bdf8'
      textCol = '#f0f9ff'
      subCol = '#7dd3fc'
    } else if (ent.kind === 'word_mid') {
      bg = '#2d1c14'
      border = '#f97316'
      textCol = '#fff7ed'
      subCol = '#fdba74'
    } else if (ent.kind === 'word_high') {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 12 + ent.phase)
      bg = pulse > 0.5 ? '#450a14' : '#330810'
      border = '#ff2a55'
      textCol = '#ffffff'
      subCol = '#fda4af'
      ctx.shadowColor = 'rgba(255, 42, 85, 0.55)'
      ctx.shadowBlur = 12
    } else if (ent.kind === 'word_weakness') {
      bg = '#2e2408'
      border = '#facc15'
      textCol = '#fef08a'
      subCol = '#fde047'
      ctx.shadowColor = 'rgba(250, 204, 21, 0.45)'
      ctx.shadowBlur = 10
    } else if (ent.kind === 'hostage') {
      bg = '#0d2b22'
      border = '#34d399'
      textCol = '#ecfdf5'
      subCol = '#6ee7b7'
    } else if (ent.kind === 'cat') {
      bg = '#3b260c'
      border = '#fbbf24'
      textCol = '#fef3c7'
      subCol = '#fcd34d'
      ctx.shadowColor = 'rgba(251, 191, 36, 0.45)'
      ctx.shadowBlur = 10
    } else if (ent.kind === 'core') {
      const pulse = 1 + Math.sin(this.time * 10) * 0.04
      ctx.translate(ent.x, ent.y)
      ctx.scale(pulse, pulse)
      ctx.translate(-ent.x, -ent.y)
      bg = '#580a1c'
      border = '#ff3b5c'
      textCol = '#ffffff'
      subCol = '#fecdd3'
      ctx.shadowColor = 'rgba(255, 59, 92, 0.8)'
      ctx.shadowBlur = 20
    }

    // タイル本体（角丸ボックス）
    this.roundRect(ctx, x, y, ent.w, ent.h, ent.kind === 'core' ? 12 : 8)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.lineWidth = ent.kind === 'word_high' || ent.kind === 'core' || ent.kind === 'cat' ? 2.5 : 1.6
    ctx.strokeStyle = border
    ctx.stroke()
    ctx.shadowBlur = 0

    // 猫タイル専用の耳シルエット（パッと見で「猫！」と分かる）
    if (ent.kind === 'cat') {
      ctx.fillStyle = '#fbbf24'
      // 左耳
      ctx.beginPath()
      ctx.moveTo(x + 10, y)
      ctx.lineTo(x + 16, y - 9)
      ctx.lineTo(x + 23, y)
      ctx.fill()
      // 右耳
      ctx.beginPath()
      ctx.moveTo(x + ent.w - 23, y)
      ctx.lineTo(x + ent.w - 16, y - 9)
      ctx.lineTo(x + ent.w - 10, y)
      ctx.fill()
    }

    // 人質タイル専用のミニ人型マーク
    if (ent.kind === 'hostage') {
      ctx.fillStyle = '#34d399'
      ctx.beginPath()
      ctx.arc(x + 14, y + 14, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(x + 10, y + 19, 8, 9)
    }

    // メインテキスト
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = textCol
    ctx.font =
      ent.kind === 'core'
        ? '900 24px sans-serif'
        : ent.kind === 'word_high'
          ? '900 18px sans-serif'
          : '800 15.5px sans-serif'
    const mainOffsetX = ent.kind === 'hostage' ? 6 : 0
    ctx.fillText(ent.label, ent.x + mainOffsetX, ent.y - (ent.kind === 'core' ? 8 : 6))

    // サブテキスト（FEAR値 / 人質 / 猫警告）
    ctx.font = 'bold 9.5px sans-serif'
    ctx.fillStyle = subCol
    const subText =
      hideNums && (ent.kind === 'word_low' || ent.kind === 'word_mid' || ent.kind === 'word_high')
        ? ent.kind === 'word_high'
          ? 'FEAR ??? ⚠見逃すと敵回復'
          : 'FEAR ???'
        : ent.subLabel
    ctx.fillText(subText, ent.x + mainOffsetX, ent.y + (ent.kind === 'core' ? 18 : 13))

    ctx.restore()
  }

  private drawSlicedHalf(ctx: CanvasRenderingContext2D, hf: SlicedHalf): void {
    ctx.save()
    ctx.globalAlpha = Math.max(0, hf.life / hf.maxLife)
    ctx.translate(hf.x, hf.y)
    ctx.rotate(hf.rot)

    const hw = hf.w * 0.48
    const hh = hf.h * 0.9
    ctx.fillStyle =
      hf.kind === 'hostage'
        ? '#14532d'
        : hf.kind === 'word_high' || hf.kind === 'core'
          ? '#7f1d1d'
          : hf.kind === 'word_weakness'
            ? '#713f12'
            : '#1e293b'
    ctx.strokeStyle =
      hf.kind === 'word_high' || hf.kind === 'core'
        ? '#ff3b5c'
        : hf.kind === 'hostage'
          ? '#4ade80'
          : '#facc15'
    ctx.lineWidth = 1.5
    ctx.fillRect(-hw * 0.5, -hh * 0.5, hw, hh)
    ctx.strokeRect(-hw * 0.5, -hh * 0.5, hw, hh)

    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const mid = Math.max(1, Math.ceil(hf.label.length / 2))
    const part = hf.side < 0 ? hf.label.slice(0, mid) : hf.label.slice(mid) || hf.label.slice(-1)
    ctx.fillText(part, 0, 0)

    ctx.restore()
  }

  private drawBladeTrail(ctx: CanvasRenderingContext2D): void {
    if (this.bladeTrail.length < 2) return
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    for (let i = 1; i < this.bladeTrail.length; i += 1) {
      const p0 = this.bladeTrail[i - 1]
      const p1 = this.bladeTrail[i]
      const alpha = Math.max(0, p1.life / p1.maxLife)

      // 外側の炎紅オーラ
      ctx.strokeStyle = `rgba(255, 59, 92, ${alpha * 0.75})`
      ctx.lineWidth = 10 * alpha + 2
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()

      // 内側の白熱ギアソー芯線
      ctx.strokeStyle = `rgba(254, 240, 138, ${alpha})`
      ctx.lineWidth = 3.5 * alpha + 1
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }
    ctx.restore()
  }

  /** オリジナル「ギアソー（回転歯刃）」の刃先エンブレム */
  private drawGearSawHead(ctx: CanvasRenderingContext2D): void {
    const cx = this.pointerPos.active ? this.pointerPos.x : BATTLE_CANVAS_W * 0.5
    const cy = this.pointerPos.active ? this.pointerPos.y : BATTLE_CANVAS_H - 20
    const r = this.pointerPos.active ? 16 : 13

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(this.sawAngle)

    // 回転する歯車の刃
    const teeth = 10
    ctx.fillStyle = this.staggerTimer > 0 ? '#64748b' : '#e2e8f0'
    ctx.strokeStyle = this.staggerTimer > 0 ? '#334155' : '#ff3b5c'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    for (let i = 0; i < teeth * 2; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.68
      const ang = (Math.PI * i) / teeth
      const px = Math.cos(ang) * rad
      const py = Math.sin(ang) * rad
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // 中心コア
    ctx.fillStyle = this.staggerTimer > 0 ? '#94a3b8' : '#ff3b5c'
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2)
    ctx.fill()

    ctx.restore()
  }

  private drawEatCutIn(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const p = 1 - this.eatSequenceTimer / 0.85
    const jawClose = Math.min(1, p * 2.1)
    const topY = -20 + jawClose * (h * 0.52)
    const botY = h + 20 - jawClose * (h * 0.52)

    ctx.fillStyle = '#09070d'
    ctx.fillRect(0, 0, w, Math.max(0, topY - 18))
    ctx.fillRect(0, botY + 18, w, Math.max(0, h - botY))

    ctx.fillStyle = '#f8fafc'
    const teeth = 8
    const tw = w / teeth
    for (let i = 0; i < teeth; i += 1) {
      const x = i * tw
      ctx.beginPath()
      ctx.moveTo(x, topY - 22)
      ctx.lineTo(x + tw * 0.5, topY + 20)
      ctx.lineTo(x + tw, topY - 22)
      ctx.fill()

      ctx.beginPath()
      ctx.moveTo(x, botY + 22)
      ctx.lineTo(x + tw * 0.5, botY - 20)
      ctx.lineTo(x + tw, botY + 22)
      ctx.fill()
    }

    if (p > 0.42) {
      ctx.fillStyle = '#ff3b5c'
      ctx.font = '900 22px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`「${this.devil.concept}」捕食完了`, w / 2, h / 2 + 8)
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
  }
}
