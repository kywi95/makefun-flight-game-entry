// The archipelago: island heightfield, runways, harbours and scenery.
// One job: answer "how high is the ground here?" and describe what sits on it.
// Everything is a pure function of position, so the world is the same every run.

export const ISLANDS = [
  // x, z in metres (x east, z north); r = radius, h = peak height
  { name: 'Tern Island', x: 0, z: 0, r: 950, h: 120 },
  { name: 'Pandan Cay', x: 2100, z: 900, r: 780, h: 165 },
  { name: 'Kite Rock', x: -1900, z: 1500, r: 640, h: 230 },
  { name: 'Sago Island', x: 700, z: 2700, r: 880, h: 140 },
  { name: 'Brine Atoll', x: -1500, z: -1600, r: 820, h: 85 },
  { name: 'Mango Isle', x: 2400, z: -1400, r: 700, h: 190 },
  { name: 'Little Tern', x: -700, z: -2900, r: 520, h: 95 },
  { name: 'Far Lantern', x: 3300, z: 2600, r: 600, h: 150 },
];

// Runways sit on flattened pads. heading is the direction of travel on final
// approach, in radians clockwise from north; length/width in metres.
export const RUNWAYS = [
  { name: 'Tern Field', x: 0, z: -120, heading: 0, length: 620, width: 46, island: 'Tern Island' },
  { name: 'Pandan Strip', x: 2050, z: 760, heading: 0.5, length: 540, width: 42, island: 'Pandan Cay' },
  { name: 'Sago Airfield', x: 640, z: 2620, heading: -0.35, length: 560, width: 44, island: 'Sago Island' },
];

export const HARBOURS = [
  { name: 'Tern Harbour', x: 760, z: -520 },
  { name: 'Pandan Dock', x: 1650, z: 420 },
  { name: 'Mango Jetty', x: 2050, z: -1050 },
];

function ridgeNoise(x, z) {
  // Cheap layered sine "noise": rolling ridges, no tables, no randomness.
  return (
    Math.sin(x * 0.0041 + z * 0.0023) * 0.45 +
    Math.sin(x * 0.0017 - z * 0.0039 + 1.7) * 0.35 +
    Math.sin((x + z) * 0.0091) * 0.2
  );
}

function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const d = Math.sqrt(dx * dx + dz * dz) / island.r;
  if (d >= 1.25) return -30;
  // Smooth cone with a soft beach shelf, ridged on the upper slopes.
  const cone = Math.max(0, 1 - d);
  const shelf = Math.pow(cone, 1.6);
  const ridges = 1 + ridgeNoise(x, z) * 0.35 * Math.min(1, cone * 2);
  return island.h * shelf * ridges - 14 * Math.max(0, d - 0.92) * 6;
}

const padHeightCache = new Map();
export function runwayPadHeight(runway) {
  // Cached: heightAt runs thousands of times per frame for the terrain mesh.
  if (!padHeightCache.has(runway.name)) {
    // Bench the strip into the hillside rather than perching it on the summit,
    // so final approach crosses falling ground instead of a rising wall.
    const raw = rawHeightAt(runway.x, runway.z);
    padHeightCache.set(runway.name, Math.min(52, Math.max(8, raw * 0.58)));
  }
  return padHeightCache.get(runway.name);
}

function rawHeightAt(x, z) {
  let h = -26; // open sea floor
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih > h) h = ih;
  }
  return h;
}

// Distance from a point to a runway centreline segment, plus along-track t.
export function runwayLocal(runway, x, z) {
  const sin = Math.sin(runway.heading);
  const cos = Math.cos(runway.heading);
  const dx = x - runway.x;
  const dz = z - runway.z;
  const along = dx * sin + dz * cos;   // + toward the far threshold
  const across = dx * cos - dz * sin;  // + to the right of centreline
  return { along, across };
}

export function heightAt(x, z) {
  let h = rawHeightAt(x, z);
  // Flatten a generous pad around every runway so landings are fair.
  for (const runway of RUNWAYS) {
    const { along, across } = runwayLocal(runway, x, z);
    const halfL = runway.length / 2 + 130;
    const halfW = runway.width / 2 + 110;
    if (Math.abs(along) < halfL && Math.abs(across) < halfW) {
      const pad = runwayPadHeight(runway);
      const edge = Math.max(Math.abs(along) / halfL, Math.abs(across) / halfW);
      const blend = Math.min(1, Math.max(0, (edge - 0.55) / 0.45));
      h = pad * (1 - blend) + h * blend;
    }
  }
  return h;
}

export function isOverRunway(x, z) {
  for (const runway of RUNWAYS) {
    const { along, across } = runwayLocal(runway, x, z);
    if (Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2) {
      return runway;
    }
  }
  return null;
}

export function nearestRunway(x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const runway of RUNWAYS) {
    const d = Math.hypot(x - runway.x, z - runway.z);
    if (d < bestDist) { bestDist = d; best = runway; }
  }
  return { runway: best, distance: bestDist };
}

// Deterministic scenery: palms on beaches, houses near fields, a lighthouse,
// sailboats on the lagoon. Placed once from a seeded generator.
export function buildScenery(seed = 7) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const palms = [];
  const houses = [];
  for (const island of ISLANDS) {
    for (let i = 0; i < 90; i++) {
      const a = rand() * Math.PI * 2;
      const r = island.r * (0.25 + rand() * 0.68);
      const x = island.x + Math.cos(a) * r;
      const z = island.z + Math.sin(a) * r;
      const h = heightAt(x, z);
      if (h > 2 && h < island.h * 0.55 && !isOverRunway(x, z)) {
        palms.push({ x, z, h, lean: (rand() - 0.5) * 0.5, size: 9 + rand() * 7, phase: rand() * 6.28 });
      }
    }
  }
  for (const runway of RUNWAYS) {
    for (let i = 0; i < 16; i++) {
      const side = rand() > 0.5 ? 1 : -1;
      const along = (rand() - 0.5) * runway.length * 0.9;
      const across = side * (runway.width / 2 + 55 + rand() * 130);
      const sin = Math.sin(runway.heading);
      const cos = Math.cos(runway.heading);
      const x = runway.x + along * sin + across * cos;
      const z = runway.z + along * cos - across * sin;
      const h = heightAt(x, z);
      if (h > 1) {
        houses.push({
          x, z, h, heading: runway.heading + (rand() - 0.5) * 0.6,
          w: 16 + rand() * 14, d: 13 + rand() * 10, tall: 8 + rand() * 7,
          roof: ['#c65b3a', '#a84a3a', '#d07a44', '#8f5a3c'][Math.floor(rand() * 4)],
          wall: ['#f3e5c8', '#e8d9b8', '#f7efe0', '#e2cfae'][Math.floor(rand() * 4)],
        });
      }
    }
  }
  const boats = [];
  for (let i = 0; i < 14; i++) {
    const harbour = HARBOURS[i % HARBOURS.length];
    const x = harbour.x + (rand() - 0.5) * 900;
    const z = harbour.z + (rand() - 0.5) * 900;
    if (heightAt(x, z) < 0) {
      boats.push({ x, z, heading: rand() * Math.PI * 2, size: 14 + rand() * 10, phase: rand() * 6.28 });
    }
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * 9000,
      z: (rand() - 0.5) * 9000,
      y: 420 + rand() * 340,
      size: 180 + rand() * 320,
      puffs: 4 + Math.floor(rand() * 4),
      seed: rand() * 100,
    });
  }
  const lighthouse = { x: 880, z: 640, h: Math.max(4, heightAt(880, 640)) };
  return { palms, houses, boats, clouds, lighthouse };
}

export function compassName(headingRad) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const deg = ((headingRad * 180 / Math.PI) % 360 + 360) % 360;
  return names[Math.round(deg / 45) % 8];
}

export function headingDegrees(headingRad) {
  return Math.round(((headingRad * 180 / Math.PI) % 360 + 360) % 360);
}
