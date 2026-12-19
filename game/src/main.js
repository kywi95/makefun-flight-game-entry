// Lagoon Courier — main loop and game state machine.
// One job: wire input, physics, missions, rendering, HUD, screens and audio
// together; each of those lives in its own module with one clear job.

import { VIEW } from './config.js';
import { buildScenery } from './world.js';
import { createAircraft, setWarning } from './aircraft.js';
import { stepFlight } from './physics.js';
import { MISSIONS, startMission, checkObjective, stepMissionClock, currentObjective } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  makeCamera, project, drawSkyAndSea, drawTerrain, drawRunways,
  drawScenery, drawRings, drawPlaneShadow, drawAircraft, drawBirds,
  createParticles,
} from './render.js';
import { drawFlightHud } from './hud.js';
import { drawTitleScreen, drawPauseScreen, drawResultsScreen } from './screens.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;

const state = {
  mode: 'title', // title | flying | paused | results
  selectedMission: 0,
  plane: createAircraft({ x: -640, y: 360, z: -760, heading: 0.72, speed: 64, throttle: 0.66 }),
  run: startMission(MISSIONS[0]),
  cameraMode: 'chase',
  scenery: buildScenery(seed),
  particles: createParticles(),
  time: 0,
  shake: 0,
  frozen: false,
  clickRegions: [],
  stallHornTimer: 0,
};

const input = createInput(canvas);
const audio = createAudio();

function launchMission(index) {
  const mission = MISSIONS[index];
  state.selectedMission = index;
  state.run = startMission(mission);
  state.plane = createAircraft(mission.spawn);
  if (mission.fuelOverride) state.plane.fuel = mission.fuelOverride;
  state.mode = 'flying';
  state.cameraMode = 'chase';
  state.shake = 0;
  audio.unlock();
  audio.click();
}

function backToTitle() {
  state.mode = 'title';
  state.plane = createAircraft({ x: -640, y: 360, z: -760, heading: 0.72, speed: 64, throttle: 0.66 });
  state.run = startMission(MISSIONS[state.selectedMission]);
}

function handlePresses(presses) {
  for (const code of presses) {
    audio.unlock();
    if (code === 'KeyM') audio.toggleMute();
    if (state.mode === 'title') {
      if (code === 'Digit1') state.selectedMission = 0;
      if (code === 'Digit2') state.selectedMission = 1;
      if (code === 'Digit3') state.selectedMission = 2;
      if (code === 'Enter') launchMission(state.selectedMission);
    } else if (state.mode === 'flying') {
      if (code === 'KeyP' || code === 'Escape') state.mode = 'paused';
      if (code === 'KeyG') {
        state.plane.gearDown = !state.plane.gearDown;
        setWarning(state.plane, state.plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', 1.1);
        audio.click();
      }
      if (code === 'KeyF') {
        state.plane.flapsDown = !state.plane.flapsDown;
        setWarning(state.plane, state.plane.flapsDown ? 'FLAPS DOWN' : 'FLAPS UP', 1.1);
        audio.click();
      }
      if (code === 'KeyC') {
        state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
        audio.click();
      }
      if (code === 'KeyR') launchMission(state.selectedMission);
    } else if (state.mode === 'paused') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') state.mode = 'flying';
      if (code === 'KeyR') launchMission(state.selectedMission);
      if (code === 'KeyC') state.cameraMode = state.cameraMode === 'chase' ? 'cockpit' : 'chase';
    } else if (state.mode === 'results') {
      if (code === 'KeyR') launchMission(state.selectedMission);
      if (code === 'Enter') launchMission((state.selectedMission + 1) % MISSIONS.length);
      if (code === 'Escape') backToTitle();
    }
  }
}

function handleClick(click) {
  if (!click) return;
  audio.unlock();
  for (const region of state.clickRegions) {
    if (click.x >= region.x && click.x <= region.x + region.w &&
        click.y >= region.y && click.y <= region.y + region.h) {
      if (region.action === 'mission') {
        if (state.selectedMission === region.index) launchMission(region.index);
        else { state.selectedMission = region.index; audio.click(); }
      }
      if (region.action === 'restart') launchMission(state.selectedMission);
      if (region.action === 'next') launchMission((state.selectedMission + 1) % MISSIONS.length);
      if (region.action === 'title') backToTitle();
      return;
    }
  }
  // Clicking anywhere else on the title screen takes off.
  if (state.mode === 'title') launchMission(state.selectedMission);
}

function reactToGroundEvents(events) {
  for (const event of events) {
    if (event.type === 'touchdown') {
      audio.thump(event.impact > 4);
      state.shake = Math.max(state.shake, Math.min(7, event.impact * 1.1));
      state.particles.burst(state.plane.x, state.plane.y, state.plane.z, '#e8dcc0', 16, 15);
      const objective = currentObjective(state.run);
      if (!objective || objective.kind !== 'land' || objective.runway !== event.runway) {
        // Touch-and-go at a friendly strip: refuel and patch up a little.
        if (state.plane.speed < 20 && state.run.elapsed > 4) {
          if (state.plane.fuel < 96 || state.plane.hull < 96) {
            state.plane.fuel = Math.min(100, state.plane.fuel + 55);
            state.plane.hull = Math.min(100, state.plane.hull + 30);
            state.run.lastEventText = `${event.runway.name}: refuelled & patched`;
            state.run.lastEventTimer = 2.6;
          }
        }
      }
    }
    if (event.type === 'crash') {
      audio.crash();
      state.shake = 14;
      state.particles.burst(state.plane.x, state.plane.y + 2, state.plane.z, '#ff9a4a', 34, 34);
      state.particles.burst(state.plane.x, state.plane.y + 2, state.plane.z, '#5a5a5a', 20, 20);
    }
    if (event.type === 'ditch') {
      state.particles.burst(state.plane.x, state.plane.y + 1, state.plane.z, '#bfe9f7', 12, 13);
    }
  }
}

function stepFlying(dt) {
  const controls = input.controls();
  const substeps = 2;
  const subDt = dt / substeps;
  let groundEvents = [];
  for (let i = 0; i < substeps; i++) {
    groundEvents = groundEvents.concat(stepFlight(state.plane, controls, subDt));
  }
  reactToGroundEvents(groundEvents);

  const objectiveEvent = checkObjective(state.run, state.plane, groundEvents);
  if (objectiveEvent) {
    state.run.lastEventText = objectiveEvent.text;
    state.run.lastEventTimer = 2.8;
    const objective = state.run.objectives[state.run.index - 1];
    if (objective && objective.kind !== 'land') {
      state.particles.burst(objective.x, objective.y, objective.z, '#ffb43a', 36, 34);
      state.particles.burst(objective.x, objective.y, objective.z, '#53e0a0', 18, 24);
    }
    if (objectiveEvent.type === 'pickup') audio.pickup();
    else if (objectiveEvent.type === 'drop') audio.delivery();
    else if (objectiveEvent.type === 'land') audio.delivery();
    else audio.ringChime(objectiveEvent.centering ?? 0.5);
  }

  if (state.plane.stalled) {
    state.stallHornTimer -= dt;
    if (state.stallHornTimer <= 0) {
      audio.stallHorn();
      state.stallHornTimer = 0.85;
    }
  }

  const verdict = stepMissionClock(state.run, state.plane, dt);
  if (verdict === 'won') {
    state.mode = 'results';
    audio.fanfare();
  } else if (verdict === 'lost') {
    state.mode = 'results';
    audio.crash();
  }
  audio.updateEngine(state.plane.throttle, state.plane.speed, state.mode === 'flying');
}

function stepTitleFlyby(dt) {
  // A lazy circuit over the lagoon behind the title cards.
  const plane = state.plane;
  const centreAngle = Math.atan2(plane.x, plane.z);
  plane.heading = centreAngle + Math.PI / 2 + 0.12;
  plane.bank = 0.24;
  plane.pitch = 0.015;
  plane.speed = 62;
  plane.y = 355 + Math.sin(state.time * 0.24) * 26;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.propAngle += dt * 34;
  audio.updateEngine(0, 0, false);
}

function drawWorld() {
  const camera = makeCamera(state.plane, state.cameraMode);
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawSkyAndSea(ctx, camera, state.time);
  drawTerrain(ctx, camera, state.time);
  drawRunways(ctx, camera, state.time);
  drawScenery(ctx, camera, state.scenery, state.time);
  drawBirds(ctx, camera, state.time);
  if (state.mode !== 'title') drawRings(ctx, camera, state.run, state.plane, state.time);
  state.particles.draw(ctx, camera);
  drawPlaneShadow(ctx, camera, state.plane);
  drawAircraft(ctx, state.plane, state.cameraMode, state.time, state.run.carryingParcel);
  ctx.restore();
  return camera;
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (nowMs - (frame.lastMs ?? nowMs)) / 1000));
  frame.lastMs = nowMs;

  handlePresses(input.drainPresses());
  handleClick(input.takeClick());

  if (!state.frozen) {
    state.time += dt;
    state.shake = Math.max(0, state.shake - dt * 26);
    state.particles.update(dt);
    if (state.mode === 'flying') stepFlying(dt);
    else if (state.mode === 'title') stepTitleFlyby(dt);
    else audio.updateEngine(0, 0, false);
  }

  const camera = drawWorld();
  state.clickRegions = [];
  if (state.mode === 'title') {
    state.clickRegions = drawTitleScreen(ctx, state.selectedMission, state.time);
  } else {
    drawFlightHud(ctx, state.plane, state.run, audio.muted,
      (x, y, z) => project(camera, x, y, z), state.time);
    if (state.mode === 'paused') drawPauseScreen(ctx);
    if (state.mode === 'results') {
      state.clickRegions = drawResultsScreen(ctx, state.run, state.plane);
    }
  }
  if (!window.__lagoonReady) window.__lagoonReady = true;
}

// Screenshot scenes park the real game in a chosen moment, frozen.
const shot = params.get('shot');
if (shot) applyShotScene(state, shot);

requestAnimationFrame(frame);
