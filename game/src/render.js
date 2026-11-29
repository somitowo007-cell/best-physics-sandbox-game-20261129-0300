// Drawing only: the world's state in, pixels out. Materials get texture (wood grain,
// steel rivets, tire treads, TNT stencils), impacts flash, explosions shake the yard,
// and challenge furniture (goal line, pit, bucket, flag) is drawn where the rules put it.

import { FIELD, FONT, PALETTE } from './config.js';
import { BUCKET, FLAG, PIT, TOWER_LINE_Y } from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align = 'left', weight = '600') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function drawBackdrop(state) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.62, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Sun and clouds (fixed, so the yard reads the same in every screenshot).
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.arc(1150, 88, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [cx, cy, s] of [[220, 84, 1], [560, 58, 0.75], [900, 110, 0.9]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 38 * s, cy + 6 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40 * s, cy + 5 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hills and fence.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.quadraticCurveTo(280, 430, 560, 540);
    ctx.quadraticCurveTo(860, 650, 1280, 500);
    ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, 620);
    ctx.quadraticCurveTo(420, 530, 800, 610);
    ctx.quadraticCurveTo(1080, 660, 1280, 600);
    ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();

    ctx.fillStyle = PALETTE.fence;
    for (let x = 18; x < FIELD.width; x += 64) ctx.fillRect(x, FIELD.groundY - 64, 10, 64);
    ctx.fillStyle = PALETTE.fenceDark;
    ctx.fillRect(0, FIELD.groundY - 52, FIELD.width, 8);
    ctx.fillRect(0, FIELD.groundY - 24, FIELD.width, 8);

    // Ground: grass lip over dirt.
    ctx.fillStyle = PALETTE.dirt;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.dirtDark;
    for (let x = 30; x < FIELD.width; x += 90) ctx.fillRect(x, FIELD.groundY + 34, 34, 8);
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, FIELD.groundY - 6, FIELD.width, 12);
  }

  function drawChallengeFurniture(state) {
    if (state.challenge === 'tower') {
      ctx.save();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 12]);
      ctx.beginPath(); ctx.moveTo(24, TOWER_LINE_Y); ctx.lineTo(FIELD.width - 24, TOWER_LINE_Y); ctx.stroke();
      ctx.setLineDash([]);
      text('GOAL HEIGHT — rest above this line', FIELD.width / 2, TOWER_LINE_Y - 14, 22, '#7a5b00', 'center', '800');
      ctx.restore();
    }
    if (state.challenge === 'bridge') {
      // Pit walls and the bucket.
      ctx.fillStyle = PALETTE.dirtDark;
      ctx.fillRect(PIT.left, FIELD.groundY - 6, PIT.right - PIT.left, 10);
      ctx.fillStyle = '#33424f';
      ctx.fillRect(PIT.left, FIELD.groundY + 4, 8, PIT.floorY - FIELD.groundY);
      ctx.fillRect(PIT.right - 8, FIELD.groundY + 4, 8, PIT.floorY - FIELD.groundY);
      ctx.fillStyle = '#2f8f5b';
      ctx.fillRect(BUCKET.x, BUCKET.y + BUCKET.h - 10, BUCKET.w, 10);
      ctx.fillRect(BUCKET.x, BUCKET.y, 10, BUCKET.h);
      ctx.fillRect(BUCKET.x + BUCKET.w - 10, BUCKET.y, 10, BUCKET.h);
      text('BUCKET', BUCKET.x + BUCKET.w / 2, BUCKET.y - 12, 20, '#14532d', 'center', '800');
    }
    if (state.challenge === 'vehicle') {
      ctx.fillStyle = '#33424f';
      ctx.fillRect(FLAG.x, FLAG.y - 150, 6, 150);
      ctx.fillStyle = '#e5534b';
      ctx.beginPath();
      ctx.moveTo(FLAG.x + 6, FLAG.y - 150);
      ctx.lineTo(FLAG.x + 66, FLAG.y - 132);
      ctx.lineTo(FLAG.x + 6, FLAG.y - 112);
      ctx.closePath(); ctx.fill();
      text('FLAG', FLAG.x + 10, FLAG.y - 160, 20, '#7a1f18', 'left', '800');
    }
    if (state.challenge === 'demolition') {
      text(`Gold targets down: ${state.targetsDown} / ${state.targetsTotal}`, FIELD.width - 24, 40, 22, '#7a5b00', 'right', '800');
    }
  }

  function drawBody(b, ghost = false) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (ghost) ctx.globalAlpha = 0.55;
    const flash = b.hitFlash > 0 ? b.hitFlash : 0;

    if (b.shape === 'circle') {
      if (b.kind === 'wheel') {
        ctx.fillStyle = PALETTE.tire;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4a5058'; ctx.lineWidth = 5;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (b.r - 7), Math.sin(a) * (b.r - 7));
          ctx.lineTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
          ctx.stroke();
        }
        ctx.fillStyle = PALETTE.hub;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#33424f';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'balloon') {
        ctx.fillStyle = PALETTE.balloon;
        ctx.beginPath(); ctx.ellipse(0, -4, b.r * 0.88, b.r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.ellipse(-8, -14, 7, 11, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a4a68'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, b.r); ctx.quadraticCurveTo(6, b.r + 12, 0, b.r + 22); ctx.stroke();
      } else {
        ctx.fillStyle = b.goalBall ? '#e53e2e' : PALETTE.rubber;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = PALETTE.rubberDark; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, b.r - 3, 0.4, 2.4); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      if (b.material === 'steel') {
        ctx.fillStyle = PALETTE.steel;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = PALETTE.steelDark; ctx.lineWidth = 4;
        ctx.strokeRect(-hw + 2, -hh + 2, b.w - 4, b.h - 4);
        ctx.fillStyle = PALETTE.steelDark;
        for (const [x, y] of [[-hw + 9, -hh + 9], [hw - 9, -hh + 9], [-hw + 9, hh - 9], [hw - 9, hh - 9]]) {
          ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.material === 'tnt') {
        ctx.fillStyle = PALETTE.tnt;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = PALETTE.tntDark; ctx.lineWidth = 4;
        ctx.strokeRect(-hw + 2, -hh + 2, b.w - 4, b.h - 4);
        ctx.fillStyle = '#fff3e0';
        ctx.fillRect(-hw + 6, -11, b.w - 12, 22);
        text('TNT', 0, 7, 17, PALETTE.tntDark, 'center', '900');
        if (b.fuse >= 0) {
          ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(0, -hh); ctx.quadraticCurveTo(8, -hh - 10, 14, -hh - 16); ctx.stroke();
          ctx.fillStyle = '#ffd94d';
          ctx.beginPath(); ctx.arc(15, -hh - 17, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.material === 'gold') {
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = '#a8742f'; ctx.lineWidth = 4;
        ctx.strokeRect(-hw + 2, -hh + 2, b.w - 4, b.h - 4);
        text('★', 0, 9, 26, '#7a5b00', 'center', '900');
      } else if (b.material === 'barrel') {
        ctx.fillStyle = PALETTE.barrel;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.fillStyle = PALETTE.barrelDark;
        ctx.fillRect(-hw, -hh + 8, b.w, 7);
        ctx.fillRect(-hw, hh - 15, b.w, 7);
        ctx.fillRect(-hw, -4, b.w, 7);
      } else if (b.kind === 'crate') {
        ctx.fillStyle = PALETTE.wood;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 4;
        ctx.strokeRect(-hw + 2, -hh + 2, b.w - 4, b.h - 4);
        ctx.beginPath();
        ctx.moveTo(-hw + 3, -hh + 3); ctx.lineTo(hw - 3, hh - 3);
        ctx.moveTo(hw - 3, -hh + 3); ctx.lineTo(-hw + 3, hh - 3);
        ctx.stroke();
      } else {
        // Planks, beams and ramps: wood with grain.
        ctx.fillStyle = PALETTE.woodLight;
        ctx.fillRect(-hw, -hh, b.w, b.h);
        ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 3;
        ctx.strokeRect(-hw + 1.5, -hh + 1.5, b.w - 3, b.h - 3);
        ctx.strokeStyle = 'rgba(168,116,47,0.55)'; ctx.lineWidth = 2;
        for (let i = 1; i <= 2; i++) {
          const y = -hh + (b.h / 3) * i;
          ctx.beginPath(); ctx.moveTo(-hw + 6, y); ctx.lineTo(hw - 6, y + (i % 2 ? 2 : -2)); ctx.stroke();
        }
      }
      if (b.pinned && b.kind !== 'ground') {
        ctx.fillStyle = '#33424f';
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.55;
      ctx.fillStyle = '#ffffff';
      if (b.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawJoints(state) {
    for (const j of state.joints) {
      const a = j.a, b = j.b;
      const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
      const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
      const ax = a.x + j.ax * ca - j.ay * sa, ay = a.y + j.ax * sa + j.ay * ca;
      const bx = b.x + j.bx * cb - j.by * sb, by = b.y + j.bx * sb + j.by * cb;
      if (j.type === 'rope') {
        ctx.save();
        ctx.strokeStyle = '#7a5b2e'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#33424f';
        ctx.beginPath(); ctx.arc(ax, ay, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.arc(ax, ay, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx, by, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, ui) {
    // Top-left: title + score. The toolbar itself is DOM (index.html), left of the canvas.
    ctx.fillStyle = 'rgba(23,48,62,0.88)';
    ctx.fillRect(14, 12, 430, 62);
    text('TINKERFALL YARD', 28, 40, 24, PALETTE.text, 'left', '900');
    text(`Score ${state.score}   Parts ${state.bodies.filter((b) => b.kind !== 'ground').length}   Booms ${state.booms}`, 28, 64, 17, PALETTE.muted, 'left', '600');
    if (state.paused) {
      ctx.fillStyle = 'rgba(23,48,62,0.85)';
      ctx.fillRect(FIELD.width / 2 - 120, 90, 240, 54);
      text('PAUSED — P to play', FIELD.width / 2, 126, 22, PALETTE.accent, 'center', '800');
    }
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = 'rgba(23,48,62,0.88)';
      const w = Math.min(900, 40 + state.message.length * 10.5);
      ctx.fillRect(FIELD.width / 2 - w / 2, FIELD.height - 64, w, 44);
      text(state.message, FIELD.width / 2, FIELD.height - 36, 19, PALETTE.text, 'center', '700');
    }
    if (ui && ui.hoverBody) {
      const b = ui.hoverBody;
      ctx.save();
      ctx.strokeStyle = PALETTE.accent; ctx.lineWidth = 3;
      ctx.translate(b.x, b.y); ctx.rotate(b.angle);
      if (b.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, b.r + 4, 0, Math.PI * 2); ctx.stroke(); }
      else ctx.strokeRect(-b.w / 2 - 4, -b.h / 2 - 4, b.w + 8, b.h + 8);
      ctx.restore();
    }
  }

  function draw(state, ui = {}) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#17303e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawBackdrop(state);
    drawChallengeFurniture(state);

    if (ui.snap) {
      ctx.fillStyle = 'rgba(23,48,62,0.16)';
      for (let x = 0; x <= FIELD.width; x += 26) {
        for (let y = 0; y <= FIELD.groundY; y += 26) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }

    for (const b of state.bodies) {
      if (b.kind === 'ground') continue;
      drawBody(b);
    }
    drawJoints(state);
    drawParticles(state);

    if (ui.ghost) {
      drawBody(ui.ghost, true);
      ctx.save();
      ctx.strokeStyle = ui.ghostOk ? PALETTE.good : PALETTE.bad;
      ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.translate(ui.ghost.x, ui.ghost.y); ctx.rotate(ui.ghost.angle);
      if (ui.ghost.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, ui.ghost.r + 5, 0, Math.PI * 2); ctx.stroke(); }
      else ctx.strokeRect(-ui.ghost.w / 2 - 5, -ui.ghost.h / 2 - 5, ui.ghost.w + 10, ui.ghost.h + 10);
      ctx.restore();
    }
    if (ui.linkFrom) {
      ctx.save();
      ctx.strokeStyle = PALETTE.accent; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(ui.linkFrom.x, ui.linkFrom.y); ctx.lineTo(ui.mouse.x, ui.mouse.y); ctx.stroke();
      ctx.restore();
    }

    drawHud(state, ui);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld, resize };
}
