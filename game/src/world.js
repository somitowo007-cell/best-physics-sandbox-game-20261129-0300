// Tinkerfall Yard — yard state, presets, challenges, scoring, save/restore (v2).
import { W, H, GROUND_Y, PARTS, GRAVITIES } from './config.js';
import { makeBody, syncTrig, makeWeld, makeRope, makePin, explode, wake } from './physics.js';

export function partById(id) { return PARTS.find((p) => p.id === id); }

export function makeWorld() {
  const world = {
    bodies: [], joints: [], particles: [],
    gravity: 900, gravityId: 'earth',
    challenge: 'free', drive: 0, time: 0,
    won: false, stars: 0, catapult: null,
    pit: null, bucket: null, flag: null, goalLineY: null, pedestalY: null,
  };
  addStatics(world);
  return world;
}

function addStatics(world) {
  const ground = makeBody({ kind: 'ground', shape: 'box', x: W / 2, y: GROUND_Y + 40, w: W + 400, h: 80, density: 0, friction: 0.8, color: '#6aa84f' });
  const left = makeBody({ kind: 'wall', shape: 'box', x: -30, y: H / 2, w: 60, h: H * 2, density: 0, friction: 0.2, color: '#000' });
  const right = makeBody({ kind: 'wall', shape: 'box', x: W + 30, y: H / 2, w: 60, h: H * 2, density: 0, friction: 0.2, color: '#000' });
  const ceil = makeBody({ kind: 'wall', shape: 'box', x: W / 2, y: -30, w: W + 400, h: 60, density: 0, friction: 0.2, color: '#000' });
  world.bodies.push(ground, left, right, ceil);
}

export function spawnPart(world, partId, x, y, angle) {
  const p = partById(partId);
  if (!p) return null;
  const b = makeBody({
    kind: partId, shape: p.shape, x, y, angle: angle === undefined ? (p.angle || 0) : angle,
    w: p.w, h: p.h, r: p.r, density: p.density, friction: p.friction, rest: p.rest,
    color: p.color, motor: p.motor, tnt: p.tnt, balloon: p.balloon, fixed: p.fixed,
  });
  syncTrig(b);
  world.bodies.push(b);
  return b;
}

export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.kind === 'ground' || b.kind === 'wall');
  world.joints = []; world.particles = []; world.catapult = null;
  world.pit = null; world.bucket = null; world.flag = null; world.goalLineY = null; world.pedestalY = null;
  world.won = false; world.stars = 0;
}

export function setGravity(world, id) {
  const g = GRAVITIES.find((v) => v.id === id);
  if (g) { world.gravity = g.g; world.gravityId = id; }
  for (const b of world.bodies) wake(b);
}

function weldPair(world, a, b) { const j = makeWeld(a, b); world.joints.push(j); return j; }

// ---- presets ----
export function buildPreset(world, id) {
  clearDynamic(world);
  const gy = GROUND_Y;
  if (id === 'tower') {
    for (let i = 0; i < 6; i++) spawnPart(world, 'crate', 640, gy - 22 - i * 45, 0);
    spawnPart(world, 'ball', 640, gy - 22 - 6 * 45 - 22, 0);
  } else if (id === 'bridge') {
    spawnPart(world, 'steel', 420, gy - 26, 0);
    spawnPart(world, 'steel', 860, gy - 26, 0);
    spawnPart(world, 'beam', 640, gy - 62, 0);
    spawnPart(world, 'ball', 300, gy - 22, 0);
    world.pit = { x0: 470, x1: 810 };
    world.bucket = { x: 980, y: gy - 30, w: 90, h: 60 };
  } else if (id === 'cart') {
    const plank = spawnPart(world, 'plank', 300, gy - 60, 0);
    const w1 = spawnPart(world, 'wheel', 245, gy - 26, 0);
    const w2 = spawnPart(world, 'wheel', 355, gy - 26, 0);
    weldPair(world, plank, w1); weldPair(world, plank, w2);
    spawnPart(world, 'crate', 300, gy - 60 - 9 - 22, 0);
    world.flag = { x: 1050, y: gy };
  } else if (id === 'catapult') {
    const base = spawnPart(world, 'plank', 300, gy - 40, 0);
    const arm = spawnPart(world, 'beam', 300, gy - 90, -0.5);
    const pin = makePin(arm, 300, gy - 90);
    world.joints.push(pin);
    const ball = spawnPart(world, 'ball', 190, gy - 150, 0);
    world.catapult = { arm, ball, pin };
  } else if (id === 'castle') {
    for (const x of [520, 760]) {
      for (let i = 0; i < 4; i++) spawnPart(world, 'crate', x, gy - 22 - i * 45, 0);
    }
    spawnPart(world, 'beam', 640, gy - 22 - 4 * 45 - 10, 0);
    spawnPart(world, 'tnt', 640, gy - 23, 0);
    spawnPart(world, 'barrel', 640, gy - 29 - 46, 0);
  }
}

export function launchCatapult(world) {
  if (!world.catapult) return false;
  const { arm, ball } = world.catapult;
  wake(arm); wake(ball);
  arm.av = -9;
  ball.vx = 520; ball.vy = -620;
  return true;
}

// ---- challenges ----
export function setupChallenge(world, id) {
  clearDynamic(world);
  world.challenge = id;
  const gy = GROUND_Y;
  if (id === 'tower') {
    world.goalLineY = 320;
  } else if (id === 'bridge') {
    world.pit = { x0: 500, x1: 780 };
    world.bucket = { x: 1000, y: gy - 30, w: 90, h: 60 };
    spawnPart(world, 'ball', 240, gy - 22, 0);
  } else if (id === 'demolition') {
    world.pedestalY = gy - 120;
    const ped = makeBody({ kind: 'pedestal', shape: 'box', x: 900, y: gy - 60, w: 200, h: 120, density: 0, friction: 0.6, color: '#8a7a5c' });
    syncTrig(ped); world.bodies.push(ped);
    for (const x of [845, 900, 955]) {
      const t = spawnPart(world, 'crate', x, gy - 120 - 22, 0);
      t.gold = true; t.color = '#ffd94d';
    }
  } else if (id === 'cart') {
    world.flag = { x: 1050, y: gy };
    spawnPart(world, 'plank', 300, gy - 60, 0);
    spawnPart(world, 'wheel', 245, gy - 26, 0);
    spawnPart(world, 'wheel', 355, gy - 26, 0);
  }
}

export function checkChallenge(world) {
  if (world.won) return world.stars;
  const gy = GROUND_Y;
  if (world.challenge === 'tower' && world.goalLineY !== null) {
    for (const b of world.bodies) {
      if (b.invMass === 0) continue;
      const top = b.y - Math.max(b.h / 2, b.r);
      if (top < world.goalLineY && b.asleep) { world.won = true; world.stars = 3; }
    }
  } else if (world.challenge === 'bridge' && world.bucket) {
    for (const b of world.bodies) {
      if (b.kind === 'ball' && Math.abs(b.x - world.bucket.x) < world.bucket.w / 2 && Math.abs(b.y - world.bucket.y) < 60) {
        world.won = true; world.stars = 3;
      }
    }
  } else if (world.challenge === 'demolition') {
    const golds = world.bodies.filter((b) => b.gold);
    if (golds.length && golds.every((b) => b.y > gy - 60)) { world.won = true; world.stars = 3; }
  } else if (world.challenge === 'cart' && world.flag) {
    for (const b of world.bodies) {
      if (b.motor && b.x > world.flag.x - 40) { world.won = true; world.stars = 3; }
    }
  }
  return world.stars;
}

export function blast(world, x, y) {
  const hit = explode(world.bodies, x, y, 190, 900);
  spawnParticles(world, x, y, 26);
  return hit;
}

export function lightTNT(world, b) {
  if (b.tnt && b.fuse < 0) { b.fuse = 0.9; return true; }
  return false;
}

export function updateFuses(world, dt, onBoom) {
  for (const b of [...world.bodies]) {
    if (b.tnt && b.fuse >= 0) {
      b.fuse -= dt;
      if (b.fuse <= 0) {
        world.bodies = world.bodies.filter((o) => o !== b);
        world.joints = world.joints.filter((j) => j.a !== b && j.b !== b);
        blast(world, b.x, b.y);
        if (onBoom) onBoom(b.x, b.y);
      }
    }
  }
}

export function spawnParticles(world, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 260;
    world.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.5 + Math.random() * 0.6, t: 0, color: Math.random() < 0.5 ? '#ffb347' : '#e5534b' });
  }
}

export function updateParticles(world, dt) {
  for (const p of world.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; }
  world.particles = world.particles.filter((p) => p.t < p.life);
}

// ---- snapshot / restore (undo, save/load) ----
export function snapshot(world) {
  const bodyIndex = new Map(world.bodies.map((b, i) => [b, i]));
  return JSON.stringify({
    gravityId: world.gravityId, challenge: world.challenge, won: world.won, stars: world.stars,
    pit: world.pit, bucket: world.bucket, flag: world.flag, goalLineY: world.goalLineY, pedestalY: world.pedestalY,
    bodies: world.bodies.filter((b) => b.kind !== 'ground' && b.kind !== 'wall').map((b) => ({
      kind: b.kind, shape: b.shape, x: b.x, y: b.y, vx: b.vx, vy: b.vy, angle: b.angle, av: b.av,
      w: b.w, h: b.h, r: b.r, color: b.color, gold: b.gold,
    })),
    joints: world.joints.map((j) => ({
      type: j.type, a: bodyIndex.get(j.a), b: j.b ? bodyIndex.get(j.b) : -1,
      ax: j.ax, ay: j.ay, bx: j.bx, by: j.by, wx: j.wx, wy: j.wy, rest: j.rest, relAngle: j.relAngle,
      aKind: j.a.kind, bKind: j.b ? j.b.kind : null,
    })),
  });
}

export function restore(world, json) {
  let data;
  try { data = JSON.parse(json); } catch { return false; }
  clearDynamic(world);
  world.challenge = data.challenge || 'free';
  world.won = !!data.won; world.stars = data.stars || 0;
  world.pit = data.pit || null; world.bucket = data.bucket || null; world.flag = data.flag || null;
  world.goalLineY = data.goalLineY === undefined ? null : data.goalLineY;
  world.pedestalY = data.pedestalY === undefined ? null : data.pedestalY;
  if (data.gravityId) setGravity(world, data.gravityId);
  const made = [];
  // statics occupy first 4 slots in a fresh world; snapshot indices counted all bodies
  const offset = 4;
  for (const s of data.bodies || []) {
    const p = partById(s.kind);
    let b;
    if (s.kind === 'pedestal') {
      b = makeBody({ kind: 'pedestal', shape: 'box', x: s.x, y: s.y, w: s.w, h: s.h, density: 0, friction: 0.6, color: s.color });
    } else if (p) {
      b = spawnPart(world, s.kind, s.x, s.y, s.angle);
    } else continue;
    b.vx = s.vx || 0; b.vy = s.vy || 0; b.av = s.av || 0; b.angle = s.angle || 0;
    if (s.gold) { b.gold = true; b.color = '#ffd94d'; }
    syncTrig(b);
    made.push(b);
  }
  for (const j of data.joints || []) {
    const a = made[j.a - offset], b = j.b >= 0 ? made[j.b - offset] : null;
    if (!a) continue;
    if (j.type === 'pin') world.joints.push({ type: 'pin', a, b: null, ax: j.ax, ay: j.ay, wx: j.wx, wy: j.wy });
    else if (b) world.joints.push({ type: j.type, a, b, ax: j.ax, ay: j.ay, bx: j.bx, by: j.by, rest: j.rest, relAngle: j.relAngle });
  }
  return true;
}
