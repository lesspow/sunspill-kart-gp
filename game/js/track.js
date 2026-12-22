// SUNSPILL KART GP — circuit definitions and segment building.
// A circuit is a list of sections [enter, hold, leave, curve, hill]; the builder
// eases curve and height between sections so the road bends and crests smoothly,
// then dresses the verge with scenery, item boxes, coin lines and boost pads.

export const SEG_LEN = 200;
export const ROAD_W = 2150;

export const TRACKS = [
  {
    id: 'sunspill', name: 'Sunspill Bay', sub: 'Golden-hour coast · palms & harbour lights',
    laps: 3, difficulty: '★☆☆  Cruise',
    sky: ['#2b1a5e', '#7a2d7b', '#e85d75', '#ffb36b'], sun: '#ffd98a', sunY: 0.34,
    fog: '#e88a7a', far: '#4a2a6e', near: '#2e1d4e', sea: '#1d7f8c',
    roadA: '#4b4356', roadB: '#443c50', rumbleA: '#ff5964', rumbleB: '#fff3e2',
    groundA: '#2e9e77', groundB: '#278a66', lane: '#ffe9b8', scenery: 'coast',
    sections: [
      [14, 14, 14, 0, 0], [16, 16, 16, 2.2, 18], [14, 14, 14, -1.4, -8],
      [11, 11, 11, 0, 26], [19, 19, 19, -3.4, -14], [14, 14, 14, 1.2, 6],
      [16, 16, 16, 4.2, 10], [14, 14, 14, -2.0, -22], [11, 11, 11, 0, 0],
    ],
  },
  {
    id: 'neon', name: 'Neon Harbour', sub: 'Midnight docks · signs, cranes & wet asphalt',
    laps: 3, difficulty: '★★☆  Club',
    sky: ['#050914', '#0b1e3f', '#123a5e', '#1b5e6e'], sun: '#e8f4ff', sunY: 0.16,
    fog: '#16324e', far: '#0d2138', near: '#081426', sea: '#0a3550',
    roadA: '#313b57', roadB: '#2b3450', rumbleA: '#00e5c7', rumbleB: '#ff2e88',
    groundA: '#1c3350', groundB: '#182c46', lane: '#9be8ff', scenery: 'harbour',
    sections: [
      [12, 12, 12, 0, 0], [14, 14, 14, -3.0, 10], [12, 12, 12, 2.6, -6],
      [16, 16, 16, 0, 20], [13, 13, 13, 4.6, -16], [15, 15, 15, -2.2, 4],
      [12, 12, 12, -4.8, 12], [14, 14, 14, 1.6, -18], [11, 11, 11, 0, 0],
    ],
  },
  {
    id: 'ember', name: 'Emberpine Ridge', sub: 'Dusk pines · switchbacks over the valley',
    laps: 3, difficulty: '★★★  Ridge',
    sky: ['#1c1440', '#4a2158', '#a03a5c', '#ff9a5c'], sun: '#ffb37a', sunY: 0.28,
    fog: '#8a5570', far: '#3a2450', near: '#241638', sea: '#5c3a6e',
    roadA: '#4a3f4a', roadB: '#423843', rumbleA: '#ffb03a', rumbleB: '#fff0d8',
    groundA: '#1f6e4e', groundB: '#1a5f42', lane: '#ffd9a0', scenery: 'ridge',
    sections: [
      [11, 11, 11, 0, 14], [16, 16, 16, 3.8, 30], [13, 13, 13, -4.4, -10],
      [14, 14, 14, 2.0, 22], [12, 12, 12, -5.2, -26], [16, 16, 16, 0, 8],
      [13, 13, 13, 5.0, 16], [15, 15, 15, -2.8, -20], [11, 11, 11, 0, -6],
    ],
  },
];

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic little RNG so every visit to a circuit dresses it identically.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function buildTrack(def) {
  const segments = [];
  let y = 0;
  const lastY = () => (segments.length ? segments[segments.length - 1].y2 : 0);
  const addSeg = (curve, y2) => {
    const n = segments.length;
    segments.push({
      index: n, curve, y1: lastY(), y2,
      p1: { world: { y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y: y2, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], fog: 0, clip: 0, looped: false,
    });
  };
  const addRoad = (enter, hold, leave, curve, hill) => {
    const startY = lastY(), endY = startY + hill * SEG_LEN, total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSeg(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSeg(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSeg(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  for (const s of def.sections) addRoad(s[0], s[1], s[2], s[3], s[4]);
  // Flatten the run back to the start line so the loop joins cleanly.
  const flatFrom = segments.length - 24, yEnd = segments[flatFrom].y1;
  for (let n = flatFrom; n < segments.length; n++) {
    const t = (n - flatFrom) / 24, yy = lerp(yEnd, 0, t);
    segments[n].y1 = yy; segments[n].p1.world.y = yy;
    const y2 = lerp(yEnd, 0, (n - flatFrom + 1) / 24);
    segments[n].y2 = y2; segments[n].p2.world.y = y2;
  }
  const length = segments.length * SEG_LEN;
  const rand = rng(def.id.length * 7919 + segments.length * 131);

  // Verge scenery, denser near the start/finish straight.
  const kinds = {
    coast: ['palm', 'palm', 'lamp', 'sign', 'rock', 'umbrella', 'balloon'],
    harbour: ['lamp', 'sign', 'crate', 'crane', 'lamp', 'sign', 'barrel'],
    ridge: ['pine', 'pine', 'rock', 'lamp', 'sign', 'pine', 'balloon'],
  }[def.scenery];
  for (let n = 8; n < segments.length; n += 2) {
    if (rand() < 0.24) continue;
    const side = rand() < 0.5 ? -1 : 1;
    const kind = kinds[Math.floor(rand() * kinds.length)];
    segments[n].sprites.push({ kind, offset: side * (1.55 + rand() * 2.6), scale: 0.8 + rand() * 0.7, seed: rand() });
    if (rand() < 0.3) segments[n].sprites.push({ kind: kinds[Math.floor(rand() * kinds.length)], offset: -side * (1.7 + rand() * 2.2), scale: 0.8 + rand() * 0.6, seed: rand() });
  }
  // Start gantry + grandstands.
  segments[2].sprites.push({ kind: 'gantry', offset: 0, scale: 1, seed: 0.5 });
  for (const n of [6, 10, 14, segments.length - 12, segments.length - 8]) {
    segments[n].sprites.push({ kind: 'stand', offset: -3.3, scale: 0.95, seed: rand() });
    segments[n].sprites.push({ kind: 'stand', offset: 3.3, scale: 0.95, seed: rand() });
  }

  // Item boxes: rows of four across the road, a few times a lap.
  const boxes = [];
  for (let n = 40; n < segments.length - 10; n += 52) {
    for (const lane of [-0.66, -0.22, 0.22, 0.66]) boxes.push({ z: n * SEG_LEN, lane, taken: 0 });
  }
  // Coin lines on the racing line through bends, straights get a gentle arc.
  const coins = [];
  for (let n = 26; n < segments.length - 8; n += 34) {
    const base = Math.max(-0.7, Math.min(0.7, -segments[n].curve * 0.16));
    for (let i = 0; i < 6; i++) coins.push({ z: (n + i) * SEG_LEN, lane: base + Math.sin(i / 5 * Math.PI) * 0.28, taken: 0 });
  }
  // Boost pads on corner exits.
  const pads = [];
  for (let n = 30; n < segments.length - 10; n += 64) pads.push({ z: n * SEG_LEN, lane: (rand() - 0.5) * 0.9 });

  // Minimap outline: a clean closed loop whose lobes follow the circuit's
  // character (seeded by name), one point per segment so dots track progress.
  const phase = def.id.length * 1.7;
  const map = segments.map((seg, i) => {
    const th = (i / segments.length) * Math.PI * 2 - Math.PI / 2;
    const r = 0.36 + 0.10 * Math.sin(3 * th + phase) + 0.055 * Math.sin(5 * th + phase * 2);
    return [0.5 + Math.cos(th) * r * 1.22, 0.5 + Math.sin(th) * r * 0.92];
  });

  return { def, segments, length, boxes, coins, pads, map };
}

export const findSegment = (track, z) =>
  track.segments[Math.floor(((z % track.length) + track.length) % track.length / SEG_LEN) % track.segments.length];
