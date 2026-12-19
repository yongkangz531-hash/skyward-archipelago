// world.js — the archipelago itself: island heightfield, the home runway,
// harbour town, lighthouse, trees and clouds. Everything is generated from a
// fixed seed so every pilot flies the same islands, offline, with no assets.

// Deterministic PRNG (mulberry32) so the world is identical on every load.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Island peaks: centre, radius and summit height in metres. The home island
// (first entry) carries the runway and town; the rest give the missions
// somewhere interesting to go.
export const ISLANDS = [
  { x: 0,     z: 0,     r: 1500, h: 120, name: 'Home Island' },
  { x: -2600, z: -2100, r: 1250, h: 235, name: 'Kestrel Peak' },
  { x: 2500,  z: -2500, r: 1100, h: 185, name: 'Gull Rock' },
  { x: -2900, z: 1500,  r: 1350, h: 160, name: 'Palm Cay' },
  { x: 2800,  z: 1900,  r: 1200, h: 205, name: 'Ember Isle' },
  { x: 300,   z: -3700, r: 950,  h: 150, name: 'North Sister' },
  { x: -600,  z: 3600,  r: 1050, h: 140, name: 'South Sister' },
  { x: 4300,  z: -300,  r: 800,  h: 120, name: 'Far Shoal' },
  { x: -4500, z: -500,  r: 850,  h: 130, name: 'West Shoal' },
];

// Home runway: 900 m of asphalt on a flattened plateau, heading 360/180.
export const RUNWAY = {
  x: 0, z: 0, length: 900, width: 46, headingDeg: 360, elevation: 22,
  thresholdZ: 450, farZ: -450,
};

// Short strip on Palm Cay for the precision-landing challenge.
export const SHORT_STRIP = {
  x: -2900, z: 1500, length: 420, width: 30, headingDeg: 90, elevation: 14,
};

function ridgeNoise(x, z) {
  // Cheap ridged value noise from layered sines; breaks up the smooth cones.
  const n = Math.sin(x * 0.0016 + Math.sin(z * 0.0011) * 2.1)
          * Math.cos(z * 0.0014 + Math.sin(x * 0.0009) * 1.7);
  const m = Math.sin(x * 0.0042 + z * 0.0031) * Math.cos(z * 0.0037 - x * 0.0026);
  return n * 0.65 + m * 0.35;
}

// Terrain height in metres at a world position. Sea level is 0.
export function terrainHeight(x, z) {
  let h = -14;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 > 4) continue;
    const cone = Math.exp(-d2 * 1.55);
    const rough = 1 + ridgeNoise(x, z) * 0.34 * Math.min(1, cone * 2.2);
    h = Math.max(h, isl.h * cone * rough - 10);
  }
  // Flatten the home plateau so the runway and town sit level.
  const pd = Math.hypot(x - RUNWAY.x, (z - RUNWAY.z) * 0.72);
  if (pd < 950) {
    const t = smoothstep(950, 520, pd);
    h = lerp(h, RUNWAY.elevation, t * 0.96);
  }
  // Flatten the short strip on Palm Cay the same way.
  const sd = Math.hypot((x - SHORT_STRIP.x) * 0.72, z - SHORT_STRIP.z);
  if (sd < 520) {
    const t = smoothstep(520, 300, sd);
    h = lerp(h, SHORT_STRIP.elevation, t * 0.96);
  }
  return h;
}

export function smoothstep(edge0, edge1, v) {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

// Colour of a terrain facet from its height and steepness. One palette for
// the whole archipelago: deep water, shallows, sand, grass, forest, rock,
// snow — tinted warm so it sits under the evening sky.
export function terrainColour(h, slope) {
  if (h < -6) return [24, 78, 116];        // deep sea
  if (h < 0.5) return [38, 118, 150];      // shallows
  if (h < 3.5) return [232, 205, 150];     // sand
  if (slope > 0.85 && h > 40) return [122, 108, 96]; // bare rock faces
  if (h < 42) return [96, 166, 84];        // meadow grass
  if (h < 95) return [62, 132, 74];        // forest green
  if (h < 150) return [110, 116, 92];      // alpine scrub
  if (h < 185) return [138, 130, 122];     // high rock
  return [240, 244, 248];                  // snow cap
}

// Harbour town: a grid of little houses east of the runway, each a box with a
// pitched roof colour. Positions are seeded once at load.
export function buildTown() {
  const rng = makeRng(20261219);
  const houses = [];
  const roofs = ['#b5523c', '#c96f4a', '#8a4b3a', '#d08a4e', '#7d5a44'];
  const walls = ['#f2e4c8', '#ecd9b8', '#f6ecd9', '#e8d3ae', '#dfc9a4'];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 9; col++) {
      if (rng() < 0.18) continue;
      const x = 330 + col * 62 + (rng() - 0.5) * 22;
      const z = -330 + row * 104 + (rng() - 0.5) * 30;
      houses.push({
        x, z, w: 26 + rng() * 18, d: 24 + rng() * 16,
        h: 14 + rng() * 26,
        wall: walls[(rng() * walls.length) | 0],
        roof: roofs[(rng() * roofs.length) | 0],
      });
    }
  }
  // A couple of taller harbour blocks near the water.
  houses.push({ x: 905, z: -120, w: 52, d: 44, h: 74, wall: '#e9dcc2', roof: '#9c5138' });
  houses.push({ x: 955, z: 60, w: 44, d: 40, h: 58, wall: '#f2e4c8', roof: '#b5523c' });
  return houses;
}

// Lighthouse on the point south-east of the home runway.
export const LIGHTHOUSE = { x: 1080, z: 760, height: 64 };

// Pine trees scattered on grassy slopes; drawn as little cones in 3D.
export function buildTrees() {
  const rng = makeRng(777001);
  const trees = [];
  let guard = 0;
  while (trees.length < 420 && guard++ < 6000) {
    const isl = ISLANDS[(rng() * ISLANDS.length) | 0];
    const ang = rng() * Math.PI * 2;
    const rad = isl.r * Math.sqrt(rng()) * 0.92;
    const x = isl.x + Math.cos(ang) * rad;
    const z = isl.z + Math.sin(ang) * rad;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 105) continue;
    if (Math.abs(x - RUNWAY.x) < 190 && Math.abs(z - RUNWAY.z) < 640) continue;
    trees.push({ x, z, y: h, s: 9 + rng() * 11, tone: rng() });
  }
  return trees;
}

// Drifting cumulus: soft billboards the renderer puffs up from circles.
export function buildClouds() {
  const rng = makeRng(424242);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 11000,
      z: (rng() - 0.5) * 11000,
      y: 430 + rng() * 340,
      r: 190 + rng() * 330,
      puffs: 5 + ((rng() * 4) | 0),
      seed: rng() * 100,
    });
  }
  return clouds;
}

// Pre-sampled terrain grid the renderer walks each frame. 150 m cells over a
// 12 km square; vertices carry their height so facets need no re-sampling.
export const GRID = { min: -6000, max: 6000, step: 150 };
export function buildTerrainGrid() {
  const n = Math.round((GRID.max - GRID.min) / GRID.step) + 1;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      heights[j * n + i] = terrainHeight(GRID.min + i * GRID.step, GRID.min + j * GRID.step);
    }
  }
  return { n, heights };
}

// Is a point over the home runway surface (for touchdown judging)?
export function onRunway(x, z, strip = RUNWAY) {
  if (strip === RUNWAY) {
    return Math.abs(x - strip.x) <= strip.width / 2 + 4
        && z >= strip.farZ - 10 && z <= strip.thresholdZ + 10;
  }
  return Math.abs(z - strip.z) <= strip.width / 2 + 4
      && Math.abs(x - strip.x) <= strip.length / 2 + 10;
}
