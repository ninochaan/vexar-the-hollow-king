// Shared mutable game state. Every module reads/writes this one object,
// which keeps the module graph free of import cycles.

export type FightPhase = 'idle' | 'fighting' | 'won' | 'lost'

export interface GameState {
  phase: FightPhase
  // Accumulated scene clock in seconds (advances every tick, all phases).
  now: number
  // Seconds since the current fight started (only advances while fighting).
  elapsed: number
  bossHp: number
  playerHp: number
  // Boss phase 1 | 2 | 3, derived from bossHp.
  stage: 1 | 2 | 3
  // Strike statistics: hits = clicks that connected with boss / core / wisp.
  hits: number
  clicks: number
  wispKills: number
  score: number
  coreExposed: boolean
  // Centre-screen banner text; visible while bannerTime > 0.
  banner: string
  bannerTime: number
  // Contextual hint line shown at the bottom of the HUD.
  hint: string
}

export const G: GameState = {
  phase: 'idle',
  now: 0,
  elapsed: 0,
  bossHp: 40,
  playerHp: 5,
  stage: 1,
  hits: 0,
  clicks: 0,
  wispKills: 0,
  score: 0,
  coreExposed: false,
  banner: '',
  bannerTime: 0,
  hint: ''
}

export function setBanner(text: string, seconds: number) {
  G.banner = text
  G.bannerTime = seconds
}
