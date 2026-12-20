// Aurora Ridge Rescue — the alpine valley course: objectives, terrain, scenery.
// World axes: z runs up the valley (metres), x is lateral, y is altitude
// above the valley floor. Everything is generated from fixed seeds so the
// course is identical on every load and in every screenshot.

export const COURSE_END = 5400;
export const STRIP = { z0: 4680, z1: 5220, halfWidth: 30 };

export const MISSIONS = [
  { id: 1, name: 'DAWN DELIVERY', note: 'Calm air, full tanks', wind: 0.35, fuel: 235, hull: 100, scoreMul: 1 },
  { id: 2, name: 'STORM PASS', note: 'Gusts funnel down the ridge', wind: 1.0, fuel: 205, hull: 100, scoreMul: 1.5 },
  { id: 3, name: 'NIGHT BEACON', note: 'Thin fuel, follow the lights', wind: 0.65, fuel: 168, hull: 80, scoreMul: 2 },
];

// The sortie: thread beacon rings, parachute supply crates to snowed-in
// huts, then put the ski-plane down on the frozen lake strip.
export const OBJECTIVES = [
  { kind: 'ring', z: 720, x: -46, y: 96, r: 34, label: 'Thread the first beacon ring' },
  { kind: 'drop', z: 1420, x: 78, y: 0, label: 'Drop supplies at Pinewatch Hut' },
  { kind: 'ring', z: 2080, x: 92, y: 128, r: 30, label: 'Climb through the high ring' },
  { kind: 'drop', z: 2760, x: -86, y: 0, label: 'Drop supplies at Emberfall Hut' },
  { kind: 'ring', z: 3420, x: -8, y: 72, r: 27, label: 'Low pass through the gorge ring' },
  { kind: 'drop', z: 4060, x: 64, y: 0, label: 'Drop supplies at Lastlight Hut' },
  { kind: 'land', z: 4950, x: 0, y: 0, label: 'Land on the frozen lake strip' },
];

export const HUTS = [
  { z: 1420, x: 96, name: 'PINEWATCH' },
  { z: 2760, x: -104, name: 'EMBERFALL' },
  { z: 4060, x: 82, name: 'LASTLIGHT' },
];

// Deterministic pseudo-random generator (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Height of the terrain at a point. The valley floor is flat and wide
// enough to fly in; the walls climb steeply past |x| = 175, with a
// ridged profile that varies along z so the peaks read as a real range.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  if (ax <= 175) return Math.max(0, (ax - 150) * 0.12);
  const t = (ax - 175) / 260;
  const ridge = 0.72 + 0.28 * Math.sin(z * 0.011 + (x > 0 ? 1.7 : 0.4))
    + 0.16 * Math.sin(z * 0.031 + x * 0.01);
  return Math.pow(t, 1.55) * 330 * ridge;
}

// The frozen river winds down the middle of the valley floor.
export function riverCentre(z) {
  return Math.sin(z * 0.0016) * 58 + Math.sin(z * 0.00043 + 2.1) * 34;
}

// Seeded scenery: pines on the lower slopes and floor edges, boulders,
// and the lamplit village the sortie starts over.
export function buildScenery() {
  const rand = rng(20261220);
  const trees = [];
  for (let i = 0; i < 1500; i++) {
    const z = rand() * (COURSE_END + 500) - 200;
    const side = rand() < 0.5 ? -1 : 1;
    const band = rand();
    const x = side * (band < 0.45 ? 118 + rand() * 70 : 185 + rand() * 150);
    trees.push({ x, z, h: 9 + rand() * 13, tone: rand() });
  }
  trees.sort((a, b) => b.z - a.z);
  const rocks = [];
  for (let i = 0; i < 130; i++) {
    const z = rand() * COURSE_END;
    const side = rand() < 0.5 ? -1 : 1;
    rocks.push({ x: side * (95 + rand() * 130), z, s: 2 + rand() * 5 });
  }
  const village = [];
  for (let i = 0; i < 26; i++) {
    village.push({
      x: -128 + rand() * 70 + (i % 2) * 190,
      z: 60 + rand() * 420,
      w: 10 + rand() * 9,
      lit: 0.55 + rand() * 0.45,
    });
  }
  const stars = [];
  for (let i = 0; i < 240; i++) {
    stars.push({ x: rand(), y: rand() * 0.52, r: 0.6 + rand() * 1.5, tw: rand() * 6.28 });
  }
  return { trees, rocks, village, stars };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
