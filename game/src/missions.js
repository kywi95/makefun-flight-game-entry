// Missions and objectives: ring runs, a parcel delivery, and a dusk landing.
// One job: define what "done" means and score how well the pilot did it.

import { SCORE } from './config.js';
import { RUNWAYS } from './world.js';

function ring(name, x, y, z, radius = 46) {
  return { kind: 'ring', name, x, y, z, radius, done: false };
}

export const MISSIONS = [
  {
    id: 'ring-run',
    title: 'Mission 1 — Lagoon Ring Run',
    brief: 'Thread all 8 courier rings around Tern and Pandan before the clock runs out. Dead-centre passes pay double.',
    timeLimit: 240,
    spawn: { x: -520, y: 300, z: -980, heading: 0.35, speed: 66, throttle: 0.7 },
    objectives: () => [
      ring('Ring 1 · Tern South', 60, 300, -420),
      ring('Ring 2 · Over the Field', 160, 340, 260),
      ring('Ring 3 · Lighthouse Turn', 880, 320, 700),
      ring('Ring 4 · Pandan Approach', 1560, 360, 760),
      ring('Ring 5 · Pandan Peak', 2140, 430, 1080),
      ring('Ring 6 · Mango Crossing', 2320, 340, -520),
      ring('Ring 7 · Harbour Gate', 820, 260, -760),
      ring('Ring 8 · Home Straight', 40, 280, -260),
    ],
  },
  {
    id: 'parcel',
    title: 'Mission 2 — Parcel Delivery',
    brief: 'Scoop the mail sack low over Tern Harbour, drop it through the Mango Jetty ring, then land at Pandan Strip.',
    timeLimit: 300,
    spawn: { x: -700, y: 320, z: -700, heading: 0.9, speed: 64, throttle: 0.68 },
    objectives: () => [
      { ...ring('Pick up the mail sack', 760, 150, -520, 58), kind: 'pickup' },
      { ...ring('Drop at Mango Jetty', 2050, 190, -1050, 58), kind: 'drop' },
      { kind: 'land', name: 'Land at Pandan Strip', runway: RUNWAYS[1], done: false },
    ],
  },
  {
    id: 'dusk-landing',
    title: 'Mission 3 — Dusk Landing',
    brief: 'You start high over Kite Rock with half a tank. Glide the circuit and put her down gently at Sago Airfield.',
    timeLimit: 210,
    spawn: { x: -1900, y: 620, z: 1500, heading: 1.15, speed: 58, throttle: 0.4 },
    fuelOverride: 46,
    objectives: () => [
      ring('Ring 1 · Kite Rock Gate', -1300, 520, 1750, 56),
      ring('Ring 2 · Sago Downwind', 120, 420, 2380, 56),
      { kind: 'land', name: 'Land at Sago Airfield', runway: RUNWAYS[2], done: false },
    ],
  },
];

export function startMission(mission) {
  return {
    mission,
    objectives: mission.objectives(),
    index: 0,
    score: 0,
    elapsed: 0,
    finished: false,
    won: false,
    carryingParcel: false,
    lastEventText: '',
    lastEventTimer: 0,
    ringsHit: 0,
    bestLanding: 0,
  };
}

export function currentObjective(run) {
  return run.objectives[run.index] ?? null;
}

// Where the guidance arrow should point, in world coordinates.
export function objectivePoint(objective) {
  if (!objective) return null;
  if (objective.kind === 'land') {
    return { x: objective.runway.x, y: 60, z: objective.runway.z, label: objective.runway.name };
  }
  return { x: objective.x, y: objective.y, z: objective.z, label: objective.name };
}

// Check the plane against the current objective; returns an event or null.
export function checkObjective(run, plane, groundEvents) {
  const objective = currentObjective(run);
  if (!objective || run.finished) return null;

  if (objective.kind === 'ring' || objective.kind === 'pickup' || objective.kind === 'drop') {
    const dist = Math.hypot(plane.x - objective.x, plane.y - objective.y, plane.z - objective.z);
    if (dist < objective.radius) {
      const centering = Math.max(0, 1 - dist / objective.radius);
      let gained = Math.round(SCORE.ringBase + SCORE.ringCenterBonus * centering);
      if (objective.kind === 'pickup') {
        run.carryingParcel = true;
        gained += 200;
      }
      if (objective.kind === 'drop') {
        run.carryingParcel = false;
        gained += SCORE.deliveryBonus;
      }
      run.score += gained;
      run.ringsHit += 1;
      objective.done = true;
      run.index += 1;
      return {
        type: objective.kind,
        gained,
        centering,
        text: objective.kind === 'pickup'
          ? `Mail sack aboard! +${gained}`
          : objective.kind === 'drop'
            ? `Parcel delivered! +${gained}`
            : centering > 0.72
              ? `Dead centre! +${gained}`
              : `Ring clear +${gained}`,
      };
    }
    return null;
  }

  if (objective.kind === 'land') {
    for (const event of groundEvents) {
      if (event.type === 'touchdown' && event.runway === objective.runway && event.quality > 0.18) {
        const gained = Math.round(SCORE.landingBase + SCORE.landingSmoothBonus * event.quality);
        run.score += gained;
        run.bestLanding = Math.max(run.bestLanding, event.quality);
        objective.done = true;
        run.index += 1;
        return {
          type: 'land',
          gained,
          quality: event.quality,
          text: event.quality > 0.75
            ? `Butter-smooth landing! +${gained}`
            : event.quality > 0.45
              ? `Solid landing +${gained}`
              : `Rough but down +${gained}`,
        };
      }
    }
  }
  return null;
}

// Advance the clock; decide win/lose. Returns 'won' | 'lost' | null.
export function stepMissionClock(run, plane, dt) {
  if (run.finished) return null;
  run.elapsed += dt;
  if (run.lastEventTimer > 0) run.lastEventTimer -= dt;

  if (run.index >= run.objectives.length) {
    const timeLeft = Math.max(0, run.mission.timeLimit - run.elapsed);
    run.score += Math.round(timeLeft * SCORE.timeBonusPerSecond);
    run.score += Math.round(plane.fuel * SCORE.fuelBonusPerUnit);
    run.score += Math.round(plane.hull * SCORE.hullBonusPerPoint);
    run.finished = true;
    run.won = true;
    return 'won';
  }
  if (plane.hull <= 0) {
    run.finished = true;
    run.won = false;
    run.loseReason = 'The Kestrel broke up. The parcels are fish food now.';
    return 'lost';
  }
  if (run.elapsed > run.mission.timeLimit) {
    run.finished = true;
    run.won = false;
    run.loseReason = 'Out of time — the evening ferry took the mail instead.';
    return 'lost';
  }
  if (plane.fuel <= 0 && plane.onGround && plane.speed < 4) {
    run.finished = true;
    run.won = false;
    run.loseReason = 'Out of fuel and stopped short of the strip.';
    return 'lost';
  }
  return null;
}

export function gradeFor(run) {
  if (!run.won) return '—';
  const perObjective = run.score / Math.max(1, run.objectives.length);
  if (perObjective > 1150) return 'S · Postmaster of the Skies';
  if (perObjective > 900) return 'A · Senior Courier';
  if (perObjective > 680) return 'B · Trusted Pilot';
  if (perObjective > 450) return 'C · Getting There';
  return 'D · The Parcels Arrived, Mostly';
}
