import {
  engine,
  Transform,
  MeshRenderer,
  MeshCollider,
  Material,
  TextShape,
  PointerEvents,
  PointerEventType,
  InputAction,
  inputSystem
} from '@dcl/sdk/ecs'
import type { Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { G, setBanner } from './state'
import * as L from './logic'
import { BOSS_POS, setCoreExposedVisual, setBossFlash } from './boss'
import type { BossRig } from './boss'
import { playSfx, stopSfx } from './sfx'

// Combat state machine: volleys, ground slams, wisps, the ember-core
// exposure cycle, damage, phase changes, win/lose. Clicks are polled with
// inputSystem.isTriggered against PointerEvents entities (the template's
// proven pattern).

let rig: BossRig | null = null

// Timers (all in G.now seconds).
let volleyAt = 0
let slamAt = 0
let wispAt = 0
let coreCycleAt = 0
let coreExposeEnd = 0
let attackPauseUntil = 0
let invulnUntil = 0
let flashUntil = 0

const HIDDEN_Y = -100

function playerPos() {
  const p = Transform.getOrNull(engine.PlayerEntity)
  return p ? p.position : { x: 16, y: 0, z: 28 }
}

function hide(e: Entity) {
  const t = Transform.getMutable(e)
  t.position = Vector3.create(t.position.x, HIDDEN_Y, t.position.z)
}

function dist2d(ax: number, az: number, bx: number, bz: number) {
  const dx = ax - bx
  const dz = az - bz
  return Math.sqrt(dx * dx + dz * dz)
}

// ---------- Pools ----------

interface Projectile { e: Entity; active: boolean; vx: number; vy: number; vz: number; bornAt: number }
const projectiles: Projectile[] = []

interface Telegraph { e: Entity; x: number; z: number }
const telegraphs: Telegraph[] = []
let slamArmed = false
let slamEruptAt = 0

interface Wisp { e: Entity; active: boolean }
const wisps: Wisp[] = []

interface FloatText { e: Entity; until: number }
const floatTexts: FloatText[] = []
let floatTextIdx = 0

let pickup: Entity | null = null
let pickupActive = false
let pickupExpiresAt = 0
let pickupBaseY = 1.0

function makeSphere(size: number, color: Color4, emissive: Color3, intensity: number, collider: boolean, hoverText?: string): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(0, HIDDEN_Y, 0), scale: Vector3.create(size, size, size) })
  MeshRenderer.setSphere(e)
  if (collider) MeshCollider.setSphere(e)
  Material.setPbrMaterial(e, { albedoColor: color, emissiveColor: emissive, emissiveIntensity: intensity, roughness: 0.5, metallic: 0 })
  if (hoverText) {
    PointerEvents.create(e, {
      pointerEvents: [
        { eventType: PointerEventType.PET_DOWN, eventInfo: { button: InputAction.IA_POINTER, hoverText } }
      ]
    })
  }
  return e
}

function buildPools() {
  for (let i = 0; i < 24; i++) {
    const e = makeSphere(0.3, Color4.create(0.3, 0.08, 0.0, 1), Color3.create(1, 0.36, 0.05), 2.6, false)
    projectiles.push({ e, active: false, vx: 0, vy: 0, vz: 0, bornAt: 0 })
  }
  for (let i = 0; i < 3; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, HIDDEN_Y, 0), scale: Vector3.create(2, 0.06, 2) })
    MeshRenderer.setCylinder(e, 1, 1)
    Material.setPbrMaterial(e, {
      albedoColor: Color4.create(0.25, 0.02, 0.02, 1),
      emissiveColor: Color3.create(1, 0.08, 0.05),
      emissiveIntensity: 1.6,
      roughness: 0.8,
      metallic: 0
    })
    telegraphs.push({ e, x: 0, z: 0 })
  }
  for (let i = 0; i < L.WISP_MAX_ACTIVE; i++) {
    const e = makeSphere(0.45, Color4.create(0.3, 0.24, 0.12, 1), Color3.create(1, 0.8, 0.45), 2.2, true, 'Destroy the wisp!')
    wisps.push({ e, active: false })
  }
  pickup = makeSphere(0.4, Color4.create(0.35, 0.05, 0.1, 1), Color3.create(1, 0.2, 0.35), 1.8, true, 'Collect heart')
  for (let i = 0; i < 8; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, HIDDEN_Y, 0) })
    TextShape.create(e, { text: '', fontSize: 3, textColor: Color4.create(1, 0.62, 0.15, 1), width: 6, height: 3 })
    floatTexts.push({ e, until: 0 })
  }
}

function spawnFloatText(text: string, x: number, y: number, z: number, color: Color4) {
  const ft = floatTexts[floatTextIdx]
  floatTextIdx = (floatTextIdx + 1) % floatTexts.length
  const shape = TextShape.getMutable(ft.e)
  shape.text = text
  shape.textColor = color
  Transform.getMutable(ft.e).position = Vector3.create(x, y, z)
  ft.until = G.now + 0.9
}

// ---------- Fight flow ----------

export function startFight() {
  G.phase = 'fighting'
  G.elapsed = 0
  G.bossHp = L.BOSS_MAX_HP
  G.playerHp = L.PLAYER_MAX_HP
  G.stage = 1
  G.hits = 0
  G.clicks = 0
  G.wispKills = 0
  G.score = 0
  G.coreExposed = false
  G.hint = 'Strike Vexar! Dodge the ember volleys.'
  for (const p of projectiles) { p.active = false; hide(p.e) }
  for (const w of wisps) { w.active = false; hide(w.e) }
  for (const t of telegraphs) hide(t.e)
  slamArmed = false
  pickupActive = false
  if (pickup) hide(pickup)
  setCoreExposedVisual(false)
  volleyAt = G.now + 2.0
  slamAt = G.now + L.SLAM_INTERVAL
  wispAt = G.now + L.WISP_INTERVAL
  coreCycleAt = G.now + 6 // first exposure comes early, as a tutorial beat
  attackPauseUntil = 0
  invulnUntil = 0
  setBanner('VEXAR AWAKENS', 2)
  playSfx('roar')
  playSfx('ambient')
}

function winFight() {
  G.phase = 'won'
  G.score = L.scoreFor(G.elapsed, G.hits, G.clicks) + G.wispKills * 25
  endHostiles()
  playSfx('victory')
  stopSfx('ambient')
}

function loseFight() {
  G.phase = 'lost'
  endHostiles()
  playSfx('defeat')
  stopSfx('ambient')
}

function endHostiles() {
  for (const p of projectiles) { p.active = false; hide(p.e) }
  for (const w of wisps) { w.active = false; hide(w.e) }
  for (const t of telegraphs) hide(t.e)
  slamArmed = false
  if (G.coreExposed) {
    G.coreExposed = false
    setCoreExposedVisual(false)
  }
}

function damagePlayer() {
  if (G.phase !== 'fighting') return
  if (G.now < invulnUntil) return
  invulnUntil = G.now + 0.75 // brief grace so one volley cannot multi-hit
  G.playerHp -= 1
  playSfx('hit')
  if (G.playerHp <= 0) {
    G.playerHp = 0
    loseFight()
  }
}

function strikeBoss(damage: number, isCore: boolean) {
  if (G.phase !== 'fighting') return
  G.hits += 1
  G.bossHp = Math.max(0, G.bossHp - damage)
  setBossFlash(true)
  flashUntil = G.now + 0.12
  playSfx(isCore ? 'core' : 'hit')
  spawnFloatText(
    `-${damage}`,
    BOSS_POS.x + (Math.random() * 1.6 - 0.8),
    4.6,
    BOSS_POS.z + 0.8,
    isCore ? Color4.create(1, 0.85, 0.3, 1) : Color4.create(1, 0.62, 0.15, 1)
  )
  if (G.bossHp <= 0) {
    winFight()
    return
  }
  const newStage = L.phaseForHp(G.bossHp)
  if (newStage > G.stage) {
    G.stage = newStage
    G.playerHp = Math.min(L.PLAYER_MAX_HP, G.playerHp + 1)
    attackPauseUntil = G.now + 2
    playSfx('roar')
    if (newStage === 2) {
      setBanner('PHASE II — VEXAR RAGES', 2.2)
      G.hint = 'Dodge the red circles! +1 heart for the new phase.'
    } else {
      setBanner('PHASE III — THE HOLLOW KING UNBOUND', 2.2)
      G.hint = 'Destroy the wisps before they reach you! +1 heart.'
    }
  }
}

// ---------- Attacks ----------

function fireVolley() {
  const player = playerPos()
  const tx = player.x
  const ty = player.y + 1.1
  const tz = player.z
  const ox = BOSS_POS.x
  const oy = 2.8
  const oz = BOSS_POS.z
  let dx = tx - ox
  let dy = ty - oy
  let dz = tz - oz
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
  dx /= len; dy /= len; dz /= len
  const count = L.volleyCount(G.stage)
  let fired = 0
  for (const p of projectiles) {
    if (fired >= count) break
    if (p.active) continue
    const sx = dx + (Math.random() * 0.12 - 0.06)
    const sy = dy + (Math.random() * 0.08 - 0.02)
    const sz = dz + (Math.random() * 0.12 - 0.06)
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1
    p.vx = (sx / sl) * L.PROJECTILE_SPEED
    p.vy = (sy / sl) * L.PROJECTILE_SPEED
    p.vz = (sz / sl) * L.PROJECTILE_SPEED
    p.active = true
    p.bornAt = G.now
    Transform.getMutable(p.e).position = Vector3.create(ox, oy, oz)
    fired++
  }
  if (fired > 0) playSfx('shoot')
}

function triggerSlam() {
  const player = playerPos()
  const spots: Array<[number, number]> = [
    [clampArena(player.x), clampArena(player.z)],
    [4 + Math.random() * 24, 4 + Math.random() * 24],
    [4 + Math.random() * 24, 4 + Math.random() * 24]
  ]
  for (let i = 0; i < telegraphs.length; i++) {
    telegraphs[i].x = spots[i][0]
    telegraphs[i].z = spots[i][1]
    Transform.getMutable(telegraphs[i].e).position = Vector3.create(spots[i][0], 0.07, spots[i][1])
  }
  slamArmed = true
  slamEruptAt = G.now + L.SLAM_TELEGRAPH_TIME
}

function eruptSlam() {
  slamArmed = false
  const player = playerPos()
  playSfx('slam')
  for (const t of telegraphs) {
    if (dist2d(player.x, player.z, t.x, t.z) < L.SLAM_RADIUS) damagePlayer()
    hide(t.e)
  }
}

function clampArena(v: number) {
  return Math.max(2.5, Math.min(29.5, v))
}

function spawnWisp() {
  for (const w of wisps) {
    if (w.active) continue
    w.active = true
    Transform.getMutable(w.e).position = Vector3.create(
      BOSS_POS.x + (Math.random() * 3 - 1.5),
      1.5,
      BOSS_POS.z + 1.5
    )
    return
  }
}

function killWisp(w: Wisp) {
  w.active = false
  hide(w.e)
  G.wispKills += 1
  G.hits += 1
  playSfx('core')
  if (pickup && !pickupActive && Math.random() < L.WISP_HEART_DROP_CHANCE) {
    const pos = Transform.get(w.e).position
    pickupActive = true
    pickupExpiresAt = G.now + 10
    pickupBaseY = 1.0
    Transform.getMutable(pickup).position = Vector3.create(pos.x, pickupBaseY, pos.z)
  }
}

// ---------- Setup + main system ----------

export function initCombat(bossRig: BossRig) {
  rig = bossRig
  buildPools()
}

export function combatSystem(dt: number) {
  G.now += dt
  if (G.bannerTime > 0) G.bannerTime = Math.max(0, G.bannerTime - dt)
  if (flashUntil > 0 && G.now >= flashUntil) {
    setBossFlash(false)
    flashUntil = 0
  }

  // Floating damage numbers drift up and expire (all phases).
  for (const ft of floatTexts) {
    if (G.now < ft.until) {
      const t = Transform.getMutable(ft.e)
      t.position = Vector3.create(t.position.x, t.position.y + dt * 1.1, t.position.z)
    } else if (Transform.get(ft.e).position.y > HIDDEN_Y + 1) {
      hide(ft.e)
    }
  }

  if (G.phase !== 'fighting' || !rig) return
  G.elapsed += dt

  // Count every pointer press during the fight for accuracy.
  if (inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN)) {
    G.clicks += 1
  }

  // Boss body + core clicks.
  for (const partEntity of rig.parts) {
    if (inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, partEntity)) {
      strikeBoss(1, false)
      if (G.phase !== 'fighting') return
    }
  }
  if (inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, rig.core)) {
    if (G.coreExposed) {
      G.coreExposed = false
      setCoreExposedVisual(false)
      coreCycleAt = G.now + L.CORE_CYCLE_TIME
      attackPauseUntil = Math.max(attackPauseUntil, G.now + L.CORE_STAGGER_TIME)
      G.hint = 'Core shattered! Vexar is staggered.'
      strikeBoss(L.CORE_DAMAGE, true)
    } else {
      strikeBoss(1, false)
    }
    if (G.phase !== 'fighting') return
  }

  // Wisp + pickup clicks.
  for (const w of wisps) {
    if (w.active && inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, w.e)) {
      killWisp(w)
    }
  }
  if (pickup && pickupActive && inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, pickup)) {
    pickupActive = false
    hide(pickup)
    G.playerHp = Math.min(L.PLAYER_MAX_HP, G.playerHp + 1)
    playSfx('core')
  }

  const attacking = G.now >= attackPauseUntil

  // Ember Core exposure cycle.
  if (!G.coreExposed && G.now >= coreCycleAt) {
    G.coreExposed = true
    coreExposeEnd = G.now + L.CORE_EXPOSE_TIME
    setCoreExposedVisual(true)
    G.hint = 'CORE EXPOSED! Strike the ember core!'
    playSfx('core')
  } else if (G.coreExposed && G.now >= coreExposeEnd) {
    G.coreExposed = false
    setCoreExposedVisual(false)
    coreCycleAt = G.now + L.CORE_CYCLE_TIME - L.CORE_EXPOSE_TIME
    G.hint = G.stage === 1 ? 'Strike Vexar! Dodge the ember volleys.' : G.hint
  }

  // Attack schedulers.
  if (attacking && G.now >= volleyAt) {
    fireVolley()
    volleyAt = G.now + L.volleyInterval(G.stage)
  }
  if (attacking && G.stage >= 2 && G.now >= slamAt) {
    triggerSlam()
    slamAt = G.now + L.SLAM_INTERVAL
  }
  if (attacking && G.stage >= 3 && G.now >= wispAt) {
    spawnWisp()
    wispAt = G.now + L.WISP_INTERVAL
  }
  if (slamArmed && G.now >= slamEruptAt) eruptSlam()

  // Projectiles.
  const player = playerPos()
  const pcx = player.x
  const pcy = player.y + 1.0
  const pcz = player.z
  for (const p of projectiles) {
    if (!p.active) continue
    const t = Transform.getMutable(p.e)
    const nx = t.position.x + p.vx * dt
    const ny = t.position.y + p.vy * dt
    const nz = t.position.z + p.vz * dt
    t.position = Vector3.create(nx, ny, nz)
    const ddx = nx - pcx
    const ddy = ny - pcy
    const ddz = nz - pcz
    if (Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) < 1.3) {
      p.active = false
      hide(p.e)
      damagePlayer()
      if (G.phase !== 'fighting') return
    } else if (ny < 0.1 || nx < 0 || nx > 32 || nz < 0 || nz > 32 || G.now - p.bornAt > 4) {
      p.active = false
      hide(p.e)
    }
  }

  // Wisps drift toward the player.
  for (const w of wisps) {
    if (!w.active) continue
    const t = Transform.getMutable(w.e)
    const dx = player.x - t.position.x
    const dz = player.z - t.position.z
    const len = Math.sqrt(dx * dx + dz * dz) || 1
    const nx = t.position.x + (dx / len) * L.WISP_SPEED * dt
    const nz = t.position.z + (dz / len) * L.WISP_SPEED * dt
    t.position = Vector3.create(nx, 1.4 + Math.sin(G.now * 3 + nx) * 0.15, nz)
    if (dist2d(nx, nz, player.x, player.z) < 1.2) {
      w.active = false
      hide(w.e)
      damagePlayer()
      if (G.phase !== 'fighting') return
    }
  }

  // Heart pickup bob + expiry.
  if (pickup && pickupActive) {
    if (G.now >= pickupExpiresAt) {
      pickupActive = false
      hide(pickup)
    } else {
      const t = Transform.getMutable(pickup)
      t.position = Vector3.create(t.position.x, pickupBaseY + Math.sin(G.now * 2.5) * 0.15, t.position.z)
    }
  }
}
