// Tinkerfall Yard — rigid-body engine (v2 rewrite).
// Circles + oriented boxes, SAT contacts, sequential impulses, friction,
// restitution, sleeping, weld/rope/pin joints, radial explosions.
// Pure maths, no DOM — Node-testable.
import { STEP, SUBSTEPS, ITERATIONS, SLOP, POS_CORRECT, SLEEP_SPEED, SLEEP_ANG, SLEEP_TIME, WAKE_SPEED } from './config.js';

let nextId = 1;

export function makeBody(opts) {
  const shape = opts.shape || 'box';
  const density = opts.density === undefined ? 1 : opts.density;
  const fixed = !!opts.fixed || density <= 0;
  let mass = 0, inertia = 0;
  if (shape === 'circle') {
    mass = Math.PI * opts.r * opts.r * density / 1000;
    inertia = 0.5 * mass * opts.r * opts.r;
  } else {
    mass = opts.w * opts.h * density / 1000;
    inertia = mass * (opts.w * opts.w + opts.h * opts.h) / 12;
  }
  if (fixed) { mass = 0; inertia = 0; }
  return {
    id: nextId++,
    kind: opts.kind || 'part',
    shape,
    x: opts.x || 0, y: opts.y || 0,
    vx: 0, vy: 0,
    angle: opts.angle || 0, av: 0,
    w: opts.w || 0, h: opts.h || 0, r: opts.r || 0,
    invMass: mass > 0 ? 1 / mass : 0,
    invI: inertia > 0 ? 1 / inertia : 0,
    friction: opts.friction === undefined ? 0.5 : opts.friction,
    rest: opts.rest === undefined ? 0.05 : opts.rest,
    color: opts.color || '#888',
    motor: !!opts.motor, tnt: !!opts.tnt, balloon: !!opts.balloon,
    gold: !!opts.gold, isStatic: fixed,
    asleep: false, sleepTimer: 0,
    fuse: -1, // seconds until TNT boom; -1 = unlit
    cos: 1, sin: 0,
  };
}

export function syncTrig(b) { b.cos = Math.cos(b.angle); b.sin = Math.sin(b.angle); }

export function corners(b) {
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([lx, ly]) => [b.x + lx * b.cos - ly * b.sin, b.y + lx * b.sin + ly * b.cos]);
}

export function aabb(b) {
  if (b.shape === 'circle') return [b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r];
  const cs = corners(b);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of cs) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

export function containsPoint(b, px, py) {
  if (b.shape === 'circle') { const dx = px - b.x, dy = py - b.y; return dx * dx + dy * dy <= b.r * b.r; }
  const dx = px - b.x, dy = py - b.y;
  const lx = dx * b.cos + dy * b.sin, ly = -dx * b.sin + dy * b.cos;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

function localPoint(b, wx, wy) {
  const dx = wx - b.x, dy = wy - b.y;
  return [dx * b.cos + dy * b.sin, -dx * b.sin + dy * b.cos];
}
function worldPoint(b, lx, ly) {
  return [b.x + lx * b.cos - ly * b.sin, b.y + lx * b.sin + ly * b.cos];
}

function contactCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy), sum = a.r + b.r;
  if (dist >= sum || dist === 0) return null;
  const nx = dx / dist, ny = dy / dist;
  return { a, b, nx, ny, depth: sum - dist, px: a.x + nx * a.r, py: a.y + ny * a.r };
}

function contactCircleBox(circle, box, flip) {
  const [lx, ly] = localPoint(box, circle.x, circle.y);
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx)), cy = Math.max(-hh, Math.min(hh, ly));
  let dx = lx - cx, dy = ly - cy;
  let dist = Math.hypot(dx, dy);
  let nx, ny, depth;
  if (dist > 0) {
    if (dist >= circle.r) return null;
    nx = dx / dist; ny = dy / dist; depth = circle.r - dist;
  } else {
    // centre inside box: push out along smallest axis
    const px = hw - Math.abs(lx), py = hh - Math.abs(ly);
    if (px < py) { nx = lx >= 0 ? 1 : -1; ny = 0; depth = px + circle.r; }
    else { nx = 0; ny = ly >= 0 ? 1 : -1; depth = py + circle.r; }
  }
  // normal in world, pointing from box toward circle
  const wnx = nx * box.cos - ny * box.sin, wny = nx * box.sin + ny * box.cos;
  const [wpx, wpy] = worldPoint(box, cx, cy);
  if (flip) return { a: box, b: circle, nx: wnx, ny: wny, depth, px: wpx, py: wpy };
  return { a: circle, b: box, nx: -wnx, ny: -wny, depth, px: wpx, py: wpy };
}

function projectBox(b, ax, ay) {
  let mn = 1e9, mx = -1e9;
  for (const [x, y] of corners(b)) { const d = x * ax + y * ay; mn = Math.min(mn, d); mx = Math.max(mx, d); }
  return [mn, mx];
}

function contactBoxBox(a, b) {
  const axes = [
    [a.cos, a.sin], [-a.sin, a.cos],
    [b.cos, b.sin], [-b.sin, b.cos],
  ];
  let bestOverlap = 1e9, bestAxis = null;
  for (const [ax, ay] of axes) {
    const [a0, a1] = projectBox(a, ax, ay);
    const [b0, b1] = projectBox(b, ax, ay);
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) { bestOverlap = overlap; bestAxis = [ax, ay]; }
  }
  let [nx, ny] = bestAxis;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  // one contact per corner of either box that lies inside the other:
  // two points for a flat stack, which is what keeps towers stable
  const pts = [];
  const inside = (box, other) => {
    for (const [x, y] of corners(box)) {
      const [lx, ly] = localPoint(other, x, y);
      if (Math.abs(lx) <= other.w / 2 + 0.5 && Math.abs(ly) <= other.h / 2 + 0.5) pts.push([x, y]);
    }
  };
  inside(a, b); inside(b, a);
  if (!pts.length) pts.push([(a.x + b.x) / 2, (a.y + b.y) / 2]);
  return pts.map(([px, py]) => ({ a, b, nx, ny, depth: bestOverlap, px, py }));
}

export function findContact(a, b) {
  const cs = findContacts(a, b);
  return cs.length ? cs[0] : null;
}

export function findContacts(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') { const c = contactCircleCircle(a, b); return c ? [c] : []; }
  if (a.shape === 'circle' && b.shape === 'box') { const c = contactCircleBox(a, b, false); return c ? [c] : []; }
  if (a.shape === 'box' && b.shape === 'circle') { const c = contactCircleBox(b, a, true); return c ? [c] : []; }
  return contactBoxBox(a, b) || [];
}

function applyImpulse(b, jx, jy, rx, ry) {
  b.vx += jx * b.invMass; b.vy += jy * b.invMass;
  b.av += (rx * jy - ry * jx) * b.invI;
}

function pointVel(b, rx, ry) {
  return [b.vx - b.av * ry, b.vy + b.av * rx];
}

function solveContact(c) {
  const { a, b } = c;
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;
  const rax = c.px - a.x, ray = c.py - a.y;
  const rbx = c.px - b.x, rby = c.py - b.y;
  const [vax, vay] = pointVel(a, rax, ray);
  const [vbx, vby] = pointVel(b, rbx, rby);
  const rvx = vbx - vax, rvy = vby - vay;
  const vn = rvx * c.nx + rvy * c.ny;
  const rest = Math.max(a.rest, b.rest);
  const restitution = vn < -40 ? -rest * vn : 0;
  const raCn = rax * c.ny - ray * c.nx, rbCn = rbx * c.ny - rby * c.nx;
  const effMass = 1 / (invSum + raCn * raCn * a.invI + rbCn * rbCn * b.invI);
  let jn = effMass * (-vn + restitution);
  if (jn < 0) jn = 0;
  applyImpulse(a, -jn * c.nx, -jn * c.ny, rax, ray);
  applyImpulse(b, jn * c.nx, jn * c.ny, rbx, rby);
  // friction
  const [vax2, vay2] = pointVel(a, rax, ray);
  const [vbx2, vby2] = pointVel(b, rbx, rby);
  const rvx2 = vbx2 - vax2, rvy2 = vby2 - vay2;
  const tx = -c.ny, ty = c.nx;
  const vt = rvx2 * tx + rvy2 * ty;
  const raCt = rax * ty - ray * tx, rbCt = rbx * ty - rby * tx;
  const effMassT = 1 / (invSum + raCt * raCt * a.invI + rbCt * rbCt * b.invI);
  let jt = effMassT * (-vt);
  const mu = Math.sqrt(a.friction * b.friction);
  const maxF = mu * jn;
  jt = Math.max(-maxF, Math.min(maxF, jt));
  applyImpulse(a, -jt * tx, -jt * ty, rax, ray);
  applyImpulse(b, jt * tx, jt * ty, rbx, rby);
  c.impulse = jn;
}

function correctPosition(c) {
  const invSum = c.a.invMass + c.b.invMass;
  if (invSum === 0) return;
  const corr = Math.max(c.depth - SLOP, 0) * POS_CORRECT / invSum;
  c.a.x -= c.nx * corr * c.a.invMass; c.a.y -= c.ny * corr * c.a.invMass;
  c.b.x += c.nx * corr * c.b.invMass; c.b.y += c.ny * corr * c.b.invMass;
}

// Joints: {type:'weld'|'rope'|'pin', a, b|null, ax,ay (local anchor on a), bx,by (local on b) or wx,wy world point, rest (rope length), relAngle (weld)}
export function makeWeld(a, b) {
  // a weld to a motor wheel is an axle: anchored at the wheel's centre so
  // the anchor does not orbit as the wheel spins; angle stays free
  const axle = a.motor || b.motor;
  let anchor;
  if (a.motor) anchor = [a.x, a.y];
  else if (b.motor) anchor = [b.x, b.y];
  else anchor = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  const [ax, ay] = localPoint(a, anchor[0], anchor[1]);
  const [bx, by] = localPoint(b, anchor[0], anchor[1]);
  return { type: 'weld', a, b, ax, ay, bx, by, relAngle: axle ? null : b.angle - a.angle };
}
export function makeRope(a, b) {
  const [ax, ay] = localPoint(a, b.x, b.y);
  const [bx, by] = localPoint(b, a.x, a.y);
  return { type: 'rope', a, b, ax, ay, bx, by, rest: Math.hypot(b.x - a.x, b.y - a.y) };
}
export function makePin(a, wx, wy) {
  const [ax, ay] = localPoint(a, wx, wy);
  return { type: 'pin', a, b: null, ax, ay, wx, wy };
}

function solveJoint(j, dt) {
  const a = j.a;
  const [pax, pay] = worldPoint(a, j.ax, j.ay);
  if (j.type === 'pin') {
    if (a.invMass === 0) return;
    const dx = j.wx - pax, dy = j.wy - pay;
    const k = 0.25;
    const rx = pax - a.x, ry = pay - a.y;
    const [vx, vy] = pointVel(a, rx, ry);
    const jx = (dx * k / dt - vx) / a.invMass, jy = (dy * k / dt - vy) / a.invMass;
    applyImpulse(a, jx, jy, rx, ry);
    return;
  }
  const b = j.b;
  const [pbx, pby] = worldPoint(b, j.bx, j.by);
  const dx = pbx - pax, dy = pby - pay;
  const dist = Math.hypot(dx, dy);
  if (j.type === 'rope') {
    if (dist <= j.rest || dist === 0) return;
    const nx = dx / dist, ny = dy / dist;
    const stretch = dist - j.rest;
    const rax = pax - a.x, ray = pay - a.y, rbx = pbx - b.x, rby = pby - b.y;
    const [vax, vay] = pointVel(a, rax, ray);
    const [vbx, vby] = pointVel(b, rbx, rby);
    const vn = (vbx - vax) * nx + (vby - vay) * ny;
    const invSum = a.invMass + b.invMass;
    if (invSum === 0) return;
    const lam = (stretch * 0.3 / dt - vn) / invSum;
    applyImpulse(a, lam * nx, lam * ny, rax, ray);
    applyImpulse(b, -lam * nx, -lam * ny, rbx, rby);
    return;
  }
  // weld: anchor points together + relative angle locked
  const rax = pax - a.x, ray = pay - a.y, rbx = pbx - b.x, rby = pby - b.y;
  const [vax, vay] = pointVel(a, rax, ray);
  const [vbx, vby] = pointVel(b, rbx, rby);
  const invSum = a.invMass + b.invMass;
  if (invSum > 0) {
    const k = 0.35;
    let jx = ((dx * k / dt) - (vbx - vax)) / invSum;
    let jy = ((dy * k / dt) - (vby - vay)) / invSum;
    jx = Math.max(-3000, Math.min(3000, jx));
    jy = Math.max(-3000, Math.min(3000, jy));
    applyImpulse(a, jx, jy, rax, ray);
    applyImpulse(b, -jx, -jy, rbx, rby);
  }
  const invISum = a.invI + b.invI;
  if (invISum > 0 && j.relAngle !== null && j.relAngle !== undefined) {
    let dAng = (b.angle - a.angle) - j.relAngle;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    const relAv = b.av - a.av;
    let lam = (dAng * 0.35 / dt - relAv) / invISum;
    lam = Math.max(-4000, Math.min(4000, lam));
    a.av += lam * a.invI; b.av -= lam * b.invI;
  }
}

export function wake(b) { b.asleep = false; b.sleepTimer = 0; }

export function explode(bodies, x, y, radius, power) {
  const hit = [];
  for (const b of bodies) {
    if (b.invMass === 0) continue;
    const dx = b.x - x, dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + Math.max(b.w, b.h, b.r * 2)) continue;
    const fall = Math.max(0, 1 - dist / radius);
    const nx = dist > 0.001 ? dx / dist : 0, ny = dist > 0.001 ? dy / dist : -1;
    const mass = 1 / b.invMass;
    const dv = power * fall * 0.55 / (1 + mass * 0.08);
    b.vx += nx * dv; b.vy += (ny - 0.35) * dv;
    b.av += (Math.random() - 0.5) * 6 * fall;
    wake(b);
    hit.push(b);
  }
  return hit;
}

export function stepWorld(world, dt) {
  if (world.drive) for (const b of world.bodies) if (b.motor) wake(b);
  const sub = dt / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s++) {
    for (const b of world.bodies) {
      if (b.invMass === 0) continue;
      if (b.asleep) continue;
      let gy = world.gravity;
      if (b.balloon) gy = -world.gravity * 0.55; // balloons float up
      b.vy += gy * sub;
      if (b.motor && world.drive !== 0) {
        // velocity servo: spin toward the target rate; ground friction
        // converts the spin into travel (av = vx/r rolls toward +x)
        const target = world.drive * 11;
        b.av += (target - b.av) * Math.min(1, 10 * sub);
      }
      b.vx *= 0.999; b.vy *= 0.999; b.av *= 0.998;
      b.vx = Math.max(-4000, Math.min(4000, b.vx));
      b.vy = Math.max(-4000, Math.min(4000, b.vy));
      b.av = Math.max(-30, Math.min(30, b.av));
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) { b.x = 640; b.y = 200; b.vx = 0; b.vy = 0; b.av = 0; }
      b.x += b.vx * sub; b.y += b.vy * sub; b.angle += b.av * sub;
      syncTrig(b);
    }
    // contacts
    const contacts = [];
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        const a = bodies[i], b = bodies[k];
        if (a.invMass === 0 && b.invMass === 0) continue;
        const aa = aabb(a), bb = aabb(b);
        if (aa[2] < bb[0] || bb[2] < aa[0] || aa[3] < bb[1] || bb[3] < aa[1]) continue;
        for (const c of findContacts(a, b)) contacts.push(c);
      }
    }
    // wake sleeping bodies hit hard
    for (const c of contacts) {
      const speed = Math.hypot(c.a.vx - c.b.vx, c.a.vy - c.b.vy);
      if (speed > WAKE_SPEED) { wake(c.a); wake(c.b); }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (const c of contacts) solveContact(c);
    }
    // joints once per substep: their positional term would overshoot if
    // re-applied every contact iteration
    for (const j of world.joints) solveJoint(j, sub);
    for (const c of contacts) correctPosition(c);
    for (const b of world.bodies) {
      b.av = Math.max(-30, Math.min(30, b.av));
      syncTrig(b);
    }
  }
  // sleeping update
  for (const b of world.bodies) {
    if (b.invMass === 0 || b.asleep) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < SLEEP_SPEED * 2.5 && Math.abs(b.av) < SLEEP_ANG * 2) { b.vx *= 0.7; b.vy *= 0.7; b.av *= 0.7; }
    if (sp < SLEEP_SPEED && Math.abs(b.av) < SLEEP_ANG) {
      b.sleepTimer += dt;
      if (b.sleepTimer > SLEEP_TIME) { b.asleep = true; b.vx = 0; b.vy = 0; b.av = 0; }
    } else b.sleepTimer = 0;
  }
  world.contacts = world.contacts || [];
}

export function step(world) { stepWorld(world, STEP); }
