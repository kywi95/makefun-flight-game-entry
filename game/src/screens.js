// Title, pause and results screens, drawn over the live archipelago.
// One job: menus and mission cards; returns clickable regions for the mouse.

import { PALETTE, VIEW, KEYS_HELP } from './config.js';
import { MISSIONS, gradeFor } from './missions.js';
import { panel, label } from './hud.js';
import { PLANE_NAME } from './aircraft.js';

function wrapText(ctx, text, x, y, maxWidth, lineHeight, size, colour, align = 'left') {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      label(ctx, line, x, cy, size, colour, align, 600);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) label(ctx, line, x, cy, size, colour, align, 600);
  return cy + lineHeight;
}

export function drawTitleScreen(ctx, selectedMission, time) {
  const regions = [];
  // Soft darkening at the edges so cards read over bright sea and sky.
  const shade = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  shade.addColorStop(0, 'rgba(8,28,42,0.42)');
  shade.addColorStop(0.5, 'rgba(8,28,42,0.10)');
  shade.addColorStop(1, 'rgba(8,28,42,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const cx = VIEW.width / 2;
  label(ctx, 'LAGOON COURIER', cx, 74, 64, '#ffffff', 'center', 900);
  label(ctx, 'ARCHIPELAGO RUN', cx, 122, 27, PALETTE.accent, 'center', 800);
  label(ctx, `Fly the ${PLANE_NAME} — thread the rings, deliver the mail, land her gently.`,
    cx, 156, 17, '#eaf7fb', 'center', 600);

  const cardW = 372;
  const cardH = 196;
  const gap = 22;
  const startX = cx - (cardW * 3 + gap * 2) / 2;
  const cardY = 196;
  MISSIONS.forEach((mission, i) => {
    const x = startX + i * (cardW + gap);
    const selected = i === selectedMission;
    ctx.beginPath();
    ctx.roundRect(x, cardY, cardW, cardH, 16);
    ctx.fillStyle = selected ? 'rgba(18,57,77,0.94)' : 'rgba(10,26,36,0.82)';
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    label(ctx, `PRESS ${i + 1} OR CLICK`, x + 20, cardY + 26, 11,
      selected ? PALETTE.accent : PALETTE.hudDim, 'left', 800);
    wrapText(ctx, mission.title, x + 20, cardY + 54, cardW - 40, 24, 19, '#ffffff');
    wrapText(ctx, mission.brief, x + 20, cardY + 104, cardW - 40, 20, 14, '#cfe8f2');
    const mins = Math.floor(mission.timeLimit / 60);
    const secs = String(mission.timeLimit % 60).padStart(2, '0');
    label(ctx, `⏱ ${mins}:${secs}   ·   ${mission.objectives().length} objectives`,
      x + 20, cardY + cardH - 22, 13, PALETTE.accent, 'left', 800);
    regions.push({ x, y: cardY, w: cardW, h: cardH, action: 'mission', index: i });
  });

  // Controls panel.
  const helpW = 760;
  const helpX = cx - helpW / 2;
  const helpY = 424;
  panel(ctx, helpX, helpY, helpW, 196, 16);
  label(ctx, 'HOW TO FLY', cx, helpY + 26, 15, PALETTE.accent, 'center', 800);
  KEYS_HELP.forEach(([key, what], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = helpX + 34 + col * 248;
    const y = helpY + 58 + row * 34;
    ctx.beginPath();
    ctx.roundRect(x, y - 13, 92, 26, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,230,240,0.4)';
    ctx.stroke();
    label(ctx, key, x + 46, y + 1, 12, '#ffffff', 'center', 800);
    label(ctx, what, x + 102, y + 1, 12.5, '#cfe8f2', 'left', 600);
  });

  const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
  ctx.globalAlpha = pulse;
  label(ctx, 'ENTER — TAKE OFF', cx, 664, 26, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
  label(ctx, 'Throttle and turn discipline win the day: slow down for rings, gear down for landings, watch the fuel.',
    cx, 694, 14, '#d9eef6', 'center', 600);
  return regions;
}

export function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(8,28,42,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  panel(ctx, cx - 260, 220, 520, 280, 18);
  label(ctx, 'PAUSED', cx, 276, 44, '#ffffff', 'center', 900);
  label(ctx, 'The Kestrel is holding her breath.', cx, 318, 16, PALETTE.hudDim);
  const lines = [
    ['P / Esc', 'Resume flying'],
    ['R', 'Restart this mission'],
    ['C', 'Chase / cockpit camera'],
    ['M', 'Mute / unmute'],
  ];
  lines.forEach(([key, what], i) => {
    label(ctx, key, cx - 150, 362 + i * 34, 15, PALETTE.accent, 'left', 800);
    label(ctx, what, cx - 40, 362 + i * 34, 15, '#eaf7fb', 'left', 600);
  });
}

export function drawResultsScreen(ctx, run, plane) {
  const regions = [];
  ctx.fillStyle = run.won ? 'rgba(8,42,34,0.55)' : 'rgba(42,14,14,0.58)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const w = 640;
  const x = cx - w / 2;
  const y = 118;
  panel(ctx, x, y, w, 470, 20);
  label(ctx, run.won ? 'DELIVERY COMPLETE!' : 'SORTIE OVER', cx, y + 58, 42,
    run.won ? PALETTE.good : PALETTE.bad, 'center', 900);
  label(ctx, run.won ? gradeFor(run) : (run.loseReason ?? 'The archipelago wins this round.'),
    cx, y + 100, 17, '#eaf7fb', 'center', 700);

  const rows = [
    ['Mission', run.mission.title.replace(/^Mission \d+ — /, '')],
    ['Objectives cleared', `${run.objectives.filter((o) => o.done).length} of ${run.objectives.length}`],
    ['Rings threaded', `${run.ringsHit}`],
    ['Best landing', run.bestLanding > 0 ? `${Math.round(run.bestLanding * 100)}% smooth` : '—'],
    ['Time flown', `${Math.floor(run.elapsed / 60)}:${String(Math.floor(run.elapsed % 60)).padStart(2, '0')}`],
    ['Fuel remaining', `${Math.round(plane.fuel)}`],
    ['Hull remaining', `${Math.round(plane.hull)}%`],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 148 + i * 36;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 36, ry - 16, w - 72, 32);
    }
    label(ctx, name, x + 52, ry, 15, PALETTE.hudDim, 'left', 600);
    label(ctx, value, x + w - 52, ry, 16, '#ffffff', 'right', 800);
  });

  label(ctx, 'FINAL SCORE', cx, y + 420, 13, PALETTE.hudDim, 'center', 800);
  label(ctx, run.score.toLocaleString('en-US'), cx, y + 452, 40, PALETTE.accent, 'center', 900);

  const buttons = [
    { text: 'R — FLY AGAIN', action: 'restart' },
    { text: 'ENTER — NEXT MISSION', action: 'next' },
    { text: 'ESC — TITLE', action: 'title' },
  ];
  buttons.forEach((button, i) => {
    const bw = 208;
    const bx = cx - (bw * 3 + 24) / 2 + i * (bw + 12);
    const by = y + 492;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 46, 10);
    ctx.fillStyle = i === 1 ? PALETTE.accent : 'rgba(18,57,77,0.95)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    label(ctx, button.text, bx + bw / 2, by + 24, 14, i === 1 ? '#10222e' : '#ffffff', 'center', 800);
    regions.push({ x: bx, y: by, w: bw, h: 46, action: button.action });
  });
  return regions;
}
