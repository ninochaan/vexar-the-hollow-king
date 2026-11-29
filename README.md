# Vexar, the Hollow King

A ~5-minute boss fight built with the Decentraland SDK7, made for the
**GAME OVER 2026** game jam. Everything — the boss, the arena, the effects —
is built from SDK7 primitives. No external 3D models.

A fallen ember-king haunts a ruined throne arena. You have 5 hearts and one
weapon: your click.

## How to play

- **Click Vexar** (his torso, head, shoulders or arms) to strike for 1 damage.
  He has 40 HP across three phases.
- **The ember core**: every so often the glowing core on his chest is
  **EXPOSED** for 4 seconds. Click it then for **3 damage** and a stagger.
- **Phase 1** — Ember Volleys: bursts of fireballs aimed where you stand.
- **Phase 2** — adds Ground Slam: red circles telegraph where the ground
  erupts. One always lands on your position. Step out within 1.2 seconds.
- **Phase 3** — enrage: faster volleys, plus wisps that drift toward you.
  Click wisps to destroy them; sometimes they drop a heart (+1 HP).
- Each new phase also restores 1 heart. Lose all 5 hearts and it's game over.
- Score rewards a fast clear, landed strikes, accuracy, and wisp kills.

## Run it locally

```bash
npm install
npm run start     # preview in the Decentraland client / browser
npm run build     # type-check + bundle
```

## Deploy to a Decentraland World

1. Put your World name in `scene.json`:
   `"worldConfiguration": { "name": "yourname.dcl.eth" }`
2. Deploy to the Worlds content server:

```bash
npm run deploy -- --target-content https://worlds-content-server.decentraland.org
```

The deploy asks you to sign with the wallet that owns the NAME.

## Project layout

- `src/index.ts` — entry point: builds the world, registers systems and UI.
- `src/arena.ts` — the ruined throne arena (floor, rune circle, pillars,
  braziers, throne, rubble, drifting embers).
- `src/boss.ts` — Vexar himself: multi-part primitive boss, bob/aim
  animation, orbiting embers, core exposure visuals, hit flash.
- `src/combat.ts` — the fight state machine: volleys, slams, wisps, heart
  pickups, damage numbers, phase changes, win/lose.
- `src/state.ts` — one shared mutable game-state object.
- `src/logic.ts` — pure tuning + scoring functions (no SDK imports;
  unit-testable in plain Node).
- `src/sfx.ts` — sound effects (tiny generated MP3s in `sounds/`).
- `src/ui.tsx` — react-ecs HUD and start / win / lose screens.

## Credits

Designed and built by **moist**, with AI-assisted development (explicitly
allowed by the jam rules). Sound effects generated with ffmpeg.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
