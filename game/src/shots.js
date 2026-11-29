// Tinkerfall Yard — deterministic screenshot scenes for ?shot= (v2).
// shots.json maps: build -> 1-build-toolbar, motion -> 2-parts-in-motion,
// collapse -> 3-collapse, result -> 4-construction-result.
import { GROUND_Y } from './config.js';
import { spawnPart, buildPreset, setupChallenge, blast } from './world.js';
import { stepWorld, makeWeld } from './physics.js';

function settle(world, seconds) {
  const n = Math.floor(seconds * 60);
  for (let i = 0; i < n; i++) stepWorld(world, 1 / 60);
}

export function stageShot(world, name) {
  const gy = GROUND_Y;
  if (name === 'build') {
    buildPreset(world, 'tower');
    const plank = spawnPart(world, 'plank', 300, gy - 60, 0);
    const w1 = spawnPart(world, 'wheel', 245, gy - 26, 0);
    const w2 = spawnPart(world, 'wheel', 355, gy - 26, 0);
    world.joints.push(makeWeld(plank, w1), makeWeld(plank, w2));
    settle(world, 1.2);
  } else if (name === 'motion') {
    buildPreset(world, 'catapult');
    settle(world, 0.5);
    const ball = world.catapult.ball;
    ball.x = 560; ball.y = 240; ball.vx = 420; ball.vy = -180;
    spawnPart(world, 'crate', 820, 300, 0.6);
    spawnPart(world, 'barrel', 920, 380, -0.4);
    settle(world, 0.25);
  } else if (name === 'collapse') {
    buildPreset(world, 'castle');
    settle(world, 1);
    blast(world, 640, gy - 60);
    settle(world, 0.45);
  } else if (name === 'result') {
    setupChallenge(world, 'bridge');
    spawnPart(world, 'beam', 640, gy - 12, 0);
    const ball = world.bodies.find((b) => b.kind === 'ball');
    if (ball && world.bucket) { ball.x = world.bucket.x; ball.y = world.bucket.y - 10; ball.vx = 0; ball.vy = 0; }
    spawnPart(world, 'crate', 180, gy - 22, 0);
    spawnPart(world, 'crate', 180, gy - 67, 0);
    settle(world, 1.2);
    world.won = true; world.stars = 3;
  }
  return world;
}
