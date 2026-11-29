// The screenshot scenes behind ?shot=build|motion|collapse|result. Each one stages
// real bodies in the real world and steps the real physics forward, so the frame is
// what play actually looks like:
//   build    — toolbar work: a half-built tower, a plank ghost about to be placed
//   motion   — built parts in motion: catapult ball mid-flight, balls bouncing
//   collapse — a tower mid-collapse with a TNT blast throwing crates
//   result   — the finished construction: bridge + ball in bucket, cart at the flag

import { FIELD, STEP } from './config.js';

export function stageShot(name, world) {
  const { state } = world;
  const base = FIELD.groundY;

  if (name === 'motion') {
    world.setupChallenge('free');
    world.presets.catapult();
    const ball = state.bodies.find((b) => b.goalBall) || state.bodies.find((b) => b.kind === 'ball');
    if (ball) { ball.x = 560; ball.y = 210; ball.vx = 540; ball.vy = -260; ball.va = 7; }
    world.spawnPart('ball', 820, 160, 0, { vx: -160, vy: 40 });
    world.spawnPart('crate', 880, 240, 0.5, { vx: 120, va: 2.4 });
    world.spawnPart('plank', 760, 320, -0.7, { vx: 80, va: -3 });
    for (let i = 0; i < 26; i++) world.step(STEP, null, 0);
    state.message = 'Catapult away! Parts in motion.';
    state.messageTimer = 99;
    return { ghost: null };
  }

  if (name === 'collapse') {
    world.setupChallenge('free');
    world.presets.castle();
    world.presets.tower();
    for (let i = 0; i < 90; i++) world.step(STEP, null, 0);
    const tnt = state.bodies.find((b) => b.kind === 'tnt');
    if (tnt) world.explode(tnt.x, tnt.y, 260, 34);
    // Shove the tower sideways so it is caught mid-topple.
    for (const b of state.bodies) {
      if (b.kind === 'crate' && b.x < 460 && b.y < base - 120) { b.vx += 210; b.va += 1.6; }
    }
    for (let i = 0; i < 14; i++) world.step(STEP, null, 0);
    state.message = 'Demolition! The castle comes down.';
    state.messageTimer = 99;
    return { ghost: null };
  }

  if (name === 'result') {
    world.setupChallenge('bridge');
    world.presets.bridge();
    world.presets.cart();
    const ball = state.bodies.find((b) => b.goalBall);
    if (ball) { ball.x = 1105; ball.y = 610; ball.vx = 0; ball.vy = 0; }
    for (let i = 0; i < 120; i++) world.step(STEP, null, 0);
    state.won = true;
    state.stars = 3;
    state.score = 100;
    state.message = 'Challenge complete! ★★★  Bridge held, ball in the bucket.';
    state.messageTimer = 99;
    return { ghost: null };
  }

  // build (default): a tower half stacked, cart beside it, plank ghost in hand.
  world.setupChallenge('tower');
  world.presets.tower();
  world.presets.cart();
  for (let i = 0; i < 110; i++) world.step(STEP, null, 0);
  state.message = 'Placing a plank — R rotates, G snaps to grid.';
  state.messageTimer = 99;
  const ghost = {
    kind: 'plank', material: 'wood', shape: 'box', w: 150, h: 18, r: 0,
    x: 470, y: 300, angle: -0.18, hitFlash: 0, fuse: -1, pinned: false,
  };
  return { ghost, ghostOk: true };
}
