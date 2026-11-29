import { engine, Transform, MeshRenderer, Material } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'

// Ruined throne arena, 32x32 m (2x2 parcels), built entirely from SDK7
// primitives — no external models. Boss stands at (16, 0, 6); the player
// spawns at (16, 0, 28) facing him.

const STONE = Color4.create(0.13, 0.12, 0.15, 1)
const STONE_DARK = Color4.create(0.08, 0.07, 0.1, 1)
const EMBER = Color3.create(1.0, 0.36, 0.05)
const AMBER = Color3.create(1.0, 0.62, 0.15)

function box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Color4, emissive?: Color3, emissiveIntensity = 0, rotY = 0, rotZ = 0) {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, y, z),
    scale: Vector3.create(sx, sy, sz),
    rotation: Quaternion.fromEulerDegrees(0, rotY, rotZ)
  })
  MeshRenderer.setBox(e)
  Material.setPbrMaterial(e, {
    albedoColor: color,
    emissiveColor: emissive,
    emissiveIntensity,
    roughness: 0.95,
    metallic: 0.0
  })
  return e
}

function cylinder(x: number, y: number, z: number, radiusTop: number, radiusBottom: number, height: number, color: Color4, emissive?: Color3, emissiveIntensity = 0) {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, y, z),
    scale: Vector3.create(1, height, 1)
  })
  MeshRenderer.setCylinder(e, radiusTop, radiusBottom)
  Material.setPbrMaterial(e, {
    albedoColor: color,
    emissiveColor: emissive,
    emissiveIntensity,
    roughness: 0.95,
    metallic: 0.0
  })
  return e
}

function sphere(x: number, y: number, z: number, size: number, color: Color4, emissive?: Color3, emissiveIntensity = 0) {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, y, z),
    scale: Vector3.create(size, size, size)
  })
  MeshRenderer.setSphere(e)
  Material.setPbrMaterial(e, {
    albedoColor: color,
    emissiveColor: emissive,
    emissiveIntensity,
    roughness: 0.6,
    metallic: 0.0
  })
  return e
}

interface Ember {
  entity: ReturnType<typeof engine.addEntity>
  x: number
  z: number
  speed: number
  offset: number
}

const embers: Ember[] = []

export function buildArena() {
  // Floor slab.
  box(16, -0.25, 16, 32, 0.5, 32, STONE)

  // Glowing rune circle under the boss: bright ring + dark inner disc.
  cylinder(16, 0.04, 6, 5.6, 5.6, 0.08, STONE_DARK, EMBER, 1.4)
  cylinder(16, 0.06, 6, 4.4, 4.4, 0.08, STONE_DARK)

  // 8 pillars around the perimeter, each with an amber trim band.
  const pillarSpots: Array<[number, number]> = [
    [2, 2], [30, 2], [2, 30], [30, 30],
    [16, 2], [16, 30], [2, 16], [30, 16]
  ]
  for (const [x, z] of pillarSpots) {
    cylinder(x, 3, z, 0.7, 0.85, 6, STONE)
    box(x, 5.1, z, 1.8, 0.3, 1.8, STONE_DARK, AMBER, 0.8)
    box(x, 0.4, z, 2.0, 0.8, 2.0, STONE_DARK)
  }

  // 4 braziers with ember flames.
  const brazierSpots: Array<[number, number]> = [
    [8, 8], [24, 8], [8, 24], [24, 24]
  ]
  for (const [x, z] of brazierSpots) {
    cylinder(x, 0.6, z, 0.35, 0.55, 1.2, STONE_DARK)
    sphere(x, 1.55, z, 0.85, Color4.create(0.2, 0.05, 0.0, 1), EMBER, 2.6)
  }

  // Broken throne behind the boss (boss at z=6, throne at z~1).
  box(16, 0.5, 1.6, 3.4, 1.0, 1.6, STONE)
  box(16, 2.6, 1.0, 3.4, 4.2, 0.6, STONE)
  box(14.2, 1.4, 1.6, 0.5, 1.8, 1.6, STONE_DARK)
  box(17.8, 1.4, 1.6, 0.5, 1.8, 1.6, STONE_DARK)
  // Cracked crown piece on the throne back.
  box(16, 4.9, 1.0, 1.6, 0.35, 0.5, STONE_DARK, AMBER, 0.7, 0, 12)

  // Rubble.
  box(6, 0.3, 12, 1.4, 0.6, 1.0, STONE_DARK, undefined, 0, 25, 8)
  box(26, 0.25, 18, 1.1, 0.5, 1.3, STONE_DARK, undefined, 0, -40, -6)
  box(11, 0.2, 22, 0.9, 0.4, 0.9, STONE_DARK, undefined, 0, 70, 0)
  box(22, 0.35, 27, 1.6, 0.7, 1.0, STONE_DARK, undefined, 0, 15, 10)
  box(27, 0.2, 5, 0.8, 0.4, 0.8, STONE_DARK, undefined, 0, -15, 0)

  // Drifting ember particles (recycled in the ember system below).
  for (let i = 0; i < 22; i++) {
    const x = 2 + Math.random() * 28
    const z = 2 + Math.random() * 28
    const e = sphere(x, Math.random() * 6, z, 0.12, Color4.create(0.25, 0.08, 0.0, 1), EMBER, 2.2)
    embers.push({ entity: e, x, z, speed: 0.35 + Math.random() * 0.5, offset: Math.random() * 6 })
  }
  engine.addSystem(emberSystem)
}

let emberTime = 0

function emberSystem(dt: number) {
  emberTime += dt
  for (const ember of embers) {
    const t = Transform.getMutable(ember.entity)
    const y = (emberTime * ember.speed + ember.offset) % 6
    t.position = Vector3.create(ember.x + Math.sin(emberTime * 0.7 + ember.offset) * 0.4, y, ember.z)
  }
}
