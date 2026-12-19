// Lagoon Courier — shared constants: palette, flight envelope, scoring knobs.
// One job: every number the rest of the game tunes from lives here.

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  skyTop: '#2e6fb7',
  skyMid: '#7fc4e8',
  skyLow: '#f7d9a8',
  sunCore: '#fff3c4',
  seaDeep: '#14608c',
  seaShallow: '#2fa3b8',
  sand: '#ecd29a',
  grassLow: '#5da85c',
  grassHigh: '#3e7d46',
  forest: '#2c5f3a',
  rock: '#8a7f72',
  peak: '#cbb9a0',
  ink: '#10222e',
  panel: 'rgba(10, 26, 36, 0.82)',
  panelEdge: 'rgba(150, 220, 235, 0.55)',
  hudText: '#eaf7fb',
  hudDim: '#9fc6d4',
  accent: '#ffb43a',
  accentHot: '#ff7a3c',
  good: '#53e0a0',
  bad: '#ff5a5a',
  ringNext: '#ffb43a',
  ringLater: 'rgba(190, 235, 245, 0.5)',
  ringDone: 'rgba(83, 224, 160, 0.35)',
};

export const FLIGHT = {
  stallSpeed: 26,          // m/s: below this the wing stops holding you up
  cruiseSpeed: 62,
  maxSpeed: 118,
  minSpeed: 0,
  engineAccel: 26,         // m/s^2 at full throttle before drag
  dragBase: 0.0021,        // quadratic drag coefficient
  gearDrag: 0.0016,        // extra drag with the gear hanging down
  flapDrag: 0.0011,
  brakeDrag: 0.006,
  gravity: 9.8,
  pitchRate: 0.85,         // rad/s at full stick, scaled by airspeed
  rollRate: 2.4,           // rad/s toward the commanded bank
  maxBank: 1.15,           // rad, about 66 degrees
  maxPitch: 0.72,          // rad, about 41 degrees nose up or down
  turnFromBank: 0.62,      // heading rate per radian of bank at cruise
  rudderRate: 0.22,        // rad/s of yaw from A/D alone
  fuelBurnFull: 0.55,      // fuel units per second at full throttle
  fuelBurnIdle: 0.05,
  startFuel: 100,
  startHull: 100,
  ceiling: 950,            // soft ceiling, metres
  worldRadius: 5200,       // soft edge of the archipelago
};

// Warning thresholds shared by the flight model and the HUD, so the
// LOW FUEL banner and the fuel gauge turn red at exactly the same moment.
export const WARNINGS = {
  lowFuel: 18,             // fuel units: banner + red gauge below this
  cautionFuel: 38,         // fuel units: amber gauge below this
};

export const SCORE = {
  ringBase: 400,
  ringCenterBonus: 600,    // scaled by how close to dead centre you pass
  deliveryBonus: 800,
  landingBase: 1000,
  landingSmoothBonus: 900,
  timeBonusPerSecond: 12,
  fuelBonusPerUnit: 6,
  hullBonusPerPoint: 4,
};

export const KEYS_HELP = [
  ['W / S', 'Throttle up / down'],
  ['Up / Down', 'Nose down / up (stick)'],
  ['Left / Right', 'Bank left / right to turn'],
  ['A / D', 'Rudder yaw'],
  ['Mouse', 'Hold and move to steer'],
  ['Space', 'Air brake'],
  ['F', 'Flaps (slower, more lift)'],
  ['G', 'Landing gear'],
  ['C', 'Chase / cockpit camera'],
  ['P', 'Pause'],
  ['M', 'Mute'],
  ['R', 'Restart mission'],
];
