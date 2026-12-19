// Rendering: sky, sea, island terrain mesh, runways, rings, scenery, plane.
// One job: draw the 3D world on a 2D canvas with a painter's-algorithm camera.
// No libraries: every polygon is projected by hand from world metres.

import { PALETTE, VIEW } from './config.js';
import { heightAt, runwayLocal, RUNWAYS } from './world.js';

const FOCAL = 625; // pixels; about a 60 degree vertical field of view

export function makeCamera(plane, mode) {
  const chase = mode !== 'cockpit';
  const camPitch = plane.pitch * (chase ? 0.5 : 0.92) - (chase ? 0.06 : 0);
  const camRoll = plane.bank * (chase ? 0.45 : 0.8);
  const back = chase ? 34 : 0;
  const lift = chase ? 11 : 2.2;
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  const pos = {
    x: plane.x - sinH * back,
    y: plane.y + lift,
    z: plane.z - cosH * back,
  };
  const fwd = {
    x: sinH * Math.cos(camPitch),
    y: Math.sin(camPitch),
    z: cosH * Math.cos(camPitch),
  };
  const right0 = { x: cosH, y: 0, z: -sinH };
  const up0 = {
    x: fwd.y * right0.z - fwd.z * right0.y,
    y: fwd.z * right0.x - fwd.x * right0.z,
    z: fwd.x * right0.y - fwd.y * right0.x,
  };
  const cosR = Math.cos(camRoll);
  const sinR = Math.sin(camRoll);
  const right = {
    x: right0.x * cosR - up0.x * sinR,
    y: right0.y * cosR - up0.y * sinR,
    z: right0.z * cosR - up0.z * sinR,
  };
  const up = {
    x: right0.x * sinR + up0.x * cosR,
    y: right0.y * sinR + up0.y * cosR,
    z: right0.z * sinR + up0.z * cosR,
  };
  return { pos, fwd, right, up, pitch: camPitch, roll: camRoll, mode };
}

// World point -> camera space {cx right, cy up, cz forward}.
export function toCamera(camera, x, y, z) {
  const dx = x - camera.pos.x;
  const dy = y - camera.pos.y;
  const dz = z - camera.pos.z;
  return {
    cx: dx * camera.right.x + dy * camera.right.y + dz * camera.right.z,
    cy: dx * camera.up.x + dy * camera.up.y + dz * camera.up.z,
    cz: dx * camera.fwd.x + dy * camera.fwd.y + dz * camera.fwd.z,
  };
}

export function project(camera, x, y, z) {
  const c = toCamera(camera, x, y, z);
  if (c.cz < 4) return null;
  return {
    x: VIEW.width / 2 + (c.cx / c.cz) * FOCAL,
    y: VIEW.height / 2 - (c.cy / c.cz) * FOCAL,
    depth: c.cz,
    scale: FOCAL / c.cz,
  };
}

// Clip a camera-space polygon against the near plane, then project it.
function drawWorldPolygon(ctx, camera, points, fill, stroke = null) {
  let poly = points.map((p) => toCamera(camera, p.x, p.y, p.z));
  const clipped = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const aIn = a.cz >= 6;
    const bIn = b.cz >= 6;
    if (aIn) clipped.push(a);
    if (aIn !== bIn) {
      const t = (6 - a.cz) / (b.cz - a.cz);
      clipped.push({
        cx: a.cx + (b.cx - a.cx) * t,
        cy: a.cy + (b.cy - a.cy) * t,
        cz: 6,
      });
    }
  }
  poly = clipped;
  if (poly.length < 3) return false;
  ctx.beginPath();
  poly.forEach((c, i) => {
    const sx = VIEW.width / 2 + (c.cx / c.cz) * FOCAL;
    const sy = VIEW.height / 2 - (c.cy / c.cz) * FOCAL;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
    // Stroke in the fill colour seals antialiasing seams between terrain quads.
    ctx.strokeStyle = fill;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  return true;
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function mixColour(rgb, targetHex, amount) {
  const n = parseInt(targetHex.slice(1), 16);
  const parts = rgb.match(/\d+/g).map(Number);
  const r = Math.round(parts[0] + (((n >> 16) & 255) - parts[0]) * amount);
  const g = Math.round(parts[1] + (((n >> 8) & 255) - parts[1]) * amount);
  const b = Math.round(parts[2] + ((n & 255) - parts[2]) * amount);
  return `rgb(${r},${g},${b})`;
}

// depth drives a haze blend so the mesh edge melts into the horizon sea.
function terrainColour(h, slope, cellHash, time, depth) {
  let colour;
  if (h < -6) colour = shade(PALETTE.seaDeep, 0.96 + cellHash * 0.07);
  else if (h < 0.5) {
    const shimmer = 0.97 + 0.05 * Math.sin(time * 1.6 + cellHash * 40);
    colour = shade(PALETTE.seaShallow, shimmer);
  } else if (h < 4) colour = shade(PALETTE.sand, 0.96 + cellHash * 0.06);
  else if (slope > 0.85) colour = shade(PALETTE.rock, 0.9 + cellHash * 0.16);
  else if (h > 150) colour = shade(PALETTE.peak, 0.94 + cellHash * 0.1);
  else if (h > 85) colour = shade(PALETTE.forest, 0.92 + cellHash * 0.14);
  else if (h > 38) colour = shade(PALETTE.grassHigh, 0.94 + cellHash * 0.11);
  else colour = shade(PALETTE.grassLow, 0.95 + cellHash * 0.1);
  const haze = Math.min(0.82, Math.max(0, (depth - 700) / 2600));
  return haze > 0.01 ? mixColour(colour, '#b7dcea', haze) : colour;
}

export function drawSkyAndSea(ctx, camera, time) {
  const horizonY = VIEW.height / 2 + Math.tan(camera.pitch) * FOCAL;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(60, horizonY));
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Sun, fixed over the western lagoon, with a warm glow.
  const sunDir = { x: -0.62, y: 0.34, z: 0.55 };
  const sunPoint = project(camera,
    camera.pos.x + sunDir.x * 6000,
    camera.pos.y + sunDir.y * 6000,
    camera.pos.z + sunDir.z * 6000);
  if (sunPoint && sunPoint.x > -300 && sunPoint.x < VIEW.width + 300) {
    const glow = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 8, sunPoint.x, sunPoint.y, 260);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.18, 'rgba(255,214,140,0.55)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunPoint.x - 270, sunPoint.y - 270, 540, 540);
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
  }

  // Distant sea below the horizon; the terrain mesh draws over the near part.
  const sea = ctx.createLinearGradient(0, Math.min(horizonY, VIEW.height), 0, VIEW.height);
  sea.addColorStop(0, '#b7dcea');
  sea.addColorStop(0.18, '#6fb8cc');
  sea.addColorStop(0.55, PALETTE.seaShallow);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea;
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.rotate(camera.roll);
  ctx.fillRect(-VIEW.width, horizonY - VIEW.height / 2, VIEW.width * 2, VIEW.height * 1.6);
  ctx.restore();
  return horizonY;
}

export function drawTerrain(ctx, camera, time) {
  const step = 72;
  const cells = 31;
  const originX = Math.round(camera.pos.x / step) * step;
  const originZ = Math.round(camera.pos.z / step) * step;
  const heights = [];
  for (let j = -cells; j <= cells; j++) {
    const row = [];
    for (let i = -cells; i <= cells; i++) {
      row.push(heightAt(originX + i * step, originZ + j * step));
    }
    heights.push(row);
  }
  const quads = [];
  for (let j = 0; j < cells * 2; j++) {
    for (let i = 0; i < cells * 2; i++) {
      const x0 = originX + (i - cells) * step;
      const z0 = originZ + (j - cells) * step;
      const h00 = heights[j][i];
      const h10 = heights[j][i + 1];
      const h11 = heights[j + 1][i + 1];
      const h01 = heights[j + 1][i];
      const cx = x0 + step / 2;
      const cz = z0 + step / 2;
      const cam = toCamera(camera, cx, Math.max(h00, h10, h11, h01), cz);
      if (cam.cz < -step) continue;
      // Skip quads far outside the view cone to save fill time.
      if (cam.cz > 40 && Math.abs(cam.cx) > cam.cz * 1.45) continue;
      const hAvg = (h00 + h10 + h11 + h01) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const hash = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;
      quads.push({
        depth: cam.cz,
        points: [
          { x: x0, y: Math.max(h00, -2), z: z0 },
          { x: x0 + step, y: Math.max(h10, -2), z: z0 },
          { x: x0 + step, y: Math.max(h11, -2), z: z0 + step },
          { x: x0, y: Math.max(h01, -2), z: z0 + step },
        ],
        colour: terrainColour(hAvg, slope, hash, time, cam.cz),
      });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const quad of quads) drawWorldPolygon(ctx, camera, quad.points, quad.colour);
}

function runwayPoint(runway, along, across, lift = 0.6) {
  const sin = Math.sin(runway.heading);
  const cos = Math.cos(runway.heading);
  const x = runway.x + along * sin + across * cos;
  const z = runway.z + along * cos - across * sin;
  return { x, y: heightAt(x, z) + lift, z };
}

export function drawRunways(ctx, camera, time) {
  for (const runway of RUNWAYS) {
    const centre = project(camera, runway.x, heightAt(runway.x, runway.z), runway.z);
    if (!centre || centre.depth > 4200) continue;
    const halfL = runway.length / 2;
    const halfW = runway.width / 2;
    drawWorldPolygon(ctx, camera, [
      runwayPoint(runway, -halfL, -halfW), runwayPoint(runway, halfL, -halfW),
      runwayPoint(runway, halfL, halfW), runwayPoint(runway, -halfL, halfW),
    ], '#3c454c');
    // Edge lines.
    for (const side of [-1, 1]) {
      drawWorldPolygon(ctx, camera, [
        runwayPoint(runway, -halfL, side * (halfW - 1.6), 0.8),
        runwayPoint(runway, halfL, side * (halfW - 1.6), 0.8),
        runwayPoint(runway, halfL, side * (halfW - 0.4), 0.8),
        runwayPoint(runway, -halfL, side * (halfW - 0.4), 0.8),
      ], '#f5f2e4');
    }
    // Threshold piano keys at both ends.
    for (const end of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        const a0 = end * (halfL - 26);
        const a1 = end * (halfL - 6);
        drawWorldPolygon(ctx, camera, [
          runwayPoint(runway, a0, k * 7 - 2.2, 0.85), runwayPoint(runway, a1, k * 7 - 2.2, 0.85),
          runwayPoint(runway, a1, k * 7 + 2.2, 0.85), runwayPoint(runway, a0, k * 7 + 2.2, 0.85),
        ], '#ffffff');
      }
    }
    // Centreline dashes.
    for (let a = -halfL + 50; a < halfL - 50; a += 56) {
      drawWorldPolygon(ctx, camera, [
        runwayPoint(runway, a, -1.1, 0.85), runwayPoint(runway, a + 30, -1.1, 0.85),
        runwayPoint(runway, a + 30, 1.1, 0.85), runwayPoint(runway, a, 1.1, 0.85),
      ], '#ffe9a8');
    }
    // Edge lights, gently pulsing so the strip reads from far away.
    const pulse = 0.65 + 0.35 * Math.sin(time * 3.2);
    for (let a = -halfL; a <= halfL; a += 62) {
      for (const side of [-1, 1]) {
        const p = runwayPoint(runway, a, side * (halfW + 3), 1.6);
        const s = project(camera, p.x, p.y, p.z);
        if (!s) continue;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(1.4, 2.6 * s.scale * 0.14), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,214,120,${pulse})`;
        ctx.fill();
      }
    }
    // Name board beside the threshold.
    const boardAt = runwayPoint(runway, -halfL + 24, halfW + 26, 7);
    const board = project(camera, boardAt.x, boardAt.y, boardAt.z);
    if (board && board.depth < 1500) {
      const w = Math.max(46, 30 * board.scale);
      ctx.fillStyle = 'rgba(10,26,36,0.85)';
      ctx.fillRect(board.x - w / 2, board.y - 13, w, 24);
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.strokeRect(board.x - w / 2, board.y - 13, w, 24);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 ${Math.max(9, Math.min(15, w / 7))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(runway.name.toUpperCase(), board.x, board.y);
    }
  }
}

function drawPalm(ctx, camera, palm, time) {
  const base = project(camera, palm.x, palm.h, palm.z);
  if (!base || base.depth > 1900) return;
  const sway = Math.sin(time * 1.3 + palm.phase) * 0.05;
  const topX = palm.x + (palm.lean + sway) * palm.size;
  const top = project(camera, topX, palm.h + palm.size, palm.z);
  if (!top) return;
  ctx.strokeStyle = '#7a5a38';
  ctx.lineWidth = Math.max(1, palm.size * 0.09 * base.scale);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(base.x + (top.x - base.x) * 0.3, (base.y + top.y) / 2, top.x, top.y);
  ctx.stroke();
  ctx.strokeStyle = '#2e7d46';
  ctx.lineWidth = Math.max(1, palm.size * 0.07 * base.scale);
  const frond = palm.size * 0.62 * base.scale;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + palm.phase;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.quadraticCurveTo(
      top.x + Math.cos(a) * frond * 0.7, top.y - frond * 0.42,
      top.x + Math.cos(a) * frond, top.y + frond * 0.28,
    );
    ctx.stroke();
  }
}

function drawHouse(ctx, camera, house) {
  const sin = Math.sin(house.heading);
  const cos = Math.cos(house.heading);
  const corner = (along, across, up) => ({
    x: house.x + along * sin + across * cos,
    y: house.h + up,
    z: house.z + along * cos - across * sin,
  });
  const hw = house.w / 2;
  const hd = house.d / 2;
  const t = house.tall;
  // Two visible walls plus a pitched roof; painter order inside is approximate.
  drawWorldPolygon(ctx, camera, [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, -hd, t), corner(-hw, -hd, t)], shade(house.wall, 0.82));
  drawWorldPolygon(ctx, camera, [corner(hw, -hd, 0), corner(hw, hd, 0), corner(hw, hd, t), corner(hw, -hd, t)], shade(house.wall, 0.95));
  drawWorldPolygon(ctx, camera, [corner(-hw, hd, 0), corner(-hw, -hd, 0), corner(-hw, -hd, t), corner(-hw, hd, t)], shade(house.wall, 1.02));
  drawWorldPolygon(ctx, camera, [corner(-hw - 2, -hd - 2, t), corner(hw + 2, -hd - 2, t), corner(hw + 2, 0, t + house.tall * 0.55), corner(-hw - 2, 0, t + house.tall * 0.55)], shade(house.roof, 0.9));
  drawWorldPolygon(ctx, camera, [corner(hw + 2, hd + 2, t), corner(-hw - 2, hd + 2, t), corner(-hw - 2, 0, t + house.tall * 0.55), corner(hw + 2, 0, t + house.tall * 0.55)], shade(house.roof, 1.08));
}

function drawBoat(ctx, camera, boat, time) {
  const bob = Math.sin(time * 1.4 + boat.phase) * 0.5;
  const centre = project(camera, boat.x, bob + 2, boat.z);
  if (!centre || centre.depth > 2400) return;
  const sin = Math.sin(boat.heading);
  const cos = Math.cos(boat.heading);
  const pt = (along, across, up) => ({
    x: boat.x + along * sin + across * cos,
    y: bob + up,
    z: boat.z + along * cos - across * sin,
  });
  const s = boat.size;
  drawWorldPolygon(ctx, camera, [pt(-s, -s * 0.28, 0), pt(s, 0, 0), pt(-s, s * 0.28, 0), pt(-s * 1.15, 0, 2.4)], '#8a4a32');
  const mastTop = project(camera, boat.x, bob + s * 1.5, boat.z);
  const bow = pt(s * 0.85, 0, 1);
  const stern = pt(-s * 0.9, 0, 1);
  const bowS = project(camera, bow.x, bow.y, bow.z);
  const sternS = project(camera, stern.x, stern.y, stern.z);
  if (mastTop && bowS && sternS) {
    ctx.beginPath();
    ctx.moveTo(mastTop.x, mastTop.y);
    ctx.lineTo(bowS.x, bowS.y);
    ctx.lineTo(sternS.x, sternS.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250,246,232,0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,50,0.5)';
    ctx.stroke();
  }
}

function drawLighthouse(ctx, camera, lighthouse, time) {
  const base = project(camera, lighthouse.x, lighthouse.h, lighthouse.z);
  if (!base || base.depth > 3200) return;
  const height = 58;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = lighthouse.h + (height / bands) * i;
    const y1 = lighthouse.h + (height / bands) * (i + 1);
    const w0 = 9 - i * 0.9;
    const w1 = 9 - (i + 1) * 0.9;
    drawWorldPolygon(ctx, camera, [
      { x: lighthouse.x - w0, y: y0, z: lighthouse.z },
      { x: lighthouse.x + w0, y: y0, z: lighthouse.z },
      { x: lighthouse.x + w1, y: y1, z: lighthouse.z },
      { x: lighthouse.x - w1, y: y1, z: lighthouse.z },
    ], i % 2 ? '#f3ead8' : '#c94f3d');
  }
  const lamp = project(camera, lighthouse.x, lighthouse.h + height + 5, lighthouse.z);
  if (lamp) {
    const sweep = 0.5 + 0.5 * Math.sin(time * 1.8);
    const glow = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 60);
    glow.addColorStop(0, `rgba(255,240,180,${0.75 * sweep + 0.2})`);
    glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lamp.x - 62, lamp.y - 62, 124, 124);
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, Math.max(3, 5 * lamp.scale), 0, Math.PI * 2);
    ctx.fillStyle = '#fff0b4';
    ctx.fill();
  }
}

function drawCloud(ctx, camera, cloud, time) {
  const driftX = cloud.x + Math.sin(time * 0.01 + cloud.seed) * 60;
  const centre = project(camera, driftX, cloud.y, cloud.z);
  if (!centre || centre.depth > 5200) return;
  const w = cloud.size * centre.scale;
  if (w < 8 || w > 540) return; // too far to read, or so close it whites out the sky
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  for (let i = 0; i < cloud.puffs; i++) {
    const t = cloud.puffs === 1 ? 0 : i / (cloud.puffs - 1) - 0.5;
    const puffW = w * (0.4 - Math.abs(t) * 0.2);
    const puffH = puffW * 0.52;
    ctx.beginPath();
    ctx.ellipse(
      centre.x + t * w * 0.85,
      centre.y + Math.sin(cloud.seed + i * 2.1) * puffH * 0.35,
      puffW / 2, puffH / 2, 0, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(210,228,240,0.5)';
  ctx.beginPath();
  ctx.ellipse(centre.x, centre.y + w * 0.055, w * 0.42, w * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawScenery(ctx, camera, scenery, time) {
  const items = [];
  for (const palm of scenery.palms) {
    const c = toCamera(camera, palm.x, palm.h, palm.z);
    if (c.cz > 10 && c.cz < 1900) items.push({ depth: c.cz, draw: () => drawPalm(ctx, camera, palm, time) });
  }
  for (const house of scenery.houses) {
    const c = toCamera(camera, house.x, house.h, house.z);
    if (c.cz > 10 && c.cz < 2600) items.push({ depth: c.cz, draw: () => drawHouse(ctx, camera, house) });
  }
  for (const boat of scenery.boats) {
    const c = toCamera(camera, boat.x, 0, boat.z);
    if (c.cz > 10 && c.cz < 2400) items.push({ depth: c.cz, draw: () => drawBoat(ctx, camera, boat, time) });
  }
  const lh = toCamera(camera, scenery.lighthouse.x, scenery.lighthouse.h, scenery.lighthouse.z);
  if (lh.cz > 10) items.push({ depth: lh.cz, draw: () => drawLighthouse(ctx, camera, scenery.lighthouse, time) });
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();
  // Clouds last among scenery: they are high and translucent.
  const clouds = scenery.clouds
    .map((cloud) => ({ cloud, depth: toCamera(camera, cloud.x, cloud.y, cloud.z).cz }))
    .filter((entry) => entry.depth > 60)
    .sort((a, b) => b.depth - a.depth);
  for (const entry of clouds) drawCloud(ctx, camera, entry.cloud, time);
}

// Rings stand across the flight path: the ring plane faces the previous point.
export function drawRings(ctx, camera, run, plane, time) {
  const objectives = run.objectives;
  objectives.forEach((objective, i) => {
    if (objective.kind === 'land') return;
    const isNext = i === run.index;
    const centre = project(camera, objective.x, objective.y, objective.z);
    if (!centre) return;
    const prev = i === 0
      ? run.mission.spawn
      : (objectives[i - 1].kind === 'land'
        ? { x: objectives[i - 1].runway.x, y: 80, z: objectives[i - 1].runway.z }
        : objectives[i - 1]);
    let nx = objective.x - prev.x;
    let ny = objective.y - (prev.y ?? 200);
    let nz = objective.z - prev.z;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    // Two axes spanning the ring plane.
    let ux = -nz; let uy = 0; let uz = nx;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uz /= ul;
    const vx = ny * uz - nz * uy;
    const vy = nz * ux - nx * uz;
    const vz = nx * uy - ny * ux;

    const pulse = isNext ? 1 + Math.sin(time * 4) * 0.03 : 1;
    const radius = objective.radius * pulse;
    const segments = 44;
    const points = [];
    for (let sIdx = 0; sIdx <= segments; sIdx++) {
      const a = (sIdx / segments) * Math.PI * 2;
      const px = objective.x + (ux * Math.cos(a) + vx * Math.sin(a)) * radius;
      const py = objective.y + (uy * Math.cos(a) + vy * Math.sin(a)) * radius;
      const pz = objective.z + (uz * Math.cos(a) + vz * Math.sin(a)) * radius;
      points.push(project(camera, px, py, pz));
    }
    if (points.some((p) => !p)) return;

    const colour = objective.done
      ? PALETTE.ringDone
      : isNext ? PALETTE.ringNext : PALETTE.ringLater;
    // Soft fill so the target reads at a glance, strongest for the next ring.
    ctx.beginPath();
    points.forEach((p, sIdx) => (sIdx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = isNext ? 'rgba(255,180,58,0.13)' : 'rgba(190,235,245,0.05)';
    if (!objective.done) ctx.fill();
    ctx.lineWidth = Math.max(2, radius * 0.14 * centre.scale);
    ctx.strokeStyle = colour;
    ctx.shadowColor = isNext ? 'rgba(255,150,40,0.9)' : 'transparent';
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Inner rim for a built, torus-like feel.
    ctx.beginPath();
    points.forEach((p, sIdx) => {
      const ix = centre.x + (p.x - centre.x) * 0.86;
      const iy = centre.y + (p.y - centre.y) * 0.86;
      if (sIdx === 0) ctx.moveTo(ix, iy); else ctx.lineTo(ix, iy);
    });
    ctx.closePath();
    ctx.lineWidth = Math.max(1, radius * 0.045 * centre.scale);
    ctx.strokeStyle = isNext ? 'rgba(255,240,210,0.95)' : 'rgba(230,248,252,0.55)';
    ctx.stroke();
    // Marker lights around the rim.
    for (let sIdx = 0; sIdx < 8; sIdx++) {
      const p = points[Math.floor((sIdx / 8) * segments)];
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, radius * 0.05 * centre.scale), 0, Math.PI * 2);
      ctx.fillStyle = isNext && Math.sin(time * 6 + sIdx) > 0 ? '#fff6da' : colour;
      ctx.fill();
    }
    if (isNext) {
      const dist = Math.round(Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z));
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,26,36,0.75)';
      const label = `${objective.name} · ${dist} m`;
      const w = ctx.measureText(label).width + 18;
      ctx.fillRect(centre.x - w / 2, centre.y - radius * centre.scale - 34, w, 23);
      ctx.fillStyle = '#ffe2ae';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, centre.x, centre.y - radius * centre.scale - 22);
    }
  });
}

export function drawPlaneShadow(ctx, camera, plane) {
  const ground = Math.max(0, heightAt(plane.x, plane.z));
  const heightAbove = plane.y - ground;
  if (heightAbove > 420) return;
  const s = project(camera, plane.x, ground + 0.7, plane.z);
  if (!s) return;
  const size = Math.max(6, 26 * s.scale * (1 - heightAbove / 700));
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, size, size * 0.32, -plane.bank * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(8,30,40,${Math.max(0.06, 0.34 - heightAbove / 1400)})`;
  ctx.fill();
}

// The Kestrel K-2 from behind and above: cream fuselage, orange wingtips,
// glass canopy, spinning prop disc, gear and parcel crate when carried.
export function drawAircraft(ctx, plane, mode, time, carryingParcel) {
  if (mode === 'cockpit') {
    drawCockpitFrame(ctx, plane, time);
    return;
  }
  const cx = VIEW.width / 2;
  const cy = VIEW.height * 0.685 + Math.sin(plane.pitch) * -46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.82);
  const bob = Math.sin(time * 7) * 1.6;
  ctx.translate(0, bob);
  ctx.scale(0.82, 0.82);

  const wingSpan = 408;
  const wingY = -6;
  // Main wing with sweep, aileron lines and orange tips.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, wingY - 26);
    ctx.lineTo(side * wingSpan / 2, wingY - 52);
    ctx.lineTo(side * wingSpan / 2, wingY - 16);
    ctx.lineTo(side * 20, wingY + 26);
    ctx.closePath();
    const wingGrad = ctx.createLinearGradient(0, wingY - 56, 0, wingY + 30);
    wingGrad.addColorStop(0, '#fdf6e3');
    wingGrad.addColorStop(1, '#e3d3ae');
    ctx.fillStyle = wingGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Orange tip cap.
    ctx.beginPath();
    ctx.moveTo(side * (wingSpan / 2 - 44), wingY - 47);
    ctx.lineTo(side * wingSpan / 2, wingY - 52);
    ctx.lineTo(side * wingSpan / 2, wingY - 16);
    ctx.lineTo(side * (wingSpan / 2 - 44), wingY - 13);
    ctx.closePath();
    ctx.fillStyle = '#f2762e';
    ctx.fill();
    // Aileron hinge line.
    ctx.beginPath();
    ctx.moveTo(side * 60, wingY + 12);
    ctx.lineTo(side * (wingSpan / 2 - 12), wingY - 22);
    ctx.strokeStyle = 'rgba(90,70,40,0.4)';
    ctx.stroke();
    // Roundel.
    ctx.beginPath();
    ctx.arc(side * 108, wingY - 14, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#1d6f8e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 108, wingY - 14, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f2df';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 108, wingY - 14, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#f2762e';
    ctx.fill();
    // Nav light: red left, green right, strobing.
    const blink = Math.sin(time * 5.2) > 0.55;
    ctx.beginPath();
    ctx.arc(side * (wingSpan / 2 - 3), wingY - 34, blink ? 6 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4444' : '#39e07a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = blink ? 16 : 5;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Tailplane.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, 78);
    ctx.lineTo(side * 82, 62);
    ctx.lineTo(side * 82, 82);
    ctx.lineTo(side * 12, 96);
    ctx.closePath();
    ctx.fillStyle = '#f3e8cc';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.5)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 58, 66);
    ctx.lineTo(side * 82, 62);
    ctx.lineTo(side * 82, 82);
    ctx.lineTo(side * 58, 84);
    ctx.closePath();
    ctx.fillStyle = '#f2762e';
    ctx.fill();
  }

  // Fuselage: tapered body from prop hub to tail cone.
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(24, -104, 30, -62, 28, -18);
  ctx.bezierCurveTo(26, 34, 16, 78, 7, 104);
  ctx.lineTo(-7, 104);
  ctx.bezierCurveTo(-16, 78, -26, 34, -28, -18);
  ctx.bezierCurveTo(-30, -62, -24, -104, 0, -118);
  const bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
  bodyGrad.addColorStop(0, '#d9c69c');
  bodyGrad.addColorStop(0.38, '#fdf6e3');
  bodyGrad.addColorStop(0.62, '#f7ecd2');
  bodyGrad.addColorStop(1, '#cbb586');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,0.6)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Cheatline stripe.
  ctx.beginPath();
  ctx.moveTo(-27, -34);
  ctx.quadraticCurveTo(0, -22, 27, -34);
  ctx.lineTo(26, -12);
  ctx.quadraticCurveTo(0, -2, -26, -12);
  ctx.closePath();
  ctx.fillStyle = '#1d6f8e';
  ctx.fill();

  // Vertical fin rising toward the camera at the tail.
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(4, 96, 3, 118);
  ctx.lineTo(-3, 118);
  ctx.quadraticCurveTo(-4, 96, 0, 58);
  ctx.fillStyle = '#f2762e';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,50,20,0.6)';
  ctx.stroke();

  // Glass canopy with a sky reflection streak.
  ctx.beginPath();
  ctx.ellipse(0, -46, 17, 34, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-16, -78, 16, -14);
  glass.addColorStop(0, '#bfe9f7');
  glass.addColorStop(0.45, '#3d7ea6');
  glass.addColorStop(1, '#173d54');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,70,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-6, -58, 5, 16, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
  // Pilot helmet dot inside the glass.
  ctx.beginPath();
  ctx.arc(0, -38, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c14e';
  ctx.fill();

  // Parcel crate strapped behind the canopy on delivery runs.
  if (carryingParcel) {
    ctx.fillStyle = '#b07a45';
    ctx.fillRect(-15, 6, 30, 26);
    ctx.strokeStyle = '#7a5228';
    ctx.lineWidth = 2;
    ctx.strokeRect(-15, 6, 30, 26);
    ctx.beginPath();
    ctx.moveTo(-15, 19); ctx.lineTo(15, 19);
    ctx.moveTo(0, 6); ctx.lineTo(0, 32);
    ctx.stroke();
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(-8, 12, 16, 9);
  }

  // Landing gear legs and wheels.
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#4a4238';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side * 34, 14);
      ctx.lineTo(side * 52, 52);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * 54, 60, 9, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#22282c';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(side * 54, 60, 4, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#cfd8dc';
      ctx.fill();
    }
    ctx.strokeStyle = '#4a4238';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.lineTo(0, -62);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -56, 6, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#22282c';
    ctx.fill();
  }

  // Propeller: blurred disc plus two blades frozen by the strobe of the eye.
  ctx.beginPath();
  ctx.ellipse(0, -122, 74, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,48,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,48,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const bladeA = plane.propAngle;
  ctx.strokeStyle = 'rgba(30,32,36,0.75)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -70, -122 + Math.sin(bladeA) * -11);
  ctx.lineTo(Math.cos(bladeA) * 70, -122 + Math.sin(bladeA) * 11);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -122, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#f2762e';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,50,20,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Exhaust shimmer dots.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 3; i++) {
    const t = (time * 2.4 + i / 3) % 1;
    ctx.beginPath();
    ctx.arc(Math.sin(time * 9 + i) * 5, 112 + t * 34, 3 + t * 7, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35 * (1 - t);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawCockpitFrame(ctx, plane, time) {
  // Nose cowling and prop ahead, canopy pillars at the edges.
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height);
  ctx.rotate(plane.bank * 0.25);
  ctx.beginPath();
  ctx.moveTo(-190, 0);
  ctx.quadraticCurveTo(-120, -150, 0, -168);
  ctx.quadraticCurveTo(120, -150, 190, 0);
  ctx.closePath();
  const cowl = ctx.createLinearGradient(0, -170, 0, 0);
  cowl.addColorStop(0, '#fdf6e3');
  cowl.addColorStop(1, '#cbb586');
  ctx.fillStyle = cowl;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,0.6)';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -176, 150, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,48,0.18)';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(16,34,46,0.9)';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(6, VIEW.height);
  ctx.quadraticCurveTo(70, VIEW.height * 0.42, 150, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(VIEW.width - 6, VIEW.height);
  ctx.quadraticCurveTo(VIEW.width - 70, VIEW.height * 0.42, VIEW.width - 150, 0);
  ctx.stroke();
  void time;
}

// Simple particle pool for ring bursts and touchdown dust.
export function createParticles() {
  const pool = [];
  return {
    burst(x, y, z, colour, count = 26, speed = 26) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const up = (Math.random() - 0.3) * speed;
        pool.push({
          x, y, z,
          vx: Math.cos(a) * speed * (0.4 + Math.random() * 0.6),
          vy: up,
          vz: Math.sin(a) * speed * (0.4 + Math.random() * 0.6),
          life: 0.9 + Math.random() * 0.5,
          age: 0,
          colour,
          size: 1.6 + Math.random() * 2.2,
        });
      }
    },
    update(dt) {
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.age += dt;
        if (p.age > p.life) { pool.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 12 * dt;
      }
    },
    draw(ctx, camera) {
      for (const p of pool) {
        const s = project(camera, p.x, p.y, p.z);
        if (!s) continue;
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(1, p.size * s.scale * 0.35), 0, Math.PI * 2);
        ctx.fillStyle = p.colour;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

export function drawBirds(ctx, camera, time) {
  // A loose skein of terns circling the harbour, for life in the sky.
  for (let i = 0; i < 7; i++) {
    const a = time * 0.07 + i * 0.55;
    const x = 760 + Math.cos(a) * (260 + i * 26);
    const z = -520 + Math.sin(a) * (260 + i * 26);
    const y = 210 + Math.sin(time * 0.6 + i) * 14;
    const s = project(camera, x, y, z);
    if (!s || s.depth > 1800) continue;
    const flap = Math.sin(time * 9 + i * 1.7) * 5 * s.scale * 0.2;
    const w = 9 * s.scale * 0.2;
    ctx.strokeStyle = 'rgba(30,50,66,0.8)';
    ctx.lineWidth = Math.max(1, 1.6 * s.scale * 0.2);
    ctx.beginPath();
    ctx.moveTo(s.x - w, s.y + flap);
    ctx.quadraticCurveTo(s.x - w * 0.4, s.y - 3, s.x, s.y);
    ctx.quadraticCurveTo(s.x + w * 0.4, s.y - 3, s.x + w, s.y + flap);
    ctx.stroke();
  }
}

export { runwayLocal };
