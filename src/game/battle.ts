import type { DevilSkill, DevilSpec } from '../data/devils'
import {
  BATTLE_EFFECT_LABELS,
  collectActiveRippleState,
  type BattleRippleEffect,
} from '../data/rippleGraph'
import type { QualityMode } from './world'

export type BattleResult = 'ongoing' | 'eaten' | 'defeated' | 'retreated'

export interface BattleSnapshot {
  devilId: string
  devilName: string
  playerHp: number
  playerMaxHp: number
  enemyHp: number
  enemyMaxHp: number
  combo: number
  biteCooldown: number
  dodgeCooldown: number
  canEat: boolean
  activeCounters: string[]
  result: BattleResult
  enemyIntentText: string
  enemyStunned: boolean
  hideNumbers: boolean
  unstableClock: boolean
  monochromeArena: boolean
  steelWeakened: boolean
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

const CANVAS_W = 420
const CANVAS_H = 260

const PLAYER_MAX_HP = 100
const SLASH_COOLDOWN = 0.24
const DODGE_COOLDOWN = 0.85
const DODGE_INVULN_SEC = 0.44
const BITE_COOLDOWN = 3.8
const EAT_HP_THRESHOLD = 0.28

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

  combo = 0
  comboResetTimer = 0
  slashCd = 0
  dodgeCd = 0
  biteCd = 0
  dodgeInvulnTimer = 0
  playerAttackAnim = 0
  playerAttackKind: 'slash' | 'bite' = 'slash'
  playerHurtAnim = 0

  enemyState: 'idle' | 'telegraph' | 'recover' | 'stunned' | 'downed' = 'idle'
  enemyTimer = 1.1
  currentSkill: DevilSkill | null = null
  enemyHurtAnim = 0
  enemyLungeAnim = 0
  skillIndex = 0

  eatSequenceTimer = 0
  result: BattleResult = 'ongoing'

  private shakeTimer = 0
  private shakeStrength = 0
  private hitstopTimer = 0
  private time = 0
  private popups: FloatingPopup[] = []
  private particles: Particle[] = []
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
    if (devil.armorBrokenByDevilId && eatenIds.has(devil.armorBrokenByDevilId)) {
      this.enemyEffectiveArmor = 0
      this.activeCounterNotes.push('装甲概念消滅（防御0%）')
    }
    if (devil.powerCutByDevilId && eatenIds.has(devil.powerCutByDevilId)) {
      this.enemyPowerScale = 0.62
      this.activeCounterNotes.push('出力概念消滅（攻撃力激減）')
    }
    for (const sk of devil.skills) {
      if (sk.blockedByDevilId && eatenIds.has(sk.blockedByDevilId)) {
        this.activeCounterNotes.push(`「${sk.name}」使用不可`)
      }
    }

    // 概念消失の戦場副作用を反映
    for (const eff of this.activeBattleEffects) {
      this.activeCounterNotes.push(BATTLE_EFFECT_LABELS[eff])
    }

    if (this.activeCounterNotes.length > 0) {
      this.addPopup(
        CANVAS_W * 0.5,
        52,
        `概念波及シナジー ×${this.activeCounterNotes.length}`,
        '#fde047',
        2.1,
        true,
      )
    }
  }

  setQuality(q: QualityMode): void {
    this.quality = q
  }

  canEat(): boolean {
    if (this.result !== 'ongoing' || this.eatSequenceTimer > 0) return false
    return this.enemyHp <= this.enemyMaxHp * EAT_HP_THRESHOLD || this.enemyState === 'downed'
  }

  getSnapshot(): BattleSnapshot {
    let intent = '様子をうかがっている…'
    if (this.eatSequenceTimer > 0) {
      intent = '捕食実行中 — 概念を咀嚼している！'
    } else if (this.enemyState === 'downed') {
      intent = '瀕死ダウン！今すぐ「捕食」で概念を喰らえ！'
    } else if (this.enemyState === 'stunned') {
      intent = this.activeBattleEffects.has('hide-hp-nums')
        ? '体勢崩壊中！（好機）'
        : '体勢崩壊中！（ダメージ 1.4 倍）'
    } else if (this.enemyState === 'telegraph' && this.currentSkill) {
      intent = `予兆：${this.currentSkill.name}！`
    }

    return {
      devilId: this.devil.id,
      devilName: this.devil.name,
      playerHp: Math.max(0, Math.ceil(this.playerHp)),
      playerMaxHp: this.playerMaxHp,
      enemyHp: Math.max(0, Math.ceil(this.enemyHp)),
      enemyMaxHp: this.enemyMaxHp,
      combo: this.combo,
      biteCooldown: Math.max(0, this.biteCd),
      dodgeCooldown: Math.max(0, this.dodgeCd),
      canEat: this.canEat(),
      activeCounters: this.activeCounterNotes,
      result: this.result,
      enemyIntentText: intent,
      enemyStunned: this.enemyState === 'stunned' || this.enemyState === 'downed',
      hideNumbers: this.activeBattleEffects.has('hide-hp-nums'),
      unstableClock: this.activeBattleEffects.has('unstable-clock'),
      monochromeArena: this.activeBattleEffects.has('monochrome-arena'),
      steelWeakened: this.activeBattleEffects.has('weaken-steel-blade'),
    }
  }

  /** 斬撃（基本攻撃） */
  actionSlash(): boolean {
    if (this.result !== 'ongoing' || this.eatSequenceTimer > 0 || this.slashCd > 0) return false
    this.slashCd = SLASH_COOLDOWN
    this.playerAttackAnim = 0.22
    this.playerAttackKind = 'slash'

    this.combo = Math.min(12, this.combo + 1)
    this.comboResetTimer = 2.4

    const comboMult = 1 + Math.min(0.45, (this.combo - 1) * 0.08)
    const stunMult = this.enemyState === 'stunned' || this.enemyState === 'downed' ? 1.4 : 1.0
    const steelMult = this.activeBattleEffects.has('weaken-steel-blade') ? 0.75 : 1.0
    const raw = (12 + (this.combo % 3 === 0 ? 6 : 0)) * comboMult * stunMult * steelMult
    const dmg = Math.max(2, Math.round(raw * (1 - this.enemyEffectiveArmor)))

    this.damageEnemy(dmg, this.enemyEffectiveArmor > 0.3 ? '#cbd5e1' : '#ff6b4a', this.combo % 3 === 0)
    if (this.enemyEffectiveArmor > 0.3 && this.combo === 1) {
      this.addPopup(CANVAS_W * 0.72, 80, '装甲が硬い…!', '#94a3b8', 1.1)
    }
    return true
  }

  /** 噛みつき強撃（装甲貫通・大ダメージ） */
  actionBite(): boolean {
    if (this.result !== 'ongoing' || this.eatSequenceTimer > 0 || this.biteCd > 0) return false
    this.biteCd = BITE_COOLDOWN
    this.playerAttackAnim = 0.34
    this.playerAttackKind = 'bite'

    const stunMult = this.enemyState === 'stunned' || this.enemyState === 'downed' ? 1.35 : 1.0
    const steelMult = this.activeBattleEffects.has('weaken-steel-blade') ? 1.25 : 1.0
    const dmg = Math.max(
      6,
      Math.round(30 * stunMult * steelMult * (1 - this.enemyEffectiveArmor * 0.45)),
    )
    this.damageEnemy(dmg, '#facc15', true)
    this.hitstopTimer = this.quality === 'high' ? 0.06 : 0
    this.triggerShake(7, 0.22)

    if (this.enemyState === 'telegraph' && this.currentSkill) {
      this.enemyState = 'stunned'
      this.enemyTimer = 1.25
      this.currentSkill = null
      this.addPopup(CANVAS_W * 0.68, 72, '噛み砕きブレイク！', '#fde047', 1.2, true)
    }
    return true
  }

  /** 回避ステップ（攻撃直前でジャスト回避カウンター） */
  actionDodge(): boolean {
    if (this.result !== 'ongoing' || this.eatSequenceTimer > 0 || this.dodgeCd > 0) return false
    this.dodgeCd = DODGE_COOLDOWN
    this.dodgeInvulnTimer = DODGE_INVULN_SEC

    // 敵の攻撃直前（残り 0.42 秒以内）に押したらジャスト回避！
    if (this.enemyState === 'telegraph' && this.enemyTimer <= 0.42 && this.currentSkill) {
      this.enemyState = 'stunned'
      this.enemyTimer = 1.65
      this.currentSkill = null
      this.combo = Math.min(12, this.combo + 2)
      this.comboResetTimer = 2.8
      this.biteCd = Math.max(0, this.biteCd - 1.5)
      this.hitstopTimer = this.quality === 'high' ? 0.07 : 0
      this.addPopup(CANVAS_W * 0.34, 86, 'JUST DODGE!! 反撃好機', '#38bdf8', 1.4, true)
      this.spawnBurst(CANVAS_W * 0.28, 150, '#38bdf8', 14)
      return true
    }

    this.addPopup(CANVAS_W * 0.28, 118, 'STEP', '#93c5fd', 0.65)
    return true
  }

  /** 必殺「捕食（EAT）」 — 敵の概念を丸呑みして勝利 */
  actionEat(): boolean {
    if (!this.canEat()) return false
    this.eatSequenceTimer = 0.95
    this.triggerShake(10, 0.45)
    this.addPopup(CANVAS_W * 0.5, 92, `概念捕食：【${this.devil.concept}】`, '#ff3b5c', 1.3, true)
    this.spawnBurst(CANVAS_W * 0.68, 145, '#ff3b5c', 26)
    return true
  }

  retreat(): void {
    if (this.result !== 'ongoing') return
    this.result = 'retreated'
    this.onFinish?.('retreated')
  }

  private damageEnemy(dmg: number, color: string, big: boolean): void {
    this.enemyHp = Math.max(0, this.enemyHp - dmg)
    this.enemyHurtAnim = 0.2
    const dmgText = this.activeBattleEffects.has('hide-hp-nums') ? '???' : `-${dmg}`
    this.addPopup(
      CANVAS_W * 0.72 + (Math.random() - 0.5) * 28,
      110 + (Math.random() - 0.5) * 18,
      dmgText,
      color,
      0.85,
      big,
    )
    this.spawnBurst(CANVAS_W * 0.7, 145, color, big ? 14 : 7)
    if (big) this.triggerShake(4.5, 0.14)

    if (this.enemyHp <= 0 && this.enemyState !== 'downed') {
      this.enemyState = 'downed'
      this.enemyTimer = 3.2
      this.currentSkill = null
      this.addPopup(CANVAS_W * 0.65, 68, '撃破寸前！捕食せよ！', '#ff4d6d', 1.6, true)
    }
  }

  private triggerShake(strength: number, duration: number): void {
    if (this.quality === 'low') return
    this.shakeStrength = Math.max(this.shakeStrength, strength)
    this.shakeTimer = Math.max(this.shakeTimer, duration)
  }

  private addPopup(x: number, y: number, text: string, color: string, life: number, big = false): void {
    this.popups.push({ x, y, vy: -26, text, color, life, maxLife: life, big })
    if (this.popups.length > 18) this.popups.shift()
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    const actual = this.quality === 'low' ? Math.max(2, Math.floor(count / 3)) : count
    for (let i = 0; i < actual; i += 1) {
      const ang = (Math.PI * 2 * i) / actual + (Math.random() - 0.5) * 0.4
      const spd = 45 + Math.random() * 110
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: 2 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      })
    }
    if (this.particles.length > 80) {
      this.particles.splice(0, this.particles.length - 80)
    }
  }

  update(dt: number): void {
    if (this.result !== 'ongoing') return
    const clamped = Math.min(0.05, Math.max(0, dt))
    this.time += clamped

    // エフェクト更新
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
      pt.vy += 180 * clamped
      pt.life -= clamped
      if (pt.life <= 0) this.particles.splice(i, 1)
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - clamped)
      if (this.shakeTimer === 0) this.shakeStrength = 0
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clamped)
      return
    }

    // 捕食フィニッシュ演出中
    if (this.eatSequenceTimer > 0) {
      this.eatSequenceTimer -= clamped
      if (this.eatSequenceTimer <= 0) {
        this.result = 'eaten'
        this.onFinish?.('eaten')
      }
      return
    }

    // クールダウン・アニメ
    this.slashCd = Math.max(0, this.slashCd - clamped)
    this.dodgeCd = Math.max(0, this.dodgeCd - clamped)
    this.biteCd = Math.max(0, this.biteCd - clamped)
    this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - clamped)
    this.playerAttackAnim = Math.max(0, this.playerAttackAnim - clamped)
    this.playerHurtAnim = Math.max(0, this.playerHurtAnim - clamped)
    this.enemyHurtAnim = Math.max(0, this.enemyHurtAnim - clamped)
    this.enemyLungeAnim = Math.max(0, this.enemyLungeAnim - clamped)

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= clamped
      if (this.comboResetTimer <= 0) this.combo = 0
    }

    // 敵AIステートマシン
    this.enemyTimer -= clamped
    if (this.enemyState === 'downed') {
      if (this.enemyTimer <= 0) {
        this.actionEat()
      }
      return
    }

    if (this.enemyState === 'idle' || this.enemyState === 'recover' || this.enemyState === 'stunned') {
      if (this.enemyTimer <= 0) {
        const skills = this.devil.skills
        const skill = skills[this.skillIndex % skills.length]
        this.skillIndex += 1
        this.currentSkill = skill
        this.enemyState = 'telegraph'
        this.enemyTimer = Math.max(0.55, skill.telegraphSec / this.devil.speed)
      }
      return
    }

    if (this.enemyState === 'telegraph' && this.enemyTimer <= 0 && this.currentSkill) {
      const skill = this.currentSkill
      this.currentSkill = null

      if (skill.blockedByDevilId && this.eatenIds.has(skill.blockedByDevilId)) {
        this.enemyState = 'stunned'
        this.enemyTimer = 2.1
        this.triggerShake(4, 0.16)
        this.addPopup(
          CANVAS_W * 0.52,
          76,
          skill.blockedMessage || '概念欠損により技が不発！',
          '#fde047',
          1.7,
          true,
        )
        this.spawnBurst(CANVAS_W * 0.72, 130, '#fde047', 16)
        return
      }

      // 通常発動
      this.enemyLungeAnim = 0.28
      this.enemyState = 'recover'
      const baseRecover = Math.max(0.75, 1.2 / this.devil.speed)
      const clockJitter = this.activeBattleEffects.has('unstable-clock')
        ? Math.sin(this.time * 11) * 0.25
        : 0
      this.enemyTimer = Math.max(0.55, baseRecover + clockJitter)

      if (this.dodgeInvulnTimer > 0) {
        this.addPopup(CANVAS_W * 0.28, 102, 'EVADE!', '#38bdf8', 0.9, true)
        this.spawnBurst(CANVAS_W * 0.26, 150, '#38bdf8', 8)
      } else {
        const dmg = Math.max(4, Math.round(skill.damage * this.enemyPowerScale))
        this.playerHp = Math.max(0, this.playerHp - dmg)
        this.playerHurtAnim = 0.28
        this.combo = 0
        this.triggerShake(7.5, 0.22)
        const dmgText = this.activeBattleEffects.has('hide-hp-nums') ? '???' : `-${dmg}`
        this.addPopup(CANVAS_W * 0.28, 106, dmgText, '#fb7185', 0.95, true)
        this.spawnBurst(CANVAS_W * 0.26, 150, '#fb7185', 12)

        if (this.playerHp <= 0) {
          this.result = 'defeated'
          this.onFinish?.('defeated')
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const w = CANVAS_W
    const h = CANVAS_H

    ctx.save()
    if (this.activeBattleEffects.has('monochrome-arena')) {
      ctx.filter = 'grayscale(100%) contrast(1.12)'
    }
    if (this.shakeTimer > 0 && this.shakeStrength > 0) {
      const sx = (Math.random() - 0.5) * this.shakeStrength * 2
      const sy = (Math.random() - 0.5) * this.shakeStrength * 2
      ctx.translate(sx, sy)
    }

    // 1. 背景：新聞紙面の裏側にある暗紅色バトル空間
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h)
    bgGrad.addColorStop(0, '#13111c')
    bgGrad.addColorStop(0.72, '#1f1626')
    bgGrad.addColorStop(1, '#0c0a12')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, w, h)

    // うっすらと新聞カラム罫線
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 1
    for (let x = 24; x < w; x += 48) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h - 52)
      ctx.stroke()
    }
    // 地面ライン
    ctx.fillStyle = '#281d33'
    ctx.fillRect(0, h - 56, w, 56)
    ctx.strokeStyle = '#ff4d5a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, h - 56)
    ctx.lineTo(w, h - 56)
    ctx.stroke()

    // 敵の攻撃予兆ゾーン（テレグラフ）
    if (this.enemyState === 'telegraph' && this.currentSkill) {
      const total = Math.max(0.55, this.currentSkill.telegraphSec / this.devil.speed)
      const prog = Math.max(0, Math.min(1, 1 - this.enemyTimer / total))
      const isBlocked = Boolean(
        this.currentSkill.blockedByDevilId && this.eatenIds.has(this.currentSkill.blockedByDevilId),
      )

      ctx.fillStyle = isBlocked
        ? `rgba(250, 204, 21, ${0.12 + prog * 0.18})`
        : `rgba(255, 59, 92, ${0.14 + prog * 0.28})`
      ctx.fillRect(28, h - 56, w * 0.55, 10)

      // 敵頭上のテレグラフバー
      const bx = w * 0.54
      const by = 40
      const bw = 156
      ctx.fillStyle = 'rgba(0,0,0,0.65)'
      ctx.fillRect(bx, by, bw, 12)
      ctx.fillStyle = isBlocked ? '#facc15' : prog > 0.6 ? '#ff2a55' : '#fb923c'
      ctx.fillRect(bx + 2, by + 2, (bw - 4) * prog, 8)
      ctx.font = 'bold 10px sans-serif'
      ctx.fillStyle = isBlocked ? '#fef08a' : '#fecdd3'
      ctx.textAlign = 'center'
      ctx.fillText(
        isBlocked ? `⚠ ${this.currentSkill.name}（概念欠損！）` : `⚠ ${this.currentSkill.name}`,
        bx + bw / 2,
        by - 4,
      )
    }

    // 2. 主人公「顎刃（アギトバ）」を描画
    this.drawPlayer(ctx, 108, h - 56)

    // 3. 敵悪魔を描画
    this.drawEnemy(ctx, 305, h - 56)

    // 4. 斬撃・噛みつきアーク
    if (this.playerAttackAnim > 0) {
      const alpha = this.playerAttackAnim / (this.playerAttackKind === 'bite' ? 0.34 : 0.22)
      ctx.save()
      ctx.globalAlpha = Math.min(1, alpha)
      if (this.playerAttackKind === 'slash') {
        ctx.strokeStyle = '#ff6b4a'
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.arc(250, 148, 56, -Math.PI * 0.45, Math.PI * 0.35)
        ctx.stroke()
        ctx.strokeStyle = '#fef08a'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(254, 148, 50, -Math.PI * 0.4, Math.PI * 0.3)
        ctx.stroke()
      } else {
        // 噛みつき顎エフェクト
        ctx.fillStyle = '#facc15'
        const gap = Math.sin(alpha * Math.PI) * 14
        for (let i = 0; i < 4; i += 1) {
          const tx = 266 + i * 20
          // 上顎の牙
          ctx.beginPath()
          ctx.moveTo(tx, 108 + gap)
          ctx.lineTo(tx + 9, 134 + gap)
          ctx.lineTo(tx + 18, 108 + gap)
          ctx.fill()
          // 下顎の牙
          ctx.beginPath()
          ctx.moveTo(tx, 188 - gap)
          ctx.lineTo(tx + 9, 162 - gap)
          ctx.lineTo(tx + 18, 188 - gap)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    // 5. パーティクル
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife)
      ctx.fillStyle = pt.color
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size)
    }
    ctx.globalAlpha = 1

    // 6. 捕食フィニッシュ巨大顎カットイン
    if (this.eatSequenceTimer > 0) {
      const p = 1 - this.eatSequenceTimer / 0.95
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
        ctx.lineTo(x + tw * 0.5, topY + 18)
        ctx.lineTo(x + tw, topY - 22)
        ctx.fill()

        ctx.beginPath()
        ctx.moveTo(x, botY + 22)
        ctx.lineTo(x + tw * 0.5, botY - 18)
        ctx.lineTo(x + tw, botY + 22)
        ctx.fill()
      }

      if (p > 0.45) {
        ctx.fillStyle = '#ff3b5c'
        ctx.font = '900 22px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(`「${this.devil.concept}」捕食完了`, w / 2, h / 2 + 8)
      }
    }

    // 7. ポップアップテキスト
    for (const pop of this.popups) {
      ctx.save()
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4)
      ctx.font = pop.big ? '900 15px sans-serif' : 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineWidth = 3
      ctx.strokeText(pop.text, pop.x, pop.y)
      ctx.fillStyle = pop.color
      ctx.fillText(pop.text, pop.x, pop.y)
      ctx.restore()
    }

    ctx.restore()
    ctx.filter = 'none'
  }

  /** オリジナル主人公「顎刃（アギトバ）」：歯車顎ヘルメット＆回転歯刃 */
  private drawPlayer(ctx: CanvasRenderingContext2D, baseX: number, groundY: number): void {
    const bob = Math.sin(this.time * 6) * 2
    const lunge = this.playerAttackAnim > 0 ? 38 : 0
    const dodgeShift = this.dodgeInvulnTimer > 0 ? -24 : 0
    const x = baseX + lunge + dodgeShift
    const y = groundY + bob

    ctx.save()
    if (this.dodgeInvulnTimer > 0) {
      ctx.globalAlpha = 0.55
    }

    // 足元の影
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.beginPath()
    ctx.ellipse(x, groundY + 3, 24, 6, 0, 0, Math.PI * 2)
    ctx.fill()

    // ダークコート胴体
    ctx.fillStyle = this.playerHurtAnim > 0 ? '#ff4d6d' : '#1e293b'
    ctx.fillRect(x - 14, y - 54, 28, 38)
    // 赤いマフラー
    ctx.fillStyle = '#ef4444'
    ctx.fillRect(x - 16, y - 54, 30, 8)
    ctx.fillRect(x - 26, y - 50 + Math.sin(this.time * 9) * 3, 12, 6)

    // 脚
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 11, y - 18, 9, 18)
    ctx.fillRect(x + 3, y - 18, 9, 18)

    // 頭部：オリジナルの鋼鉄歯車顎ヘルメット
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(x - 13, y - 78, 26, 23)
    // 噛み合う顎のスリット＆光るバイザー
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(x - 4, y - 71, 18, 7)
    ctx.fillStyle = '#ff3b5c'
    ctx.fillRect(x + 2, y - 69, 9, 3)
    // 頭頂の歯車クレスト
    ctx.fillStyle = '#f97316'
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(x - 11 + i * 7, y - 84, 4, 6)
    }

    // 腕の回転歯刃（ギアブレード）
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(x + 12, y - 48, 34, 10)
    ctx.fillStyle = '#ff4d2e'
    const teethOffset = Math.floor(this.time * 24) % 6
    for (let tx = 0; tx < 30; tx += 6) {
      ctx.fillRect(x + 14 + ((tx + teethOffset) % 30), y - 51, 3, 3)
      ctx.fillRect(x + 14 + ((tx + teethOffset) % 30), y - 38, 3, 3)
    }

    ctx.restore()
  }

  /** オリジナル悪魔のシルエット描画（事前捕食済みパーツが実際に欠ける！） */
  private drawEnemy(ctx: CanvasRenderingContext2D, baseX: number, groundY: number): void {
    const hover = Math.sin(this.time * 3.8) * 5
    const lunge = this.enemyLungeAnim > 0 ? -42 : 0
    const hurtShake = this.enemyHurtAnim > 0 ? (Math.random() - 0.5) * 10 : 0
    const isDowned = this.enemyState === 'downed'
    const x = baseX + lunge + hurtShake
    const y = isDowned ? groundY - 22 : groundY - 56 + hover

    ctx.save()

    // 足元の影
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.beginPath()
    ctx.ellipse(baseX + lunge, groundY + 3, 34, 8, 0, 0, Math.PI * 2)
    ctx.fill()

    if (this.enemyState === 'stunned') {
      // 混乱リング
      ctx.strokeStyle = '#fde047'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y - 42, 26, 7, 0, 0, Math.PI * 2)
      ctx.stroke()
    }

    const pCol = this.enemyHurtAnim > 0 ? '#ffffff' : this.devil.colorPrimary
    const sCol = this.devil.colorSecondary
    const fearScale = 0.88 + (this.fearScore / 100) * 0.42
    const scale = this.devil.tier === 'boss' ? Math.max(1.2, fearScale) : fearScale

    ctx.translate(x, y)
    ctx.scale(scale, scale)
    if (isDowned) ctx.rotate(0.45)

    // 恐怖度（FEAR）が高い悪魔ほど禍々しいオーラを纏う
    if (this.fearScore >= 65 && !isDowned) {
      const pulse = 0.16 + Math.sin(this.time * 7) * 0.08
      ctx.fillStyle = this.fearScore >= 85 ? `rgba(220, 38, 38, ${pulse})` : `rgba(249, 115, 22, ${pulse})`
      ctx.beginPath()
      ctx.arc(0, 0, 44 + Math.sin(this.time * 5) * 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // 装甲オーラ（鉄装甲などが残っていれば六角シールド表示）
    if (this.enemyEffectiveArmor >= 0.25) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.85)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(0, 0, 38, 0, Math.PI * 2)
      ctx.stroke()
    }

    // シルエット別デザイン
    if (this.devil.silhouette === 'bomb') {
      // 爆弾の悪魔：球体コア＋（導火線が生きていれば燃える導火線）
      ctx.fillStyle = '#1e293b'
      ctx.beginPath()
      ctx.arc(0, 0, 30, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = pCol
      ctx.lineWidth = 4
      ctx.stroke()
      // 怒り目＆歯
      ctx.fillStyle = sCol
      ctx.fillRect(-16, -10, 10, 6)
      ctx.fillRect(4, -10, 10, 6)
      ctx.fillStyle = '#ff3b5c'
      ctx.fillRect(-12, 8, 22, 6)
      // 導火線（導火線の悪魔を喰っていなければ表示）
      if (!this.eatenIds.has('fuse')) {
        ctx.strokeStyle = '#fde047'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(0, -30)
        ctx.quadraticCurveTo(18, -48, 28, -36)
        ctx.stroke()
        ctx.fillStyle = '#ff4d2e'
        ctx.beginPath()
        ctx.arc(28, -36, 5 + Math.sin(this.time * 22) * 2, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (this.devil.silhouette === 'typhoon') {
      // 暴風の悪魔：回転する竜巻コア
      for (let i = 0; i < 4; i += 1) {
        const w = 36 - i * 6
        const shift = Math.sin(this.time * 8 + i) * 5
        ctx.fillStyle = i % 2 === 0 ? pCol : sCol
        ctx.fillRect(-w + shift, -28 + i * 15, w * 2, 10)
      }
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-14, -16, 8, 8)
      ctx.fillRect(6, -16, 8, 8)
    } else if (this.devil.silhouette === 'eye') {
      // 監視の悪魔：巨大な浮遊カメラアイ
      ctx.fillStyle = '#1e1b4b'
      ctx.beginPath()
      ctx.ellipse(0, 0, 34, 22, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = pCol
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.fillStyle = this.eatenIds.has('lens') ? '#475569' : sCol
      ctx.beginPath()
      ctx.arc(-4, 0, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#09070d'
      ctx.beginPath()
      ctx.arc(-6, 0, 5, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // 中・小悪魔：概念シンボルを宿したオリジナル魔物ボディ
      ctx.fillStyle = pCol
      ctx.beginPath()
      ctx.moveTo(0, -30)
      ctx.lineTo(26, -8)
      ctx.lineTo(20, 24)
      ctx.lineTo(-20, 24)
      ctx.lineTo(-26, -8)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = sCol
      ctx.lineWidth = 2.5
      ctx.stroke()

      // 魔物の目
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(-12, -10, 7, 7)
      ctx.fillRect(5, -10, 7, 7)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(-10, -8, 3, 3)
      ctx.fillRect(7, -8, 3, 3)

      // 胸に概念の漢字/1文字を刻印
      ctx.fillStyle = '#0f172a'
      ctx.font = '900 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(this.devil.concept.slice(0, 2), 0, 14)
    }

    ctx.restore()
  }
}

export const BATTLE_CANVAS_WIDTH = CANVAS_W
export const BATTLE_CANVAS_HEIGHT = CANVAS_H
