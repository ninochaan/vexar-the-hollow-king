// Pure game logic for VEXAR, THE HOLLOW KING.
// No SDK imports in this file — it can be unit-tested in plain Node.

export const BOSS_MAX_HP = 40
export const PLAYER_MAX_HP = 5

// Boss phases by remaining HP:
//   Phase 1: 40..27 HP — Ember Volley only
//   Phase 2: 26..14 HP — + Ground Slam, faster volleys
//   Phase 3: 13..0  HP — enrage: fastest volleys + Wisp Summon
export function phaseForHp(hp: number): 1 | 2 | 3 {
  if (hp >= 27) return 1
  if (hp >= 14) return 2
  return 3
}

// Seconds between Ember Volleys, per phase.
export function volleyInterval(phase: 1 | 2 | 3): number {
  if (phase === 1) return 4.0
  if (phase === 2) return 2.8
  return 2.0
}

// Projectiles per volley, per phase.
export function volleyCount(phase: 1 | 2 | 3): number {
  if (phase === 1) return 5
  if (phase === 2) return 6
  return 7
}

// Projectile speed in m/s (all phases).
export const PROJECTILE_SPEED = 8

// Ground Slam tuning (phase 2+).
export const SLAM_INTERVAL = 7
export const SLAM_TELEGRAPH_TIME = 1.2
export const SLAM_RADIUS = 2

// Wisp tuning (phase 3).
export const WISP_INTERVAL = 10
export const WISP_MAX_ACTIVE = 3
export const WISP_SPEED = 1.5
export const WISP_HEART_DROP_CHANCE = 0.25

// Ember Core exposure cycle: exposed for CORE_EXPOSE_TIME seconds,
// repeating every CORE_CYCLE_TIME seconds.
export const CORE_CYCLE_TIME = 12
export const CORE_EXPOSE_TIME = 4
export const CORE_DAMAGE = 3
export const CORE_STAGGER_TIME = 1.5

// Win score: base 10000, minus 20 per second taken, plus 50 per boss hit,
// plus an accuracy bonus of up to 2000. Wisp kills add 25 each (added by caller).
export function scoreFor(winSeconds: number, hits: number, clicks: number): number {
  const accuracy = clicks > 0 ? hits / clicks : 0
  const raw = 10000 - Math.floor(winSeconds) * 20 + hits * 50 + Math.round(accuracy * 2000)
  return Math.max(0, raw)
}

export function accuracyPct(hits: number, clicks: number): number {
  if (clicks <= 0) return 100
  return Math.round((hits / clicks) * 100)
}

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}
