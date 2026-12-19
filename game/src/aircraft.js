// The courier plane: its state, how a sortie starts, and derived readouts.
// One job: own the aircraft object every other system reads and steps.

import { FLIGHT } from './config.js';

export const PLANE_NAME = 'Kestrel K-2 "Parcel Bird"';

export function createAircraft(spawn) {
  return {
    // Position in metres: x east, y altitude above sea, z north.
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    heading: spawn.heading,     // rad clockwise from north
    pitch: spawn.pitch ?? 0,    // rad, + nose up
    bank: 0,                    // rad, + right wing down
    speed: spawn.speed ?? FLIGHT.cruiseSpeed, // m/s along the flight path
    verticalSpeed: 0,           // m/s, derived each step for the HUD
    throttle: spawn.throttle ?? 0.62,
    gearDown: spawn.gearDown ?? false,
    flapsDown: false,
    braking: false,
    fuel: FLIGHT.startFuel,
    hull: FLIGHT.startHull,
    stalled: false,
    onGround: false,
    propAngle: 0,
    warning: '',
    warningTimer: 0,
  };
}

// Unit vector the nose points along, in world axes.
export function noseVector(plane) {
  const cp = Math.cos(plane.pitch);
  return {
    x: Math.sin(plane.heading) * cp,
    y: Math.sin(plane.pitch),
    z: Math.cos(plane.heading) * cp,
  };
}

// Right-wing direction, used for camera roll and ring-crossing tests.
export function rightVector(plane) {
  return {
    x: Math.cos(plane.heading),
    y: -Math.sin(plane.bank),
    z: -Math.sin(plane.heading),
  };
}

export function speedKnots(plane) {
  return plane.speed * 1.94384;
}

export function altitudeFeet(plane) {
  return plane.y * 3.28084;
}

export function setWarning(plane, text, seconds = 2.4) {
  if (plane.warning !== text || plane.warningTimer < 0.4) {
    plane.warning = text;
    plane.warningTimer = seconds;
  }
}

export function damageHull(plane, amount, reason) {
  plane.hull = Math.max(0, plane.hull - amount);
  if (amount >= 4) setWarning(plane, reason, 3);
  return plane.hull <= 0;
}
