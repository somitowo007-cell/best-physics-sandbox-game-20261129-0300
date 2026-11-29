// The yard itself: bodies, joints, particles, presets, challenges and scoring.
// Physics lives in physics.js; drawing lives in render.js; this file owns the rules
// of the sandbox — what exists, what the player built, and whether a challenge is won.

import { FIELD, PARTS, PHYSICS } from './config.js';
import { applyExplosion, bodyTopY, createBody, makeJoint, stepPhysics, topmostY, wake } from './physics.js';

export const TOWER_LINE_Y = 218;      // tower challenge: rest above this line
export const PIT = { left: 520, right: 760, floorY: 700 };
export const BUCKET = { x: 1050, y: 560, w: 110, h: 88 };
export const FLAG = { x: 1120, y: FIELD.groundY };

export function createWorld() {
  const state = {
    bodies: [],
    joints: [],
    particles: [],
    challenge: 'free',
    gravity: 1500,
    timeScale: 1,
    paused: false,
    elapsed: 0,
    score: 0,
    stars: 0,
    won: false,
    winTimer: 0,
    message: '',
    messageTimer: 0,
    shake: 0,
    targetsTotal: 0,
    targetsDown: 0,
    towerBest: 0,
    cartBest: 0,
    launches: 0,
    booms: 0,
  };

  function say(text, seconds = 3.2) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function addBody(body) {
    if (state.bodies.length >= PHYSICS.maxBodies) {
      say('The yard is full — erase something first.');
      return null;
    }
    state.bodies.push(body);
    return body;
  }

  function groundBody(x, y, w, h, angle = 0) {
    return createBody({ shape: 'box', x, y, w, h, angle, isStatic: true, friction: 0.9, restitution: 0, material: 'ground', kind: 'ground' });
  }

  function baseYard() {
    state.bodies = [];
    state.joints = [];
    state.particles = [];
    // Floor, ceiling and side walls keep the chaos in the yard.
    addBody(groundBody(FIELD.width / 2, FIELD.groundY + 30, FIELD.width + 400, 60));
    addBody(groundBody(-30, FIELD.height / 2, 60, FIELD.height * 2));
    addBody(groundBody(FIELD.width + 30, FIELD.height / 2, 60, FIELD.height * 2));
    addBody(groundBody(FIELD.width / 2, -80, FIELD.width + 400, 60));
  }

  function spawnPart(kind, x, y, angle = 0, extra = {}) {
    const spec = PARTS[kind];
    if (!spec) return null;
    const body = createBody({
      kind,
      shape: spec.shape,
      w: spec.w, h: spec.h, r: spec.r,
      x, y, angle: spec.angle !== undefined && angle === 0 ? spec.angle : angle,
      density: spec.density,
      friction: spec.friction,
      restitution: spec.restitution,
      material: spec.material,
      motor: spec.motor,
      explosive: spec.explosive,
      buoyancy: spec.buoyancy,
      pinned: !!spec.fixed,
      ...extra,
    });
    return addBody(body);
  }

  function weld(a, b) {
    // Bolt at the midpoint between centres, expressed in each body's local frame.
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const toLocal = (body) => {
      const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
      const dx = mx - body.x, dy = my - body.y;
      return [dx * c - dy * s, dx * s + dy * c];
    };
    const [ax, ay] = toLocal(a);
    const [bx, by] = toLocal(b);
    const joint = makeJoint('weld', a, b, ax, ay, bx, by);
    state.joints.push(joint);
    wake(a); wake(b);
    burst(mx, my, 8, '#ffd94d', 120);
    return joint;
  }

  function rope(a, b) {
    const joint = makeJoint('rope', a, b, 0, 0, 0, 0);
    joint.rest = Math.max(40, joint.rest);
    state.joints.push(joint);
    return joint;
  }

  function removeBody(body) {
    state.bodies = state.bodies.filter((b) => b !== body);
    state.joints = state.joints.filter((j) => j.a !== body && j.b !== body);
  }

  function burst(x, y, count, color, speed = 220, life = 0.6, size = 4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: life * (0.6 + Math.random() * 0.7), age: 0,
        color, size: size * (0.6 + Math.random() * 0.9),
      });
    }
    if (state.particles.length > 700) state.particles.splice(0, state.particles.length - 700);
  }

  function dust(x, y, count, strength) {
    for (let i = 0; i < count; i++) {
      state.particles.push({
        x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 50,
        life: 0.5 + Math.random() * 0.5, age: 0,
        color: 'rgba(214,196,160,0.75)', size: 5 + Math.random() * 7 * Math.min(1, strength / 500),
      });
    }
  }

  function explode(x, y, radius = 210, power = 26) {
    applyExplosion(state.bodies, x, y, radius, power);
    state.shake = Math.min(22, state.shake + 13);
    state.booms += 1;
    burst(x, y, 42, '#ff9a3d', 460, 0.7, 6);
    burst(x, y, 26, '#ffd94d', 300, 0.5, 5);
    burst(x, y, 18, '#5a5a5a', 150, 1.1, 8);
    return { type: 'explosion', x, y };
  }

  function lightFuse(body) {
    if (body.explosive && body.fuse < 0) {
      body.fuse = 0.9;
      wake(body);
      say('Fuse lit…');
      return true;
    }
    return false;
  }

  // ---- Preset builds: one click, a finished construction to play with or improve ----

  function presetTower() {
    const cx = 340, base = FIELD.groundY;
    for (let row = 0; row < 5; row++) {
      const y = base - 26 - row * 53;
      spawnPart('crate', cx - 27, y);
      spawnPart('crate', cx + 27, y);
    }
    spawnPart('plank', cx, base - 26 - 5 * 53 - 4);
    spawnPart('ball', cx, base - 26 - 5 * 53 - 38);
    say('Tower built. Now knock it down, or stack it higher.');
  }

  function presetBridge() {
    const y = FIELD.groundY - 60;
    spawnPart('beam', 640, y);
    spawnPart('crate', 545, y + 36);
    spawnPart('crate', 735, y + 36);
    say('Bridge laid over the pit. Roll the ball across!');
  }

  function presetCart() {
    const x = 300, y = FIELD.groundY - 90;
    const deck = spawnPart('plank', x, y);
    const w1 = spawnPart('wheel', x - 52, y + 34);
    const w2 = spawnPart('wheel', x + 52, y + 34);
    const cargo = spawnPart('crate', x, y - 36);
    weld(deck, w1); weld(deck, w2); weld(deck, cargo);
    say('Cart built! Drive with A / D (or ← / →).');
  }

  function presetCatapult() {
    const x = 240, base = FIELD.groundY;
    const frame = spawnPart('crate', x, base - 26, 0, { pinned: true });
    const arm = spawnPart('beam', x + 30, base - 86, -0.5);
    const weight = spawnPart('steel', x - 52, base - 120);
    weld(arm, weight);
    rope(frame, arm);
    spawnPart('ball', x + 118, base - 130, 0, { goalBall: true });
    say('Catapult ready. Press L or the Launch button!');
  }

  function presetCastle() {
    const base = FIELD.groundY;
    for (const cx of [820, 980]) {
      for (let row = 0; row < 4; row++) spawnPart('crate', cx, base - 26 - row * 53);
    }
    spawnPart('beam', 900, base - 26 - 4 * 53 - 6);
    spawnPart('tnt', 900, base - 26);
    spawnPart('barrel', 900, base - 96);
    say('Castle built — TNT in the middle. You know what to do.');
  }

  const PRESETS = { tower: presetTower, bridge: presetBridge, cart: presetCart, catapult: presetCatapult, castle: presetCastle };

  // ---- Challenges ----

  function setupChallenge(id) {
    state.challenge = id;
    state.won = false;
    state.winTimer = 0;
    state.score = 0;
    state.stars = 0;
    state.targetsTotal = 0;
    state.targetsDown = 0;
    state.towerBest = 0;
    state.cartBest = 0;
    baseYard();

    if (id === 'tower') {
      spawnPart('crate', 300, FIELD.groundY - 26);
      spawnPart('crate', 360, FIELD.groundY - 26);
      spawnPart('plank', 330, FIELD.groundY - 62);
      say('Tower challenge: rest something above the dashed line for 2 s.');
    } else if (id === 'bridge') {
      // Replace the flat floor with two platforms and a pit between them.
      state.bodies = state.bodies.filter((b) => !(b.kind === 'ground' && b.y > FIELD.groundY));
      addBody(groundBody(PIT.left / 2, FIELD.groundY + 30, PIT.left + 200, 60));
      addBody(groundBody((PIT.right + FIELD.width) / 2, FIELD.groundY + 30, FIELD.width - PIT.right + 200, 60));
      addBody(groundBody((PIT.left + PIT.right) / 2, PIT.floorY + 30, PIT.right - PIT.left + 40, 60));
      spawnPart('ball', 180, FIELD.groundY - 40, 0, { goalBall: true });
      spawnPart('plank', 300, FIELD.groundY - 120);
      spawnPart('plank', 300, FIELD.groundY - 150);
      say('Bridge the pit, then get the red ball into the bucket on the right.');
    } else if (id === 'demolition') {
      const pedestal = spawnPart('crate', 950, FIELD.groundY - 26, 0, { pinned: true });
      pedestal.label = 'pedestal';
      spawnPart('crate', 950, FIELD.groundY - 79, 0, { pinned: true });
      const spots = [[950, FIELD.groundY - 132], [900, FIELD.groundY - 132], [1000, FIELD.groundY - 132], [950, FIELD.groundY - 185]];
      for (const [x, y] of spots) {
        const t = spawnPart('crate', x, y, 0, { target: true });
        t.material = 'gold';
      }
      state.targetsTotal = spots.length;
      presetCatapult();
      spawnPart('tnt', 520, FIELD.groundY - 26);
      say('Demolition: knock every gold crate off the pedestal!');
    } else if (id === 'vehicle') {
      const ramp = spawnPart('ramp', 260, FIELD.groundY - 70, -0.42, { pinned: true });
      ramp.kind = 'ramp';
      presetCart();
      say('Build a cart and drive it to the flag. A/D drives welded wheels.');
    } else {
      presetTower();
      presetCart();
      say('Free build. Spawn parts from the toolbar, weld, stack, explode.');
    }
  }

  function checkGoals(dt) {
    if (state.won) return;
    if (state.challenge === 'tower') {
      const top = topmostY(state.bodies);
      const height = Math.max(0, FIELD.groundY - top);
      state.towerBest = Math.max(state.towerBest, height);
      state.score = Math.round(state.towerBest);
      const resting = state.bodies.some((b) => b.invMass > 0 && bodyTopY(b) < TOWER_LINE_Y && Math.hypot(b.vx, b.vy) < 26);
      if (resting) {
        state.winTimer += dt;
        if (state.winTimer >= 2) win(3);
      } else state.winTimer = Math.max(0, state.winTimer - dt);
    } else if (state.challenge === 'bridge') {
      const ball = state.bodies.find((b) => b.goalBall);
      if (ball && ball.x > BUCKET.x && ball.x < BUCKET.x + BUCKET.w && ball.y > BUCKET.y && ball.y < BUCKET.y + BUCKET.h) {
        state.score = 100;
        win(3);
      } else if (ball) {
        state.score = Math.round(Math.max(0, Math.min(99, (ball.x / BUCKET.x) * 100)));
      }
    } else if (state.challenge === 'demolition') {
      let down = 0;
      for (const b of state.bodies) {
        if (b.target && (b.y > FIELD.groundY - 60 || Math.abs(b.x - 950) > 170)) down += 1;
      }
      state.targetsDown = down;
      state.score = down * 25;
      if (down >= state.targetsTotal && state.targetsTotal > 0) win(3);
    } else if (state.challenge === 'vehicle') {
      let best = 0;
      for (const b of state.bodies) {
        if (b.invMass > 0 && b.y > FIELD.groundY - 190) best = Math.max(best, b.x);
      }
      state.cartBest = Math.max(state.cartBest, best);
      state.score = Math.round(state.cartBest);
      if (best >= FLAG.x - 30) win(3);
    }
  }

  function win(stars) {
    state.won = true;
    state.stars = stars;
    burst(FIELD.width / 2, 240, 90, '#ffd94d', 420, 1.1, 6);
    burst(FIELD.width / 2, 240, 60, '#53d769', 340, 1.0, 5);
    say('Challenge complete! ★★★  Try another, or keep building.', 5);
  }

  function launchCatapult() {
    // Find the lightest arm-like beam near a ball and fling it.
    let best = null, bestScore = -Infinity;
    for (const b of state.bodies) {
      if (b.kind !== 'beam' && b.kind !== 'plank') continue;
      const score = -b.y;
      if (score > bestScore) { bestScore = score; best = b; }
    }
    const ball = state.bodies.find((b) => b.goalBall) || state.bodies.find((b) => b.kind === 'ball');
    if (ball) {
      wake(ball);
      ball.vx += 620 + Math.random() * 120;
      ball.vy -= 560 + Math.random() * 90;
      ball.va += 6;
      state.launches += 1;
      burst(ball.x, ball.y, 14, '#ffffff', 180, 0.4, 4);
      say('Launched!');
      return true;
    }
    if (best) {
      wake(best);
      best.va -= 7;
      state.launches += 1;
      return true;
    }
    say('Nothing to launch — build a catapult first (preset button).');
    return false;
  }

  function step(dt, drag, drive) {
    const events = [];
    if (state.paused) return events;
    const scaled = dt * state.timeScale;
    state.elapsed += scaled;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 46);

    const impacts = stepPhysics(state.bodies, state.joints, scaled, state.gravity, drag, drive);
    for (const ev of impacts) {
      events.push(ev);
      dust(ev.x, ev.y, Math.min(8, 2 + ev.strength / 160), ev.strength);
      // Hard hits light TNT — demolition by accident is half the fun.
      for (const b of [ev.a, ev.b]) {
        if (b && b.explosive && ev.strength > 620) lightFuse(b);
      }
    }

    // Fuses and explosions.
    const gone = [];
    for (const b of state.bodies) {
      if (b.fuse >= 0) {
        b.fuse -= scaled;
        if (Math.random() < 0.7) burst(b.x + (Math.random() - 0.5) * 20, b.y - b.h / 2, 1, '#ffb03d', 70, 0.3, 3);
        if (b.fuse <= 0) {
          events.push(explode(b.x, b.y, 230, 30));
          gone.push(b);
        }
      }
    }
    for (const b of gone) removeBody(b);

    // Particles.
    for (const p of state.particles) {
      p.age += scaled;
      p.vy += 520 * scaled;
      p.x += p.vx * scaled;
      p.y += p.vy * scaled;
    }
    state.particles = state.particles.filter((p) => p.age < p.life);

    // Anything that somehow leaves the yard comes back to the middle, gently.
    for (const b of state.bodies) {
      if (b.invMass > 0 && (b.y > FIELD.height + 240 || b.x < -240 || b.x > FIELD.width + 240)) {
        b.x = FIELD.width / 2; b.y = 120; b.vx = 0; b.vy = 0; b.va = 0; wake(b);
      }
    }

    checkGoals(scaled);
    return events;
  }

  function snapshot() {
    // Joint endpoints are recorded as indices into the non-ground body list below,
    // so restore() can rebuild the exact same welds and ropes.
    const dynamic = state.bodies.filter((b) => b.kind !== 'ground');
    return JSON.stringify({
      challenge: state.challenge,
      bodies: dynamic.map((b) => ({
        kind: b.kind, shape: b.shape, x: b.x, y: b.y, angle: b.angle, vx: b.vx, vy: b.vy, va: b.va,
        w: b.w, h: b.h, r: b.r, pinned: b.pinned, target: b.target, goalBall: b.goalBall, material: b.material,
      })),
      joints: state.joints
        .map((j) => ({
          type: j.type,
          a: dynamic.indexOf(j.a), b: dynamic.indexOf(j.b),
          ax: j.ax, ay: j.ay, bx: j.bx, by: j.by, rest: j.rest, angleDiff: j.angleDiff,
        }))
        .filter((j) => j.a >= 0 && j.b >= 0),
      score: state.score,
    });
  }

  function restore(json) {
    try {
      const data = JSON.parse(json);
      setupChallenge(data.challenge || 'free');
      // Drop the challenge's own dynamic bodies, keep only its ground pieces.
      state.bodies = state.bodies.filter((b) => b.kind === 'ground');
      state.joints = [];
      const spawned = [];
      for (const spec of data.bodies) {
        const body = spawnPart(spec.kind, spec.x, spec.y, spec.angle, {
          vx: spec.vx, vy: spec.vy, va: spec.va, pinned: spec.pinned, target: spec.target, goalBall: spec.goalBall,
        });
        if (body) { body.material = spec.material || body.material; spawned.push(body); }
      }
      for (const j of data.joints) {
        const a = spawned[j.a];
        const b = spawned[j.b];
        if (a && b && a !== b) {
          const joint = makeJoint(j.type, a, b, j.ax, j.ay, j.bx, j.by);
          joint.rest = j.rest; joint.angleDiff = j.angleDiff;
          state.joints.push(joint);
        }
      }
      say('Build restored.');
      return true;
    } catch {
      return false;
    }
  }

  setupChallenge('free');
  return {
    state, say, spawnPart, weld, rope, removeBody, explode, lightFuse,
    setupChallenge, launchCatapult, step, snapshot, restore,
    presets: PRESETS,
    addBody,
  };
}
