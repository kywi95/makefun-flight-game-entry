// Deterministic screenshot scenes (?shot=cover|rings|landing|title&seed=7).
// One job: park the real game in a good moment so screenshots are honest
// renders of actual gameplay state — same physics values, same HUD.

import { MISSIONS, startMission } from './missions.js';
import { createAircraft } from './aircraft.js';
import { RUNWAYS, heightAt } from './world.js';

function pose(state, missionIndex, spawn, tweak) {
  const mission = MISSIONS[missionIndex];
  state.selectedMission = missionIndex;
  state.run = startMission(mission);
  state.plane = createAircraft({ ...mission.spawn, ...spawn });
  Object.assign(state.plane, tweak.plane ?? {});
  state.run.index = tweak.objectiveIndex ?? 0;
  state.run.objectives.forEach((objective, i) => {
    objective.done = i < state.run.index;
  });
  state.run.score = tweak.score ?? 0;
  state.run.elapsed = tweak.elapsed ?? 0;
  state.run.ringsHit = tweak.ringsHit ?? state.run.index;
  state.run.carryingParcel = tweak.carryingParcel ?? false;
  state.run.lastEventText = tweak.eventText ?? '';
  state.run.lastEventTimer = tweak.eventText ? 2 : 0;
  state.mode = tweak.mode ?? 'flying';
  state.cameraMode = 'chase';
  state.time = tweak.time ?? 14.25;
  state.frozen = true;
}

export const SHOT_NAMES = ['cover', 'rings', 'landing', 'title'];

export function applyShotScene(state, name) {
  if (name === 'cover') {
    // Chase view over Tern Island: ring dead ahead, runway and harbour below,
    // instruments lit, gentle bank so the wing and roundels show.
    pose(state, 0,
      { x: -150, y: 318, z: -770, heading: 0.52, speed: 67, throttle: 0.72 },
      {
        objectiveIndex: 0, score: 0, elapsed: 18, ringsHit: 0,
        plane: { bank: -0.14, pitch: 0.03, fuel: 94, hull: 100, gearDown: false },
        time: 14.25,
      });
  } else if (name === 'rings') {
    // Hard bank between Pandan rings, parcel aboard, speed up.
    pose(state, 1,
      { x: 1610, y: 252, z: -862, heading: 1.93, speed: 74, throttle: 0.82 },
      {
        objectiveIndex: 1, score: 2260, elapsed: 96, ringsHit: 1, carryingParcel: true,
        plane: { bank: 0.48, pitch: -0.04, fuel: 63, hull: 92, gearDown: false },
        time: 22.6,
      });
  } else if (name === 'landing') {
    // Short final at Pandan Strip: gear down, flaps down, runway filling
    // the windscreen, houses and palms either side.
    const runway = RUNWAYS[1];
    const back = 540;
    const x = runway.x - Math.sin(runway.heading) * back;
    const z = runway.z - Math.cos(runway.heading) * back;
    const y = Math.max(6, heightAt(runway.x, runway.z)) + 66;
    pose(state, 1,
      { x, y, z, heading: runway.heading, speed: 39, throttle: 0.34 },
      {
        objectiveIndex: 2, score: 3410, elapsed: 188, ringsHit: 2,
        plane: {
          bank: 0.05, pitch: -0.045, fuel: 41, hull: 96,
          gearDown: true, flapsDown: true, verticalSpeed: -3.4,
        },
        time: 31.8,
      });
  } else if (name === 'title') {
    pose(state, 0,
      { x: -640, y: 360, z: -760, heading: 0.72, speed: 64, throttle: 0.66 },
      {
        objectiveIndex: 0, score: 0, elapsed: 0, mode: 'title',
        plane: { bank: 0.22, pitch: 0.02, fuel: 100, hull: 100 },
        time: 9.4,
      });
  }
  return SHOT_NAMES.includes(name);
}
