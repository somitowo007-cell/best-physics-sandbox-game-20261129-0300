[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/somitowo007-cell/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/somitowo007-cell/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Tinkerfall Yard — a physics sandbox

Build it. Stack it. Weld it. Drive it. Blow it up. Build it better.

Tinkerfall Yard is an original 2D physics sandbox that runs offline in desktop
Chrome from plain static files — no build step, no network, no library. A small
custom rigid-body engine (`game/src/physics.js`: circles + oriented boxes, SAT
contacts, sequential impulses, friction, restitution, sleeping, rod/rope/weld
joints, radial explosions) drives everything.

## What you can do

- **Build/spawn toolbar** — wood crates, planks, long beams, steel blocks,
  rubber balls, motor wheels, fixed ramps, TNT crates, balloons and barrels.
  Ghost preview with green/red validity, drag-paint placement, rotate with
  `R`/`Q`/`E` or the wheel, grid snap with `G`.
- **Tools** — Move (drag & throw, click TNT to light it), Weld, Rope, Pin,
  Blast, Erase (or right-click).
- **Vehicles** — weld motor wheels to a plank and drive with `A`/`D`.
- **One-click builds** — Tower, Bridge, Cart, Catapult (press `L` to launch),
  Castle with TNT inside.
- **Challenges beyond free play** — Tower (rest above the goal line), Bridge
  the pit (ball into the bucket), Demolition (gold targets off the pedestal),
  Cart to the flag.
- **Yard controls** — Moon/Earth/Jupiter/Zero-G gravity, slow-mo, pause,
  undo/redo (`Ctrl+Z`), save/load your build in the browser, procedural
  WebAudio thuds and booms (no sound files).

## Run it

Serve `game/` with any static server, e.g. `node serve.ts` from this repo,
then open http://localhost:8080. `main.ts` hands the entry in: it copies
`game/` and `screenshots/` to `/output` and writes `dossier.json` with the
vendored make.fun library (`MAKEFUN_OUTPUT_DIR` stands in for `/output`
locally).

## Source layout (one job per file)

- `game/src/config.js` — every tuning number, colour and the parts catalogue
- `game/src/physics.js` — the rigid-body engine (pure maths, Node-testable)
- `game/src/world.js` — yard state, presets, challenges, scoring, save/restore
- `game/src/render.js` — canvas drawing: materials, particles, challenge furniture
- `game/src/input.js` — keyboard + pointer, queued one-shot actions
- `game/src/audio.js` — procedural WebAudio sounds
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=build|motion|collapse|result`)
- `game/src/main.js` — boot, the fixed-step loop, DOM toolbar wiring

MIT licensed. Original idea, art, sounds and names.
