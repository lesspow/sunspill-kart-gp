# sunspill-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/lesspow/sunspill-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/lesspow/sunspill-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**SUNSPILL KART GP — drift, boost & bubble-shield racing.** Eight karts, three circuits, one golden hour that never ends: line up on the grid under the gantry, launch on green, and fight seven named rivals through palms and harbour lights, midnight docks and dusk pine switchbacks. A complete kart racer in a hand-rolled pseudo-3D engine (no library, no build step, no network, no image or audio assets — every sprite is canvas paths, every sound is synthesised WebAudio).

**Racecraft:** drift through bends to charge a two-tier boost (blue, then orange super-boost), grab star boxes for position-weighted items — boost, triple boost, bubble shield, oil slick, homing comet, coin magnet — collect coins to raise your top speed, hit boost pads on corner exits, and mind the grass: off-road is slow, slicks spin you out, and rivals drop their own. The AI steers, dodges slicks, shields, boosts when chasing and defends with slicks, rubber-banded gently so the pack stays honest.

**Circuits:** **Sunspill Bay** (golden-hour coast, palms & grandstands), **Neon Harbour** (midnight docks, cranes, wet asphalt, city skyline), **Emberpine Ridge** (dusk pines, hard switchbacks). Three laps each, ~30-second laps, lap/best timing, live standings ticker, minimap with every kart, position, speed gauge, item slot, drift meter, countdown start lights, pause, three cameras, results with full standings and persistent bests.

Controls: ↑/W drive, ←→/AD or mouse steer, ↓/S brake, Shift/Space drift (release to boost), E or click use item, C camera, R reset to track, P pause, M mute, Enter start/restart.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html` in desktop Chrome. Hand in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=lesspow&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
