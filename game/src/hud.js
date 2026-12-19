// Heads-up display: compass tape, speed/altitude tapes, instrument panel,
// objective guidance arrow, warnings and score. One job: instruments that
// look flown — lit gauges with needles, not bare numbers in a corner.

import { PALETTE, VIEW, FLIGHT, WARNINGS } from './config.js';
import { altitudeFeet, speedKnots } from './aircraft.js';
import { compassName, headingDegrees, heightAt } from './world.js';
import { currentObjective, objectivePoint } from './missions.js';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, colour = PALETTE.hudDim, align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawCompassTape(ctx, plane) {
  const cx = VIEW.width / 2;
  const w = 460;
  const y = 16;
  panel(ctx, cx - w / 2, y, w, 44, 10);
  const deg = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - w / 2 + 4, y + 3, w - 8, 38, 8);
  ctx.clip();
  const pxPerDeg = 3.4;
  for (let d = deg - 75; d <= deg + 75; d++) {
    const wrapped = ((d % 360) + 360) % 360;
    const x = cx + (d - deg) * pxPerDeg;
    if (wrapped % 30 === 0) {
      const names = { 0: 'N', 30: '030', 60: '060', 90: 'E', 120: '120', 150: '150', 180: 'S', 210: '210', 240: '240', 270: 'W', 300: '300', 330: '330' };
      label(ctx, names[wrapped], x, y + 17, wrapped % 90 === 0 ? 17 : 12,
        wrapped === 0 ? PALETTE.accent : PALETTE.hudText, 'center', 800);
      ctx.fillStyle = PALETTE.hudDim;
      ctx.fillRect(x - 1, y + 30, 2, 8);
    } else if (wrapped % 10 === 0) {
      ctx.fillStyle = PALETTE.hudDim;
      ctx.fillRect(x - 0.75, y + 32, 1.5, 6);
    }
  }
  ctx.restore();
  // Lubber line and digital readout.
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + 2);
  ctx.lineTo(cx + 8, y + 2);
  ctx.lineTo(cx, y + 13);
  ctx.closePath();
  ctx.fillStyle = PALETTE.accent;
  ctx.fill();
  label(ctx, `${String(deg).padStart(3, '0')}° ${compassName(plane.heading)}`, cx, y + 58, 15, PALETTE.hudText, 'center', 800);
}

function drawTape(ctx, x, y, h, value, step, format, title, unit, dangerBelow = null) {
  panel(ctx, x, y, 92, h, 10);
  label(ctx, title, x + 46, y + 16, 11, PALETTE.hudDim);
  const midY = y + h / 2 + 8;
  const pxPerUnit = (h - 70) / (step * 4);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 26, 84, h - 52, 8);
  ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    if (ty < y + 24 || ty > y + h - 24) continue;
    ctx.fillStyle = dangerBelow !== null && v < dangerBelow ? PALETTE.bad : PALETTE.hudDim;
    ctx.fillRect(x + 12, ty - 1, 16, 2);
    label(ctx, format(v), x + 58, ty, 13, PALETTE.hudText, 'center', 700);
  }
  ctx.restore();
  // Current value box with a pointer.
  ctx.beginPath();
  ctx.roundRect(x + 8, midY - 17, 76, 34, 7);
  ctx.fillStyle = dangerBelow !== null && value < dangerBelow ? '#7c2222' : '#12394d';
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  label(ctx, format(Math.round(value)), x + 46, midY - 3, 19, '#ffffff', 'center', 800);
  label(ctx, unit, x + 46, midY + 11, 9, PALETTE.hudDim);
}

function drawArtificialHorizon(ctx, plane, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank);
  const pitchPx = Math.sin(plane.pitch) * r * 1.5;
  ctx.fillStyle = '#3f8fc4';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.2, r * 3.2, 2.4);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  for (const deg of [-20, -10, 10, 20]) {
    const ly = pitchPx + Math.sin(deg * Math.PI / 180) * r * 1.5;
    const w = deg % 20 === 0 ? r * 0.42 : r * 0.26;
    ctx.beginPath();
    ctx.moveTo(-w, ly);
    ctx.lineTo(w, ly);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol and bezel.
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.12, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.12, cy + r * 0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(190,230,240,0.8)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy + r + 13, 10, PALETTE.hudDim);
}

function drawGauge(ctx, cx, cy, r, fraction, title, valueText, colour) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0d2431';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,240,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, start, start + sweep);
  ctx.strokeStyle = 'rgba(160,200,215,0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, start, start + sweep * Math.max(0, Math.min(1, fraction)));
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const a = start + (sweep * i) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.strokeStyle = PALETTE.hudDim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  const needleA = start + sweep * Math.max(0, Math.min(1, fraction));
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleA) * (r - 13), cy + Math.sin(needleA) * (r - 13));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.accent;
  ctx.fill();
  label(ctx, valueText, cx, cy + r * 0.52, 13, PALETTE.hudText, 'center', 800);
  label(ctx, title, cx, cy + r + 13, 10, PALETTE.hudDim);
}

function drawBar(ctx, x, y, w, fraction, colour, title, valueText) {
  label(ctx, title, x, y - 9, 10, PALETTE.hudDim, 'left');
  label(ctx, valueText, x + w, y - 9, 11, PALETTE.hudText, 'right', 800);
  ctx.beginPath();
  ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * Math.max(0, Math.min(1, fraction))), 11, 5);
  ctx.fillStyle = colour;
  ctx.fill();
}

export function drawInstrumentPanel(ctx, plane, run) {
  const w = 560;
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height - 148;
  panel(ctx, x, y, w, 136, 16);
  drawArtificialHorizon(ctx, plane, x + 86, y + 62, 50);
  drawGauge(ctx, x + 206, y + 62, 44, plane.throttle, 'THROTTLE',
    `${Math.round(plane.throttle * 100)}%`, PALETTE.accent);
  const fuelColour = plane.fuel < WARNINGS.lowFuel ? PALETTE.bad : plane.fuel < WARNINGS.cautionFuel ? PALETTE.accent : PALETTE.good;
  drawGauge(ctx, x + 316, y + 62, 44, plane.fuel / 100, 'FUEL',
    `${Math.round(plane.fuel)}`, fuelColour);
  const hullColour = plane.hull < 35 ? PALETTE.bad : plane.hull < 65 ? PALETTE.accent : PALETTE.good;
  drawGauge(ctx, x + 426, y + 62, 44, plane.hull / 100, 'HULL',
    `${Math.round(plane.hull)}`, hullColour);
  // Gear / flap / parcel lamps, lit like real annunciators.
  const lamps = [
    ['GEAR', plane.gearDown, PALETTE.good],
    ['FLAP', plane.flapsDown, '#7fd4f7'],
    ['MAIL', run.carryingParcel, PALETTE.accent],
    ['STALL', plane.stalled, PALETTE.bad],
  ];
  lamps.forEach(([name, lit, colour], i) => {
    const lx = x + 492 + (i % 2) * 0;
    const ly = y + 26 + i * 28;
    ctx.beginPath();
    ctx.roundRect(lx, ly, 56, 21, 5);
    ctx.fillStyle = lit ? colour : 'rgba(255,255,255,0.08)';
    ctx.fill();
    label(ctx, name, lx + 28, ly + 11, 11, lit ? '#10222e' : PALETTE.hudDim, 'center', 800);
  });
}

export function drawObjectiveCard(ctx, plane, run) {
  const objective = currentObjective(run);
  const x = 18;
  const y = 16;
  panel(ctx, x, y, 318, 104, 12);
  label(ctx, run.mission.title.toUpperCase(), x + 16, y + 20, 12, PALETTE.accent, 'left', 800);
  if (objective) {
    label(ctx, objective.name, x + 16, y + 44, 17, PALETTE.hudText, 'left', 800);
    const point = objectivePoint(objective);
    const dist = Math.round(Math.hypot(plane.x - point.x, plane.z - point.z));
    const detail = objective.kind === 'land'
      ? `Gear down (G) · slow · ${dist} m away`
      : `${dist} m away · objective ${run.index + 1} of ${run.objectives.length}`;
    label(ctx, detail, x + 16, y + 68, 13, PALETTE.hudDim, 'left');
  } else {
    label(ctx, 'All objectives complete!', x + 16, y + 44, 17, PALETTE.good, 'left', 800);
  }
  // Objective pips.
  run.objectives.forEach((obj, i) => {
    ctx.beginPath();
    ctx.arc(x + 22 + i * 24, y + 90, 7, 0, Math.PI * 2);
    ctx.fillStyle = obj.done ? PALETTE.good : i === run.index ? PALETTE.accent : 'rgba(255,255,255,0.22)';
    ctx.fill();
    if (i === run.index) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  });
}

export function drawScoreCard(ctx, run, muted) {
  const w = 230;
  const x = VIEW.width - w - 18;
  const y = 16;
  panel(ctx, x, y, w, 104, 12);
  const timeLeft = Math.max(0, run.mission.timeLimit - run.elapsed);
  const mm = Math.floor(timeLeft / 60);
  const ss = String(Math.floor(timeLeft % 60)).padStart(2, '0');
  label(ctx, 'SCORE', x + 16, y + 20, 11, PALETTE.hudDim, 'left');
  label(ctx, run.score.toLocaleString('en-US'), x + w - 16, y + 22, 24, PALETTE.hudText, 'right', 800);
  label(ctx, 'TIME LEFT', x + 16, y + 52, 11, PALETTE.hudDim, 'left');
  label(ctx, `${mm}:${ss}`, x + w - 16, y + 54, 21, timeLeft < 30 ? PALETTE.bad : PALETTE.accent, 'right', 800);
  label(ctx, muted ? 'M · sound off' : 'M · sound on', x + 16, y + 84, 11, PALETTE.hudDim, 'left');
  label(ctx, 'P pause · C camera', x + w - 16, y + 84, 11, PALETTE.hudDim, 'right');
}

// Arrow at screen edge / around the reticle pointing at the next objective.
export function drawGuidanceArrow(ctx, plane, run, cameraProject) {
  const objective = currentObjective(run);
  if (!objective) return;
  const point = objectivePoint(objective);
  const projected = cameraProject(point.x, point.y, point.z);
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 - 30;
  let angle;
  let onScreen = false;
  if (projected && projected.x > 60 && projected.x < VIEW.width - 60 &&
      projected.y > 90 && projected.y < VIEW.height - 190) {
    onScreen = true;
    angle = Math.atan2(projected.y - cy, projected.x - cx);
    // Target already inside the reticle area: the ring itself is the cue.
    if (Math.hypot(projected.x - cx, projected.y - cy) < 150) {
      ctx.strokeStyle = 'rgba(234,247,251,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
  } else {
    const bearing = Math.atan2(point.x - plane.x, point.z - plane.z);
    let relative = bearing - plane.heading;
    relative = ((relative + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    angle = relative - Math.PI / 2;
  }
  const radius = onScreen ? 92 : 118;
  const ax = cx + Math.cos(angle) * radius;
  const ay = cy + Math.sin(angle) * radius;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(11, 12);
  ctx.lineTo(0, 5);
  ctx.lineTo(-11, 12);
  ctx.closePath();
  ctx.fillStyle = PALETTE.accent;
  ctx.shadowColor = 'rgba(255,150,40,0.85)';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.restore();
  // Centre reticle.
  ctx.strokeStyle = 'rgba(234,247,251,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 19, cy);
  ctx.moveTo(cx + 19, cy); ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 19);
  ctx.stroke();
}

export function drawWarnings(ctx, plane, run, time) {
  if (plane.warningTimer > 0 && plane.warning) {
    const flash = Math.sin(time * 10) > -0.35;
    if (flash) {
      const text = plane.warning;
      ctx.font = '800 24px system-ui, sans-serif';
      const w = ctx.measureText(text).width + 44;
      const x = VIEW.width / 2 - w / 2;
      const y = 128;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 42, 10);
      ctx.fillStyle = 'rgba(140,30,30,0.88)';
      ctx.fill();
      ctx.strokeStyle = '#ffb3b3';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      label(ctx, text, VIEW.width / 2, y + 22, 24, '#ffffff', 'center', 800);
    }
  }
  if (run.lastEventTimer > 0 && run.lastEventText) {
    const alpha = Math.min(1, run.lastEventTimer / 0.5);
    ctx.globalAlpha = alpha;
    ctx.font = '800 27px system-ui, sans-serif';
    const w = ctx.measureText(run.lastEventText).width + 48;
    const x = VIEW.width / 2 - w / 2;
    const y = 182;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 46, 12);
    ctx.fillStyle = 'rgba(12,60,44,0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.good;
    ctx.stroke();
    label(ctx, run.lastEventText, VIEW.width / 2, y + 24, 27, '#eafff3', 'center', 800);
    ctx.globalAlpha = 1;
  }
}

export function drawFlightHud(ctx, plane, run, muted, cameraProject, time) {
  drawCompassTape(ctx, plane);
  drawObjectiveCard(ctx, plane, run);
  drawScoreCard(ctx, run, muted);
  const knots = speedKnots(plane);
  drawTape(ctx, 18, 238, 250, knots, 20, (v) => `${v}`, 'AIRSPEED', 'KNOTS',
    FLIGHT.stallSpeed * 1.94384);
  const feet = altitudeFeet(plane);
  drawTape(ctx, VIEW.width - 110, 238, 250, feet, 200, (v) => `${v}`, 'ALTITUDE', 'FEET');
  // Radar-altimeter style height above ground under the altitude tape.
  const agl = Math.max(0, plane.y - Math.max(0, heightAt(plane.x, plane.z)));
  panel(ctx, VIEW.width - 110, 498, 92, 44, 10);
  label(ctx, 'ABOVE GND', VIEW.width - 64, 512, 9, PALETTE.hudDim);
  label(ctx, `${Math.round(agl)} m`, VIEW.width - 64, 530, 16,
    agl < 45 ? PALETTE.accent : PALETTE.hudText, 'center', 800);
  // Vertical speed chip under the speed tape.
  panel(ctx, 18, 498, 92, 44, 10);
  label(ctx, 'CLIMB', 64, 512, 9, PALETTE.hudDim);
  const vs = plane.verticalSpeed;
  label(ctx, `${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`, 64, 530, 15,
    vs < -9 ? PALETTE.bad : PALETTE.hudText, 'center', 800);
  drawGuidanceArrow(ctx, plane, run, cameraProject);
  drawInstrumentPanel(ctx, plane, run);
  drawWarnings(ctx, plane, run, time);
}

export { panel, label, drawBar };
