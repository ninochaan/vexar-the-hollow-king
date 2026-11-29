import { engine, Transform, MeshRenderer, MeshCollider, Material, PointerEvents, PointerEventType, InputAction } from '@dcl/sdk/ecs'
import type { Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { G } from './state'

// VEXAR, THE HOLLOW KING — a ~4.5 m multi-part boss built from primitives.
// Root entity at (16, 0, 6); all parts are children with local offsets.
// The ember core on his chest (local +z front) is the weak point.

export const BOSS_POS = { x: 16, z: 6 }

export interface BossRig {
  root: Entity
  torso: Entity
  core: Entity
  // Clickable body parts (1 damage each).
  parts: Entity[]
  orbiters: Entity[]
}

const ARMOR = Color4.create(0.16, 0.13, 0.18, 1)
const ARMOR_DARK = Color4.create(0.09, 0.07, 0.12, 1)
const EMBER = Color3.create(1.0, 0.36, 0.05)
const GOLD = Color3.create(1.0, 0.72, 0.2)

let rig: BossRig | null = null
let bossTime = 0
let coreExposedVisual = false
let flashOn = false

function part(parent: Entity, x: number, y: number, z: number, clickable: boolean, hoverText: string): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(x, y, z), parent })
  if (clickable) {
    PointerEvents.create(e, {
      pointerEvents: [
        {
          eventType: PointerEventType.PET_DOWN,
          eventInfo: { button: InputAction.IA_POINTER, hoverText }
        }
      ]
    })
  }
  return e
}

function setSphere(e: Entity, size: number, color: Color4, emissive?: Color3, emissiveIntensity = 0, collider = false) {
  const t = Transform.getMutable(e)
  t.scale = Vector3.create(size, size, size)
  MeshRenderer.setSphere(e)
  if (collider) MeshCollider.setSphere(e)
  Material.setPbrMaterial(e, { albedoColor: color, emissiveColor: emissive, emissiveIntensity, roughness: 0.55, metallic: 0.35 })
}

function setCylinder(e: Entity, radiusTop: number, radiusBottom: number, sx: number, sy: number, sz: number, color: Color4, emissive?: Color3, emissiveIntensity = 0, collider = false) {
  const t = Transform.getMutable(e)
  t.scale = Vector3.create(sx, sy, sz)
  MeshRenderer.setCylinder(e, radiusTop, radiusBottom)
  if (collider) MeshCollider.setCylinder(e)
  Material.setPbrMaterial(e, { albedoColor: color, emissiveColor: emissive, emissiveIntensity, roughness: 0.55, metallic: 0.35 })
}

export function buildBoss(): BossRig {
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(BOSS_POS.x, 0, BOSS_POS.z) })

  // Skirt / hips.
  const hips = part(root, 0, 1.0, 0, false, '')
  setCylinder(hips, 0.85, 1.25, 1.5, 1.6, 1.5, ARMOR_DARK)

  // Torso — main clickable body.
  const torso = part(root, 0, 2.55, 0, true, 'Strike Vexar!')
  setCylinder(torso, 0.72, 0.95, 1.55, 1.9, 1.55, ARMOR, undefined, 0, true)

  // Head with crown of 5 spikes and glowing eyes.
  const head = part(root, 0, 4.15, 0, true, 'Strike Vexar!')
  setSphere(head, 1.15, ARMOR, undefined, 0, true)
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2
    const spike = part(root, Math.cos(angle) * 0.4, 4.85, Math.sin(angle) * 0.4, false, '')
    setCylinder(spike, 0.0, 0.16, 1, 0.55, 1, ARMOR_DARK, GOLD, 0.35)
  }
  for (const side of [-1, 1]) {
    const eye = part(root, side * 0.27, 4.25, 0.5, false, '')
    setSphere(eye, 0.13, Color4.create(0.3, 0.0, 0.0, 1), Color3.create(1, 0.1, 0.05), 3.2)
  }

  // Shoulders.
  const shoulderL = part(root, -1.3, 3.55, 0, true, 'Strike Vexar!')
  setSphere(shoulderL, 1.0, ARMOR, undefined, 0, true)
  const shoulderR = part(root, 1.3, 3.55, 0, true, 'Strike Vexar!')
  setSphere(shoulderR, 1.0, ARMOR, undefined, 0, true)

  // Arms, angled down.
  const armL = part(root, -1.65, 2.45, 0, true, 'Strike Vexar!')
  setCylinder(armL, 0.2, 0.26, 1, 1.9, 1, ARMOR_DARK, undefined, 0, true)
  Transform.getMutable(armL).rotation = Quaternion.fromEulerDegrees(0, 0, -14)
  const armR = part(root, 1.65, 2.45, 0, true, 'Strike Vexar!')
  setCylinder(armR, 0.2, 0.26, 1, 1.9, 1, ARMOR_DARK, undefined, 0, true)
  Transform.getMutable(armR).rotation = Quaternion.fromEulerDegrees(0, 0, 14)

  // The ember core — weak point on the chest.
  const core = part(root, 0, 2.7, 0.82, true, 'The ember core!')
  setSphere(core, 0.6, Color4.create(0.25, 0.07, 0.0, 1), EMBER, 1.1, true)

  // Orbiting ember spheres.
  const orbiters: Entity[] = []
  for (let i = 0; i < 3; i++) {
    const o = part(root, 0, 3, 0, false, '')
    setSphere(o, 0.2, Color4.create(0.25, 0.08, 0.0, 1), EMBER, 2.4)
    orbiters.push(o)
  }

  rig = { root, torso, core, parts: [torso, head, shoulderL, shoulderR, armL, armR], orbiters }
  return rig
}

// Toggle the core's exposed look (brighter, larger pulse handled in tick).
export function setCoreExposedVisual(exposed: boolean) {
  coreExposedVisual = exposed
  if (!rig) return
  Material.setPbrMaterial(rig.core, {
    albedoColor: Color4.create(0.3, 0.09, 0.0, 1),
    emissiveColor: EMBER,
    emissiveIntensity: exposed ? 3.4 : 1.1,
    roughness: 0.4,
    metallic: 0.1
  })
}

// Brief white-hot flash on the torso when a strike lands.
export function setBossFlash(on: boolean) {
  flashOn = on
  if (!rig) return
  Material.setPbrMaterial(rig.torso, {
    albedoColor: on ? Color4.create(0.65, 0.5, 0.4, 1) : ARMOR,
    emissiveColor: on ? Color3.create(1, 0.55, 0.3) : undefined,
    emissiveIntensity: on ? 1.6 : 0,
    roughness: 0.55,
    metallic: 0.35
  })
}

export function bossSystem(dt: number) {
  if (!rig) return
  bossTime += dt

  // Bob and face the player.
  const rootT = Transform.getMutable(rig.root)
  const defeated = G.phase === 'won'
  rootT.position = Vector3.create(BOSS_POS.x, defeated ? -0.7 : 0.12 + Math.sin(bossTime * 1.2) * 0.12, BOSS_POS.z)
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (player) {
    const dx = player.position.x - BOSS_POS.x
    const dz = player.position.z - BOSS_POS.z
    const yaw = (Math.atan2(dx, dz) * 180) / Math.PI
    rootT.rotation = Quaternion.fromEulerDegrees(defeated ? 18 : 0, yaw, 0)
  }

  // Orbiting embers circle the boss.
  for (let i = 0; i < rig.orbiters.length; i++) {
    const angle = bossTime * 1.4 + (i * Math.PI * 2) / rig.orbiters.length
    const t = Transform.getMutable(rig.orbiters[i])
    t.position = Vector3.create(Math.cos(angle) * 2.1, 3.0 + Math.sin(bossTime * 2 + i * 2.1) * 0.35, Math.sin(angle) * 2.1)
  }

  // Exposed core pulses.
  if (coreExposedVisual) {
    const s = 0.6 + Math.sin(bossTime * 10) * 0.07
    Transform.getMutable(rig.core).scale = Vector3.create(s, s, s)
  }
}
