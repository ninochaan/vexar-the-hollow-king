import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Button, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { G } from './state'
import { startFight } from './combat'
import { BOSS_MAX_HP, PLAYER_MAX_HP, accuracyPct, formatTime } from './logic'

// All screens read the shared game state G; react-ecs re-renders every
// frame, so bars, hearts and banners stay live without extra plumbing.

const PANEL_BG = Color4.create(0.05, 0.05, 0.08, 0.92)
const BAR_BG = Color4.create(0.08, 0.08, 0.1, 0.85)
const BAR_FILL = Color4.create(0.85, 0.27, 0.05, 1)
const GOLD = Color4.create(1, 0.72, 0.2, 1)
const WHITE = Color4.create(0.92, 0.9, 0.88, 1)
const HEART = Color4.create(1, 0.28, 0.34, 1)

export function setupUi() {
  ReactEcsRenderer.setUiRenderer(uiComponent)
}

function heartsText() {
  const full = '♥'.repeat(Math.max(0, G.playerHp))
  const empty = '♡'.repeat(Math.max(0, PLAYER_MAX_HP - G.playerHp))
  return `${full}${empty}  ${G.playerHp}/${PLAYER_MAX_HP}`
}

const uiComponent = () => (
  <UiEntity uiTransform={{ width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center' }}>
    {G.phase === 'fighting' ? hud() : <UiEntity uiTransform={{ width: 0, height: 0 }} />}
    {G.phase === 'idle' ? startScreen() : <UiEntity uiTransform={{ width: 0, height: 0 }} />}
    {G.phase === 'won' ? winScreen() : <UiEntity uiTransform={{ width: 0, height: 0 }} />}
    {G.phase === 'lost' ? loseScreen() : <UiEntity uiTransform={{ width: 0, height: 0 }} />}
  </UiEntity>
)

function hud() {
  const barWidth = Math.max(0, Math.round((G.bossHp / BOSS_MAX_HP) * 436))
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center' }}>
      <UiEntity
        uiTransform={{ width: '100%', height: 40, flexDirection: 'row', justifyContent: 'space-between', margin: '10px 24px 0px 24px' }}
      >
        <Label value={heartsText()} fontSize={24} color={HEART} uiTransform={{ width: 220, height: 36 }} />
        <Label value={formatTime(G.elapsed)} fontSize={22} color={WHITE} uiTransform={{ width: 120, height: 36 }} />
      </UiEntity>
      <Label value="VEXAR, THE HOLLOW KING" fontSize={20} color={GOLD} uiTransform={{ width: 440, height: 28, margin: '6px 0 2px 0' }} />
      <UiEntity uiTransform={{ width: 440, height: 24, padding: 2 }} uiBackground={{ color: BAR_BG }}>
        <UiEntity uiTransform={{ width: barWidth, height: 20 }} uiBackground={{ color: BAR_FILL }} />
      </UiEntity>
      <Label
        value={`HP ${G.bossHp}/${BOSS_MAX_HP} — Phase ${G.stage === 1 ? 'I' : G.stage === 2 ? 'II' : 'III'}`}
        fontSize={15}
        color={WHITE}
        uiTransform={{ width: 440, height: 24, margin: '2px 0 0 0' }}
      />
      {G.bannerTime > 0 ? (
        <Label value={G.banner} fontSize={32} color={GOLD} uiTransform={{ width: 700, height: 44, margin: '56px 0 0 0' }} />
      ) : (
        <UiEntity uiTransform={{ width: 0, height: 0 }} />
      )}
      <UiEntity uiTransform={{ width: '100%', height: 330 }} />
      <UiEntity uiTransform={{ padding: 8 }} uiBackground={{ color: BAR_BG }}>
        <Label value={G.hint} fontSize={18} color={WHITE} uiTransform={{ width: 640, height: 28 }} />
      </UiEntity>
    </UiEntity>
  )
}

function panel(children: ReactEcs.JSX.Element[]) {
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
    >
      <UiEntity
        uiTransform={{ width: 560, flexDirection: 'column', alignItems: 'center', padding: 28 }}
        uiBackground={{ color: PANEL_BG }}
      >
        {children}
      </UiEntity>
    </UiEntity>
  )
}

function startScreen() {
  return panel([
    <Label value="VEXAR, THE HOLLOW KING" fontSize={32} color={GOLD} uiTransform={{ width: 500, height: 44 }} />,
    <Label
      value="A fallen ember-king haunts the ruined throne. Break his ember core and end the reign — if his volleys don't end you first."
      fontSize={16}
      color={WHITE}
      uiTransform={{ width: 500, height: 64 }}
    />,
    <Label
      value="CLICK Vexar to strike. When his chest core glows — CORE EXPOSED — click it for triple damage. Dodge the red circles. You have 5 hearts."
      fontSize={16}
      color={WHITE}
      uiTransform={{ width: 500, height: 64 }}
    />,
    <Button
      value="START FIGHT"
      variant="primary"
      fontSize={18}
      uiTransform={{ width: 220, height: 48, margin: '14px 0 0 0' }}
      onMouseDown={() => {
        startFight()
      }}
    />
  ])
}

function winScreen() {
  return panel([
    <Label value="THE HOLLOW KING FALLS" fontSize={32} color={GOLD} uiTransform={{ width: 500, height: 44 }} />,
    <Label value={`Clear time: ${formatTime(G.elapsed)}`} fontSize={19} color={WHITE} uiTransform={{ width: 500, height: 30 }} />,
    <Label
      value={`Accuracy: ${accuracyPct(G.hits, G.clicks)}%  (${G.hits}/${G.clicks} strikes)`}
      fontSize={19}
      color={WHITE}
      uiTransform={{ width: 500, height: 30 }}
    />,
    <Label value={`Wisps destroyed: ${G.wispKills}`} fontSize={19} color={WHITE} uiTransform={{ width: 500, height: 30 }} />,
    <Label value={`SCORE: ${G.score}`} fontSize={26} color={GOLD} uiTransform={{ width: 500, height: 38, margin: '8px 0 0 0' }} />,
    <Button
      value="PLAY AGAIN"
      variant="primary"
      fontSize={18}
      uiTransform={{ width: 220, height: 48, margin: '14px 0 0 0' }}
      onMouseDown={() => {
        startFight()
      }}
    />
  ])
}

function loseScreen() {
  return panel([
    <Label value="GAME OVER" fontSize={34} color={HEART} uiTransform={{ width: 500, height: 46 }} />,
    <Label
      value={`Vexar keeps his throne — for now. You survived ${formatTime(G.elapsed)} and left him at ${G.bossHp}/${BOSS_MAX_HP} HP.`}
      fontSize={17}
      color={WHITE}
      uiTransform={{ width: 500, height: 58 }}
    />,
    <Button
      value="TRY AGAIN"
      variant="primary"
      fontSize={18}
      uiTransform={{ width: 220, height: 48, margin: '14px 0 0 0' }}
      onMouseDown={() => {
        startFight()
      }}
    />
  ])
}
