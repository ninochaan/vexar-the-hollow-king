import {} from '@dcl/sdk/math'
import { engine } from '@dcl/sdk/ecs'

import { buildArena } from './arena'
import { buildBoss, bossSystem } from './boss'
import { initCombat, combatSystem } from './combat'
import { initSfx } from './sfx'
import { setupUi } from './ui'

export function main() {
  initSfx()
  buildArena()
  const rig = buildBoss()
  initCombat(rig)

  engine.addSystem(bossSystem)
  engine.addSystem(combatSystem)

  setupUi()
}
