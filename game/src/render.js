// Tinkerfall Yard — canvas drawing (v2 rewrite).
import { W, H, GROUND_Y, COLORS } from './config.js';
import { corners } from './physics.js';

export function drawWorld(ctx, world, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, COLORS.skyTop); grad.addColorStop(1, COLORS.skyBot);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // sun + clouds
  ctx.fillStyle = '#fff3a6'; ctx.beginPath(); ctx.arc(1150, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy] of [[220, 80], [520, 120], [880, 70]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, 70, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 40, cy + 8, 50, 18, 0, 0, Math.PI * 2); ctx.fill();
  }
  // ground
  ctx.fillStyle = COLORS.ground; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = COLORS.groundDark; ctx.fillRect(0, GROUND_Y, W, 8);
  // pit
  if (world.pit) {
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(world.pit.x0, GROUND_Y, world.pit.x1 - world.pit.x0, H - GROUND_Y);
  }
  // goal line
  if (world.goalLineY !== null && world.goalLineY !== undefined) {
    ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(0, world.goalLineY); ctx.lineTo(W, world.goalLineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.gold; ctx.font = 'bold 18px system-ui'; ctx.fillText('GOAL LINE', 16, world.goalLineY - 8);
  }
  // bucket
  if (world.bucket) {
    const b = world.bucket;
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.moveTo(b.x - b.w / 2, b.y - b.h / 2); ctx.lineTo(b.x + b.w / 2, b.y - b.h / 2);
    ctx.lineTo(b.x + b.w / 2 - 10, b.y + b.h / 2); ctx.lineTo(b.x - b.w / 2 + 10, b.y + b.h / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui'; ctx.fillText('BUCKET', b.x - 28, b.y + 4);
  }
  // flag
  if (world.flag) {
    const f = world.flag;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, f.y - 110); ctx.stroke();
    ctx.fillStyle = '#e5534b';
    ctx.beginPath(); ctx.moveTo(f.x, f.y - 110); ctx.lineTo(f.x + 52, f.y - 94); ctx.lineTo(f.x, f.y - 78); ctx.closePath(); ctx.fill();
  }
  // joints under bodies
  for (const j of world.joints) drawJoint(ctx, j);
  // bodies
  for (const b of world.bodies) drawBody(ctx, b, ui);
  // particles
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // ghost preview
  if (ui && ui.ghost) drawGhost(ctx, ui.ghost);
  // win banner
  if (world.won) {
    ctx.fillStyle = 'rgba(23,48,62,0.75)'; ctx.fillRect(W / 2 - 220, 26, 440, 64);
    ctx.fillStyle = COLORS.gold; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Challenge complete! ★★★', W / 2, 68);
    ctx.textAlign = 'left';
  }
}

function drawJoint(ctx, j) {
  const wp = (b, lx, ly) => [b.x + lx * b.cos - ly * b.sin, b.y + lx * b.sin + ly * b.cos];
  const [ax, ay] = wp(j.a, j.ax, j.ay);
  ctx.lineWidth = 3;
  if (j.type === 'rope' && j.b) {
    const [bx, by] = wp(j.b, j.bx, j.by);
    ctx.strokeStyle = '#a67c52'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  } else if (j.type === 'weld' && j.b) {
    const [bx, by] = wp(j.b, j.bx, j.by);
    ctx.strokeStyle = '#ffd94d'; ctx.beginPath(); ctx.arc((ax + bx) / 2, (ay + by) / 2, 6, 0, Math.PI * 2); ctx.stroke();
  } else if (j.type === 'pin') {
    ctx.strokeStyle = '#17303e'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(j.wx, j.wy); ctx.stroke();
    ctx.fillStyle = '#17303e'; ctx.beginPath(); ctx.arc(j.wx, j.wy, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBody(ctx, b, ui) {
  if (b.kind === 'wall') return;
  if (b.kind === 'ground') return; // drawn as scenery
  ctx.save();
  ctx.translate(b.x, b.y); ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    if (b.motor) {
      ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * 0.9, Math.sin(a) * b.r * 0.9); ctx.stroke();
      }
    } else if (b.balloon) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-b.r * 0.3, -b.r * 0.3, b.r * 0.25, b.r * 0.15, -0.6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = b.color; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    if (b.kind === 'crate' || b.gold) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(-b.w / 2, -b.h / 2); ctx.lineTo(b.w / 2, b.h / 2);
      ctx.moveTo(b.w / 2, -b.h / 2); ctx.lineTo(-b.w / 2, b.h / 2);
      ctx.stroke();
    }
    if (b.tnt) {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('TNT', 0, 5); ctx.textAlign = 'left';
      if (b.fuse >= 0) { ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(0, -b.h / 2 - 6, 5 + Math.random() * 3, 0, Math.PI * 2); ctx.fill(); }
    }
    if (b.kind === 'barrel') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(-b.w / 2, -b.h / 4, b.w, 4); ctx.fillRect(-b.w / 2, b.h / 4, b.w, 4);
    }
  }
  ctx.restore();
  if (ui && ui.selected === b) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    const cs = b.shape === 'circle' ? null : corners(b);
    if (cs) { ctx.beginPath(); ctx.moveTo(cs[0][0], cs[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(cs[i][0], cs[i][1]); ctx.closePath(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2); ctx.stroke(); }
  }
}

function drawGhost(ctx, g) {
  ctx.save();
  ctx.translate(g.x, g.y); ctx.rotate(g.angle);
  ctx.fillStyle = g.valid ? COLORS.ghostOk : COLORS.ghostBad;
  if (g.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, g.r, 0, Math.PI * 2); ctx.fill(); }
  else ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
  ctx.restore();
}
