// A small 2D rigid-body engine written for the yard: circles and oriented boxes,
// gravity, friction, restitution, sleeping, rod/rope/weld joints and explosions.
// No browser, no drawing — pure maths, so it can be smoke-tested in Node.
//
// Bodies carry position (centre), velocity, angle and spin. Contacts are found with
// SAT for box/box and closest-point for circle/box, then resolved with sequential
// impulses plus positional correction. That is enough for honest stacking, rolling,
// bridging and collapsing without an external engine.

import { PHYSICS } from './config.js';

let nextId = 1;

export function createBody(opts) {
  const shape = opts.shape || 'box';
  const w = opts.w || 40;
  const h = opts.h || 40;
  const r = opts.r || 20;
  const density = opts.density ?? 1;
  const area = shape === 'circle' ? Math.PI * r * r : w * h;
  const mass = Math.max(0.05, (area / 2500) * density);
  const inertia = shape === 'circle'
    ? 0.5 * mass * r * r
    : (mass * (w * w + h * h)) / 12;
  const isStatic = !!opts.isStatic;
  return {
    id: nextId++,
    kind: opts.kind || 'crate',
    material: opts.material || 'wood',
    shape,
    x: opts.x || 0,
    y: opts.y || 0,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    va: opts.va || 0,
    w, h, r,
    mass: isStatic ? Infinity : mass,
    invMass: isStatic ? 0 : 1 / mass,
    invI: isStatic ? 0 : 1 / Math.max(1, inertia),
    friction: opts.friction ?? 0.6,
    restitution: opts.restitution ?? 0.1,
    isStatic,
    pinned: !!opts.pinned,
    sleeping: false,
    sleepTimer: 0,
    buoyancy: opts.buoyancy ?? 1,
    motor: !!opts.motor,
    explosive: !!opts.explosive,
    fuse: -1,               // seconds left when lit, -1 = unlit
    target: !!opts.target,  // gold demolition target
    goalBall: !!opts.goalBall,
    label: opts.label || '',
    hitFlash: 0,
  };
}

export function wake(body) {
  body.sleeping = false;
  body.sleepTimer = 0;
}

function corners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  return [
    [b.x + (-hw) * c - (-hh) * s, b.y + (-hw) * s + (-hh) * c],
    [b.x + hw * c - (-hh) * s, b.y + hw * s + (-hh) * c],
    [b.x + hw * c - hh * s, b.y + hw * s + hh * c],
    [b.x + (-hw) * c - hh * s, b.y + (-hw) * s + hh * c],
  ];
}

function pointInBody(b, x, y) {
  const dx = x - b.x, dy = y - b.y;
  if (b.shape === 'circle') return dx * dx + dy * dy <= b.r * b.r;
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

export function pickBody(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (!b.isStatic && pointInBody(b, x, y)) return b;
  }
  return null;
}

/** Does a not-yet-placed part (centre x,y, angle) overlap anything solid? For the ghost preview. */
export function overlapsAny(bodies, ghost) {
  const probe = createBody({ ...ghost, isStatic: false });
  for (const b of bodies) {
    if (collide(probe, b)) return true;
  }
  return false;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  return { nx: dx / dist, ny: dy / dist, depth: min - dist, px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r };
}

function collideCircleBox(circle, box, flip) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const qx = Math.max(-hw, Math.min(hw, lx));
  const qy = Math.max(-hh, Math.min(hh, ly));
  const ddx = lx - qx, ddy = ly - qy;
  const dist2 = ddx * ddx + ddy * ddy;
  if (dist2 > circle.r * circle.r) return null;
  let nlx, nly, depth;
  if (dist2 > 1e-9) {
    const dist = Math.sqrt(dist2);
    nlx = ddx / dist; nly = ddy / dist; depth = circle.r - dist;
  } else {
    // Centre inside the box: push out along the shallower axis.
    const px = hw - Math.abs(lx), py = hh - Math.abs(ly);
    if (px < py) { nlx = lx >= 0 ? 1 : -1; nly = 0; depth = px + circle.r; }
    else { nlx = 0; nly = ly >= 0 ? 1 : -1; depth = py + circle.r; }
  }
  // Local normal points from box toward circle; world normal likewise.
  const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
  let nx = nlx * wc - nly * ws, ny = nlx * ws + nly * wc;
  const px = box.x + qx * wc - qy * ws, py = box.y + qx * ws + qy * wc;
  if (flip) { nx = -nx; ny = -ny; }
  return { nx, ny, depth, px, py };
}

function projectBox(b, ax, ay) {
  const cs = corners(b);
  let min = Infinity, max = -Infinity;
  for (const [x, y] of cs) {
    const d = x * ax + y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function collideBoxBox(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push([c, s], [-s, c]);
  }
  let best = null;
  for (const [ax, ay] of axes) {
    const [minA, maxA] = projectBox(a, ax, ay);
    const [minB, maxB] = projectBox(b, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (!best || overlap < best.depth) best = { nx: ax, ny: ay, depth: overlap };
  }
  // Point the normal from a to b.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * best.nx + dy * best.ny < 0) { best.nx = -best.nx; best.ny = -best.ny; }
  // Contact point: the average of every corner of either box that lies inside the
  // other. Averaging (instead of picking one corner) centres the impulse under a
  // stacked box, so towers rest instead of tipping themselves over.
  let px = (a.x + b.x) / 2, py = (a.y + b.y) / 2, count = 0, sx = 0, sy = 0;
  for (const [x, y] of corners(a)) if (pointInBody(b, x, y)) { sx += x; sy += y; count++; }
  for (const [x, y] of corners(b)) if (pointInBody(a, x, y)) { sx += x; sy += y; count++; }
  if (count > 0) { px = sx / count; py = sy / count; }
  best.px = px; best.py = py;
  return best;
}

export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = collideCircleBox(a, b, false); // normal box->circle, need a->b so flip
    if (!hit) return null;
    hit.nx = -hit.nx; hit.ny = -hit.ny;
    return hit;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a, false);
  return collideBoxBox(a, b);
}

function applyImpulse(b, ix, iy, px, py) {
  if (b.invMass === 0) return;
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  const rx = px - b.x, ry = py - b.y;
  b.va += (rx * iy - ry * ix) * b.invI;
  // Only a real shove wakes a sleeper: the small impulses that cancel gravity
  // every step must not reset the sleep timer of a resting body.
  if (b.sleeping && Math.hypot(ix, iy) > 55) wake(b);
  else if (!b.sleeping && Math.hypot(ix, iy) > 55) b.sleepTimer = 0;
}

function pointVelocity(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return [b.vx - b.va * ry, b.vy + b.va * rx];
}

function resolveContact(a, b, hit, events) {
  const { nx, ny, depth, px, py } = hit;
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;
  // Positional correction (split by inverse mass, slop forgiven).
  const corr = Math.max(0, depth - PHYSICS.slop) * PHYSICS.correction / invSum;
  a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
  b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;

  const [vax, vay] = pointVelocity(a, px, py);
  const [vbx, vby] = pointVelocity(b, px, py);
  const rvx = vbx - vax, rvy = vby - vay;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0 && depth < 2) return; // separating already
  // Restitution slop: slow contacts do not bounce, so resting stacks stay calm.
  const restitution = vn < -55 ? Math.min(a.restitution, b.restitution) : 0;
  const rax = px - a.x, ray = py - a.y, rbx = px - b.x, rby = py - b.y;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
  const effMass = invSum + ran * ran * a.invI + rbn * rbn * b.invI;
  const jn = -(1 + restitution) * vn / Math.max(1e-9, effMass);
  applyImpulse(a, -jn * nx, -jn * ny, px, py);
  applyImpulse(b, jn * nx, jn * ny, px, py);

  // Friction along the tangent, clamped by the normal impulse (Coulomb).
  const [wax, way] = pointVelocity(a, px, py);
  const [wbx, wby] = pointVelocity(b, px, py);
  const tx = -ny, ty = nx;
  const vt = (wbx - wax) * tx + (wby - way) * ty;
  const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
  const effT = invSum + rat * rat * a.invI + rbt * rbt * b.invI;
  let jt = -vt / Math.max(1e-9, effT);
  const mu = Math.sqrt(a.friction * b.friction);
  const maxF = Math.abs(jn) * mu;
  jt = Math.max(-maxF, Math.min(maxF, jt));
  applyImpulse(a, -jt * tx, -jt * ty, px, py);
  applyImpulse(b, jt * tx, jt * ty, px, py);

  const impact = Math.abs(jn);
  if (impact > 140) {
    a.hitFlash = Math.min(1, impact / 900);
    b.hitFlash = Math.min(1, impact / 900);
    if (events) events.push({ type: 'impact', x: px, y: py, strength: impact, a, b });
  }
}

function anchorWorld(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [b.x + lx * c - ly * s, b.y + lx * s + ly * c];
}

function solveJoint(joint) {
  const { a, b } = joint;
  if (a.invMass === 0 && b.invMass === 0) return;
  const [ax, ay] = anchorWorld(a, joint.ax, joint.ay);
  const [bx, by] = anchorWorld(b, joint.bx, joint.by);
  const dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy) || 1e-6;
  if (joint.type === 'rope' && dist <= joint.rest) return;
  const nx = dx / dist, ny = dy / dist;
  const err = dist - joint.rest;
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;
  const corr = err * 0.8 / invSum;
  a.x += nx * corr * a.invMass; a.y += ny * corr * a.invMass;
  b.x -= nx * corr * b.invMass; b.y -= ny * corr * b.invMass;
  // Kill relative velocity along the joint axis (keeps rods from stretching under load).
  const [vax, vay] = pointVelocity(a, ax, ay);
  const [vbx, vby] = pointVelocity(b, bx, by);
  const vn = (vbx - vax) * nx + (vby - vay) * ny;
  const j = -vn / invSum * 0.6;
  applyImpulse(a, -j * nx, -j * ny, ax, ay);
  applyImpulse(b, j * nx, j * ny, bx, by);
  if (joint.type === 'weld') {
    // Hold the welded angle difference with a soft angular spring.
    let diff = (b.angle - a.angle) - joint.angleDiff;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const spin = diff * 0.18 + (b.va - a.va) * 0.08;
    if (a.invI) a.va += spin * 0.5;
    if (b.invI) b.va -= spin * 0.5;
    if (Math.abs(diff) > 0.05) { wake(a); wake(b); }
  }
}

export function makeJoint(type, a, b, ax, ay, bx, by) {
  const [wax, way] = anchorWorld(a, ax, ay);
  const [wbx, wby] = anchorWorld(b, bx, by);
  return {
    type, a, b, ax, ay, bx, by,
    rest: Math.hypot(wbx - wax, wby - way),
    angleDiff: b.angle - a.angle,
  };
}

/** Radial blast: wakes everything nearby and throws it outward, spinning as it goes. */
export function applyExplosion(bodies, x, y, radius, power) {
  for (const b of bodies) {
    if (b.invMass === 0) continue;
    const dx = b.x - x, dy = b.y - y;
    const dist = Math.max(18, Math.hypot(dx, dy));
    if (dist > radius) continue;
    const fall = 1 - dist / radius;
    const force = power * fall * fall;
    b.vx += (dx / dist) * force * b.invMass * 60;
    // Blasts loft as well as shove: a strong upward bias reads true on screen.
    b.vy += (dy / dist) * force * b.invMass * 60 - force * b.invMass * 52;
    b.va += ((dx * 0.02) - (dy * 0.013)) * fall * (b.id % 2 ? 1 : -1) * 6;
    wake(b);
  }
}

/**
 * Advance every body one fixed step. `drag` is {body, x, y} while the player hauls a
 * part around (a stiff spring, so throws keep their velocity). `drive` is -1/0/1 for
 * motor wheels. Returns impact events for sound and particles.
 */
export function stepPhysics(bodies, joints, dt, gravity, drag, drive) {
  const events = [];
  for (const b of bodies) {
    if (b.invMass === 0 || b.pinned) continue;
    if (b.motor && drive !== 0) wake(b); // pressing drive wakes a sleeping cart
    if (b.sleeping) continue;
    b.vy += gravity * b.buoyancy * dt;
    if (b.buoyancy < 0) b.vy = Math.max(b.vy, -260); // balloons rise gently, not rockets
    b.vx *= 0.999;
    b.va *= 0.995;
    if (b.motor && drive !== 0) {
      const target = drive * 9;
      b.va += (target - b.va) * Math.min(1, dt * 7);
    }
  }

  if (drag && drag.body && drag.body.invMass > 0 && !drag.body.pinned) {
    const b = drag.body;
    wake(b);
    const k = 260 * b.mass;
    const fx = (drag.x - b.x) * k - b.vx * b.mass * 9;
    const fy = (drag.y - b.y) * k - b.vy * b.mass * 9;
    b.vx += (fx / b.mass) * dt;
    b.vy += (fy / b.mass) * dt;
    b.va *= 0.92;
  }

  for (const b of bodies) {
    if (b.invMass === 0 || b.pinned || b.sleeping) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.va * dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 3);
  }

  for (let iter = 0; iter < PHYSICS.iterations; iter++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        if (a.sleeping && b.sleeping) continue;
        // Broad phase: bounding circles.
        const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        const hit = collide(a, b);
        if (hit) {
          if (a.sleeping && (Math.abs(b.vx) + Math.abs(b.vy) > 30)) wake(a);
          if (b.sleeping && (Math.abs(a.vx) + Math.abs(a.vy) > 30)) wake(b);
          resolveContact(a, b, hit, iter === 0 ? events : null);
        }
      }
    }
    for (const joint of joints) solveJoint(joint);
  }

  // Sleep: still bodies stop costing solver time and stacks stop jittering.
  for (const b of bodies) {
    if (b.invMass === 0 || b.pinned || b.sleeping) continue;
    if (Math.hypot(b.vx, b.vy) < PHYSICS.sleepSpeed && Math.abs(b.va) < PHYSICS.sleepSpin) {
      b.sleepTimer += dt;
      if (b.sleepTimer > PHYSICS.sleepDelay) {
        b.sleeping = true;
        b.vx = 0; b.vy = 0; b.va = 0;
      }
    } else {
      b.sleepTimer = 0;
    }
  }
  return events;
}

/** Highest point (smallest y) of any dynamic body — for the tower challenge. */
export function topmostY(bodies) {
  let top = Infinity;
  for (const b of bodies) {
    if (b.invMass === 0) continue;
    if (b.shape === 'circle') top = Math.min(top, b.y - b.r);
    else for (const [, y] of corners(b)) top = Math.min(top, y);
  }
  return top;
}

export function bodyTopY(b) {
  if (b.shape === 'circle') return b.y - b.r;
  let top = Infinity;
  for (const [, y] of corners(b)) top = Math.min(top, y);
  return top;
}
