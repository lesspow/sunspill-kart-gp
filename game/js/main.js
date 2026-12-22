// SUNSPILL KART GP — a complete kart racer in a hand-rolled pseudo-3D engine.
// Eight karts, three circuits, drift-boost, star-box items (boost, triple boost,
// bubble shield, oil slick, homing comet, coin magnet), coins that raise your
// top speed, boost pads, rubber-banded AI rivals, lap timing and full results.
// Keyboard + mouse, synthesised audio, no assets, no network.

import { TRACKS, buildTrack, findSegment, SEG_LEN, ROAD_W, rng } from './track.js';
import { RACERS, drawKart, drawScenery, drawItemBox, drawCoin, drawSlick, shade } from './kart.js';
import { Sound } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmtTime = s => {
  if (!isFinite(s)) return '--:--.-';
  const m = Math.floor(s / 60), sec = s - m * 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
};
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

const MAX_SPEED = 2650;          // world units / second
const ACCEL = 1150, BRAKE = 2600, DECEL = 520;
const DRAW_DIST = 115;
const ITEMS = {
  boost:  { icon: '⚡', label: 'BOOST' },
  triple: { icon: '⚡⚡', label: 'TRIPLE BOOST' },
  shield: { icon: '🫧', label: 'BUBBLE SHIELD' },
  slick:  { icon: '🛢️', label: 'OIL SLICK' },
  comet:  { icon: '☄️', label: 'COMET' },
  magnet: { icon: '🧲', label: 'COIN MAGNET' },
};

const sound = new Sound();
let trackDef = TRACKS[0];
let track = buildTrack(trackDef);
let state = 'title';            // title | countdown | race | finished | shot
let paused = false;
let camMode = 0;                // 0 near, 1 far, 2 hood
let tGlobal = 0, skyOffset = 0, shake = 0;
let banner = '', bannerSub = '', bannerT = 0;
let particles = [];
let slicks = [], comets = [];
let raceTime = 0, countdownT = 0, lastCount = 4;
let selectedTrack = 0;
let finalRows = null;

const player = {
  progress: 0, x: 0, speed: 0, steer: 0, drifting: false, driftDir: 0, driftCharge: 0,
  boostT: 0, shieldT: 0, magnetT: 0, spinT: 0, coins: 0, item: null, itemCharges: 0,
  rouletteT: 0, lap: 1, lapStart: 0, bestLap: Infinity, lastLap: 0, finished: false,
  finishTime: 0, bumpCd: 0, offroad: false,
};
let ais = [];

function makeAIs() {
  const rand = rng(1234 + selectedTrack * 77);
  const order = [1, 2, 3, 4, 5, 6, 7].sort(() => rand() - 0.5);
  ais = order.map((ci, i) => ({
    ci, name: RACERS[ci].name, skill: 0.895 + rand() * 0.070,
    progress: 0, lane: 0, laneTarget: 0, speed: 0, phase: rand() * 20,
    boostT: 0, spinT: 0, shieldT: 0, itemCd: 6 + rand() * 10,
    finished: false, finishTime: 0,
  }));
  // Grid: two columns, player in slot 6 of 8.
  const slots = [...ais.slice(0, 5), null, ...ais.slice(5)];
  slots.forEach((ai, slot) => {
    const row = Math.floor(slot / 2), lane = slot % 2 ? 0.44 : -0.44;
    const prog = -700 - row * 1150 - (slot % 2) * 280;
    if (ai) { ai.progress = prog; ai.lane = lane; ai.laneTarget = lane; }
    else { player.progress = prog; player.x = lane; }
  });
}

function setupRace(mode = 'countdown') {
  trackDef = TRACKS[selectedTrack];
  track = buildTrack(trackDef);
  Object.assign(player, {
    speed: 0, steer: 0, drifting: false, driftCharge: 0, boostT: 0, shieldT: 0,
    magnetT: 0, spinT: 0, coins: 0, item: null, itemCharges: 0, rouletteT: 0,
    lap: 1, lapStart: 0, bestLap: Infinity, lastLap: 0, finished: false, finishTime: 0, bumpCd: 0,
  });
  makeAIs();
  slicks = []; comets = []; particles = []; finalRows = null;
  raceTime = 0; countdownT = 3.6; lastCount = 4; paused = false; shake = 0;
  banner = ''; bannerT = 0;
  state = mode;
  $('title').classList.toggle('hidden', mode !== 'title');
  $('results').classList.add('hidden');
  $('pause').classList.add('hidden');
}

function showBanner(main, sub = '', dur = 2.2) { banner = main; bannerSub = sub; bannerT = dur; }

function standings() {
  if (state === 'finished' && finalRows) return finalRows;
  const rows = [
    { name: 'YOU', ci: 0, progress: player.progress, finished: player.finished, finishTime: player.finishTime, me: true },
    ...ais.map(a => ({ name: a.name, ci: a.ci, progress: a.progress, finished: a.finished, finishTime: a.finishTime, me: false })),
  ];
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return rows;
}
const playerPos = () => standings().findIndex(r => r.me) + 1;

// ---------- input ----------
const keys = new Set();
let mouseSteer = 0, mouseActive = false;
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  sound.ensure();
  if (e.code === 'KeyM') showBanner(sound.toggleMute() ? '🔇 MUTED' : '🔊 SOUND ON', '', 1.1);
  if (e.code === 'KeyC' && (state === 'race' || state === 'countdown')) {
    camMode = (camMode + 1) % 3;
    showBanner(['CHASE CAM', 'FAR CAM', 'HOOD CAM'][camMode], '', 1.0);
  }
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state === 'race' || state === 'countdown')) togglePause();
  if (e.code === 'KeyE') useItem();
  if (e.code === 'KeyR' && state === 'race' && !paused) {
    player.x = 0; player.speed = Math.min(player.speed, 500); player.spinT = 0;
    showBanner('BACK ON TRACK', '', 1.0);
  }
  if (e.code === 'Enter') {
    if (state === 'title') startRace();
    else if (state === 'finished') { setupRace('countdown'); }
  }
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width * 2 - 1;
  mouseSteer = Math.abs(nx) < 0.07 ? 0 : clamp(nx * 1.5, -1, 1);
  mouseActive = true;
});
canvas.addEventListener('mouseleave', () => { mouseActive = false; mouseSteer = 0; });
canvas.addEventListener('mousedown', () => { sound.ensure(); if (state === 'race' && !paused) useItem(); });

function togglePause() {
  paused = !paused;
  $('pause').classList.toggle('hidden', !paused);
  if (paused) sound.engine(0, false, false);
}
function startRace() { sound.ensure(); setupRace('countdown'); }
$('startBtn').addEventListener('click', startRace);
$('resumeBtn').addEventListener('click', togglePause);
$('quitBtn').addEventListener('click', () => setupRace('title'));
$('againBtn').addEventListener('click', () => setupRace('countdown'));
$('changeBtn').addEventListener('click', () => setupRace('title'));

// Track cards on the title screen.
function buildTrackCards() {
  const wrap = $('tracks'); wrap.innerHTML = '';
  TRACKS.forEach((def, i) => {
    const b = document.createElement('button');
    b.className = 'track-card' + (i === selectedTrack ? ' sel' : '');
    b.innerHTML = `<div class="swatch" style="background:linear-gradient(180deg,${def.sky[1]},${def.sky[3]} 70%,${def.groundA})"></div>
      <h3>${def.name}</h3><p>${def.sub}</p>
      <div class="meta">${def.difficulty} · ${def.laps} LAPS · 8 KARTS</div>`;
    b.addEventListener('click', () => { selectedTrack = i; buildTrackCards(); setupRace('title'); refreshBest(); });
    wrap.appendChild(b);
  });
}
function refreshBest() {
  try {
    const raw = localStorage.getItem('sunspill-best-' + TRACKS[selectedTrack].id);
    $('bestLine').textContent = raw ? `Your best on ${TRACKS[selectedTrack].name}: ${raw}` : '';
  } catch { $('bestLine').textContent = ''; }
}

// ---------- items ----------
function grantItem() {
  const pos = playerPos();
  const table = pos <= 2
    ? ['shield', 'slick', 'magnet', 'boost', 'shield', 'slick']
    : pos <= 5
      ? ['boost', 'shield', 'comet', 'slick', 'magnet', 'boost']
      : ['triple', 'comet', 'boost', 'triple', 'magnet', 'comet'];
  player.item = table[Math.floor(Math.random() * table.length)];
  player.itemCharges = player.item === 'triple' ? 3 : 1;
}
function useItem() {
  if (state !== 'race' || paused || !player.item || player.rouletteT > 0 || player.spinT > 0) return;
  const it = player.item;
  if (it === 'boost' || it === 'triple') { player.boostT = Math.max(player.boostT, 1.7); sound.boost(); }
  else if (it === 'shield') { player.shieldT = 9; sound.shieldUp(); showBanner('🫧 BUBBLE SHIELD', 'slicks and comets bounce off', 1.4); }
  else if (it === 'magnet') { player.magnetT = 7; sound.pickup(); showBanner('🧲 COIN MAGNET', '', 1.2); }
  else if (it === 'slick') {
    slicks.push({ progress: player.progress - 650, lane: player.x, owner: 'you', age: 0 });
    sound.tone(240, 0.25, 'triangle', 0.13, -120);
  } else if (it === 'comet') {
    const ahead = ais.filter(a => a.progress > player.progress && !a.finished)
      .sort((a, b) => a.progress - b.progress)[0];
    comets.push({ progress: player.progress + 500, lane: player.x, target: ahead || null, life: 6 });
    sound.tone(500, 0.5, 'sawtooth', 0.10, 700);
  }
  player.itemCharges--;
  if (player.itemCharges <= 0) player.item = null;
}
function spinOut(who) {
  if (who === 'player') {
    if (player.shieldT > 0) { player.shieldT = 0; showBanner('🫧 SHIELD POPPED!', 'it saved you', 1.4); sound.shieldUp(); return; }
    player.spinT = 1.25; player.speed *= 0.32; player.drifting = false; player.driftCharge = 0;
    player.coins = Math.max(0, player.coins - 3); shake = Math.max(shake, 7);
    showBanner('💫 SPUN OUT!', '', 1.3); sound.spin();
  }
}

// ---------- update ----------
function crossed(prev, now, zAbs) { return prev < zAbs && now >= zAbs; }

function updatePlayer(dt) {
  const seg = findSegment(track, player.progress);
  const speedPct = player.speed / MAX_SPEED;
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  let steer = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
  if (!steer && mouseActive) steer = mouseSteer;
  player.steer = lerp(player.steer, steer, Math.min(1, dt * 9));

  const wantDrift = (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'));
  if (player.spinT > 0) {
    player.spinT -= dt;
    player.speed = Math.max(0, player.speed - BRAKE * 0.55 * dt);
  } else {
    if (wantDrift && Math.abs(steer) > 0.25 && player.speed > MAX_SPEED * 0.52 && !player.drifting) {
      player.drifting = true; player.driftDir = Math.sign(steer); player.driftCharge = 0;
    }
    if (player.drifting && (!wantDrift || player.speed < MAX_SPEED * 0.34)) {
      // Release: charged drift becomes boost.
      if (player.driftCharge > 0.55) {
        player.boostT = Math.max(player.boostT, player.driftCharge > 1.5 ? 1.9 : 1.05);
        sound.boost();
        showBanner(player.driftCharge > 1.5 ? '🔥 SUPER DRIFT BOOST!' : '💨 DRIFT BOOST!', '', 1.1);
      }
      player.drifting = false; player.driftCharge = 0;
    }
    if (player.drifting) {
      player.driftCharge = Math.min(2.2, player.driftCharge + dt * (0.75 + Math.abs(seg.curve) * 0.12));
      spawnSparks();
    }
    const coinBonus = 1 + Math.min(10, player.coins) * 0.005;
    let top = MAX_SPEED * coinBonus * (player.boostT > 0 ? 1.34 : 1);
    player.offroad = Math.abs(player.x) > 1.02;
    if (player.offroad && player.boostT <= 0) top = Math.min(top, MAX_SPEED * 0.46);
    if (up || player.boostT > 0) player.speed += (player.boostT > 0 ? ACCEL * 1.7 : ACCEL) * dt;
    else player.speed -= DECEL * dt;
    if (down) player.speed -= BRAKE * dt;
    if (player.drifting) player.speed -= 130 * dt;
    player.speed = clamp(player.speed, down ? -420 : 0, top);
    if (player.speed > top) player.speed = Math.max(top, player.speed - 900 * dt);

    const steerPower = (player.drifting ? 2.65 : 2.05) * clamp(speedPct * 1.6, 0, 1);
    player.x += player.steer * steerPower * dt;
    // Centrifugal push out of bends; drifting holds the line better.
    player.x -= seg.curve * speedPct * dt * (player.drifting ? 0.16 : 0.30);
    if (Math.abs(player.x) > 2.25) { player.x = Math.sign(player.x) * 2.25; player.speed *= 0.985; }
  }
  if (player.boostT > 0) player.boostT -= dt;
  if (player.shieldT > 0) player.shieldT -= dt;
  if (player.magnetT > 0) player.magnetT -= dt;
  if (player.bumpCd > 0) player.bumpCd -= dt;
  if (player.rouletteT > 0) {
    player.rouletteT -= dt;
    if (player.rouletteT <= 0) { grantItem(); sound.pickup(); }
  }

  const prev = player.progress;
  player.progress += player.speed * dt;
  skyOffset += seg.curve * speedPct * dt * 0.55;

  // Lap / finish bookkeeping.
  const lapIdx = Math.floor(player.progress / track.length);
  const prevLapIdx = Math.floor(prev / track.length);
  if (lapIdx > prevLapIdx && lapIdx >= 1 && !player.finished) {
    const lapTime = raceTime - player.lapStart;
    player.lastLap = lapTime; player.bestLap = Math.min(player.bestLap, lapTime);
    player.lapStart = raceTime;
    if (lapIdx >= trackDef.laps) { finishRace(); }
    else {
      player.lap = lapIdx + 1;
      const final = player.lap === trackDef.laps;
      showBanner(final ? '🏁 FINAL LAP!' : `LAP ${player.lap} / ${trackDef.laps}`,
        `last lap ${fmtTime(lapTime)} · ${ordinal(playerPos())} of 8`, 2.4);
      sound.lap(final);
    }
  }

  // Pickups, pads and hazards crossed this step (absolute z per lap).
  const lapBase = Math.max(0, lapIdx) * track.length;
  for (const base of [lapBase - track.length, lapBase]) {
    if (base < -track.length) continue;
    for (const b of track.boxes) {
      if (b.taken > 0) continue;
      if (crossed(prev, player.progress, base + b.z) && Math.abs(player.x - b.lane) < 0.36
          && !player.item && player.rouletteT <= 0) {
        b.taken = 6; player.rouletteT = 0.75; sound.tone(760, 0.12, 'sine', 0.13, 300);
        burst(W / 2, H - 190, '#8be9ff', 14);
      }
    }
    for (const c of track.coins) {
      if (c.taken > 0) continue;
      const cz = base + c.z;
      const magnetPull = player.magnetT > 0 && cz > player.progress && cz - player.progress < 2600;
      if ((crossed(prev, player.progress, cz) && Math.abs(player.x - c.lane) < 0.34) || magnetPull) {
        c.taken = 9; player.coins = Math.min(99, player.coins + 1); sound.coin();
        burst(W / 2 + (c.lane - player.x) * 160, H - 210, '#ffd23f', 7);
      }
    }
    for (const p of track.pads) {
      if (crossed(prev, player.progress, base + p.z) && Math.abs(player.x - p.lane) < 0.42) {
        player.boostT = Math.max(player.boostT, 1.0); sound.boost();
        showBanner('⚡ BOOST PAD!', '', 0.9);
      }
    }
  }
  for (const s of slicks) {
    if (s.age > 0.6 && s.owner !== 'you' && crossed(prev, player.progress, s.progress)
        && Math.abs(player.x - s.lane) < 0.34 && player.spinT <= 0) spinOut('player');
    if (s.age > 0.6 && s.owner === 'you' && player.progress > s.progress + track.length * 0.5
        && crossed(prev, player.progress, s.progress + track.length) && Math.abs(player.x - s.lane) < 0.34
        && player.spinT <= 0) spinOut('player');
  }
  // Kart-to-kart contact.
  for (const a of ais) {
    const dz = a.progress - player.progress;
    if (Math.abs(dz) < 540 && Math.abs(a.lane - player.x) < 0.36 && player.bumpCd <= 0) {
      player.bumpCd = 0.5; shake = Math.max(shake, 4); sound.bump();
      const push = player.x <= a.lane ? -1 : 1;
      player.x += push * 0.16; a.lane -= push * 0.10;
      if (dz > 0) { player.speed = Math.min(player.speed, a.speed + 240); a.speed += 160; }
      else a.speed = Math.min(a.speed, player.speed + 200);
      burst(W / 2 + push * 90, H - 120, '#ffffff', 8);
    }
  }
  if (player.offroad && player.speed > 700 && Math.random() < 0.7) spawnDust();
}

function updateAI(dt) {
  for (const a of ais) {
    const seg = findSegment(track, a.progress + 1400);
    let target = MAX_SPEED * a.skill;
    target *= 1 - Math.min(0.20, Math.abs(seg.curve) * 0.035);
    const diff = player.progress - a.progress;      // rubber band, gently
    target *= 1 + clamp(diff / 90000, -0.035, 0.055);
    if (a.boostT > 0) { target *= 1.30; a.boostT -= dt; }
    if (a.shieldT > 0) a.shieldT -= dt;
    if (a.spinT > 0) { a.spinT -= dt; target = 260; }
    a.speed += clamp(target - a.speed, -1500 * dt, 780 * dt);
    const prev = a.progress;
    a.progress += a.speed * dt;
    // Lane craft: wander, lean into bends, dodge slicks.
    let want = Math.sin(tGlobal * 0.35 + a.phase) * 0.52 - seg.curve * 0.07;
    for (const s of slicks) {
      const dz = s.progress - a.progress;
      if (dz > 0 && dz < 2600 && Math.abs(s.lane - a.lane) < 0.45) want = s.lane + (a.lane <= s.lane ? -0.75 : 0.75);
    }
    a.laneTarget = clamp(want, -0.82, 0.82);
    a.lane = lerp(a.lane, a.laneTarget, Math.min(1, dt * 1.5));
    // Their items: boost when chasing, slick when defending.
    a.itemCd -= dt;
    if (a.itemCd <= 0 && state === 'race' && !a.finished) {
      a.itemCd = 9 + Math.random() * 9;
      if (diff > 2500 && Math.random() < 0.75) a.boostT = 1.6;
      else if (diff < -1200 && diff > -11000 && Math.random() < 0.6)
        slicks.push({ progress: a.progress - 650, lane: a.lane, owner: a.name, age: 0 });
      else if (Math.random() < 0.4) a.shieldT = 7;
    }
    for (const s of slicks) {
      if (s.age > 0.6 && s.owner !== a.name && crossed(prev, a.progress, s.progress)
          && Math.abs(a.lane - s.lane) < 0.34 && a.spinT <= 0) {
        if (a.shieldT > 0) a.shieldT = 0;
        else { a.spinT = 1.2; a.speed *= 0.35; if (Math.abs(a.progress - player.progress) < 9000) sound.spin(); }
      }
    }
    if (!a.finished && a.progress >= trackDef.laps * track.length) {
      a.finished = true; a.finishTime = raceTime;
    }
  }
}

function updateHazards(dt) {
  for (const b of track.boxes) if (b.taken > 0) b.taken -= dt;
  for (const c of track.coins) if (c.taken > 0) c.taken -= dt;
  for (const s of slicks) s.age += dt;
  slicks = slicks.filter(s => s.age < 26);
  for (const c of comets) {
    c.life -= dt;
    c.progress += (MAX_SPEED * 1.55) * dt;
    if (c.target && !c.target.finished) {
      c.lane = lerp(c.lane, c.target.lane, Math.min(1, dt * 3.2));
      if (c.progress >= c.target.progress - 200) {
        if (c.target.shieldT > 0) { c.target.shieldT = 0; showBanner('☄️ COMET BLOCKED!', `${c.target.name}'s shield popped`, 1.4); }
        else { c.target.spinT = 1.3; c.target.speed *= 0.32; showBanner('☄️ COMET HIT!', `${c.target.name} spun out`, 1.5); sound.spin(); }
        c.life = 0;
      }
    }
  }
  comets = comets.filter(c => c.life > 0);
}

function finishRace() {
  player.finished = true; player.finishTime = raceTime;
  state = 'finished';
  const rows = standings(); finalRows = rows;
  const pos = rows.findIndex(r => r.me) + 1;
  const medal = ['🥇', '🥈', '🥉'][pos - 1] || '🏁';
  $('resultHead').textContent = `${medal} ${ordinal(pos)} place!`;
  $('resultSub').textContent =
    `${trackDef.name} · your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)} · ${player.coins} coins`;
  $('standings').innerHTML = rows.map((r, i) => {
    const tm = r.finished ? fmtTime(r.finishTime)
      : '+' + Math.max(0.1, (trackDef.laps * track.length - r.progress) / (MAX_SPEED * 0.88)).toFixed(1) + 's';
    return `<li class="${r.me ? 'me' : ''}"><span>${ordinal(i + 1)}</span>
      <span class="dot" style="background:${RACERS[r.ci].body}"></span>
      <span>${r.name}${r.me ? ' ★' : ''}</span><span class="tm">${tm}</span></li>`;
  }).join('');
  $('results').classList.remove('hidden');
  sound.fanfare();
  for (let i = 0; i < 130; i++) {
    particles.push({
      x: Math.random() * W, y: -20 - Math.random() * 220, vx: (Math.random() - 0.5) * 60,
      vy: 90 + Math.random() * 150, life: 2.6 + Math.random(), grav: 26,
      color: ['#ffd23f', '#ff5964', '#00e5c7', '#ff8fab', '#9be8ff'][i % 5],
      size: 4 + Math.random() * 5, rot: Math.random() * 6,
    });
  }
  try {
    const key = 'sunspill-best-' + trackDef.id;
    const prev = localStorage.getItem(key);
    const label = `${ordinal(pos)} · ${fmtTime(player.finishTime)}`;
    if (!prev || pos < parseInt(prev) || (pos === parseInt(prev) && label < prev)) localStorage.setItem(key, label);
  } catch { /* private mode */ }
}

// ---------- particles ----------
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.4, grav: 320, color, size: 2.5 + Math.random() * 3.5, rot: 0 });
  }
}
function spawnSparks() {
  const side = -player.driftDir;
  const hot = player.driftCharge > 1.5 ? '#ff9a3d' : player.driftCharge > 0.55 ? '#57c8ff' : '#ffe9b0';
  for (let i = 0; i < 3; i++) particles.push({
    x: W / 2 + side * 120 + (Math.random() - 0.5) * 40, y: H - 46,
    vx: side * (160 + Math.random() * 260), vy: -40 - Math.random() * 130,
    life: 0.35 + Math.random() * 0.3, grav: 520, color: hot, size: 2 + Math.random() * 3, rot: 0,
  });
}
function spawnDust() {
  particles.push({
    x: W / 2 + (Math.random() - 0.5) * 230, y: H - 40,
    vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 70,
    life: 0.6 + Math.random() * 0.5, grav: -40, color: 'rgba(216,190,150,0.55)', size: 7 + Math.random() * 11, rot: 0,
  });
}
function updateParticles(dt) {
  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt; p.rot += dt * 5;
  }
  particles = particles.filter(p => p.life > 0);
}

// ---------- rendering ----------
function project(p, camX, camY, camZ, depth) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  p.screen.scale = depth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}
function poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function fogRect(y1, y2, amount) {
  if (amount <= 0.01) return;
  ctx.fillStyle = trackDef.fog; ctx.globalAlpha = amount;
  ctx.fillRect(0, y2, W, y1 - y2); ctx.globalAlpha = 1;
}

function drawSky() {
  const d = trackDef;
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  d.sky.forEach((c, i) => g.addColorStop(i / (d.sky.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (d.scenery === 'harbour') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const rand = rng(42);
    for (let i = 0; i < 130; i++) {
      const x = (rand() * W * 1.4 - skyOffset * 14 % W + W) % W, y = rand() * H * 0.34;
      ctx.globalAlpha = 0.35 + rand() * 0.65; ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // sun / moon with halo
  const sunX = W * 0.72 - (skyOffset * 26 % 240), sunY = H * d.sunY;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  halo.addColorStop(0, d.scenery === 'harbour' ? 'rgba(210,235,255,0.55)' : 'rgba(255,190,110,0.75)');
  halo.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = d.sun; ctx.beginPath(); ctx.arc(sunX, sunY, d.scenery === 'harbour' ? 30 : 44, 0, Math.PI * 2); ctx.fill();
  if (d.scenery === 'harbour') {
    ctx.fillStyle = d.sky[1]; ctx.beginPath(); ctx.arc(sunX + 13, sunY - 7, 26, 0, Math.PI * 2); ctx.fill();
  }
  // clouds
  ctx.fillStyle = d.scenery === 'harbour' ? 'rgba(160,190,230,0.16)' : 'rgba(255,220,205,0.38)';
  const rand = rng(7);
  for (let i = 0; i < 9; i++) {
    const cx = ((rand() * 1600 - skyOffset * (30 + i * 7)) % 1600 + 1600) % 1600 - 160;
    const cy = 30 + rand() * 150, s = 30 + rand() * 52;
    for (const [dx, dy, r] of [[0, 0, 1], [-0.8, 0.16, 0.66], [0.85, 0.14, 0.72], [0.2, -0.3, 0.6]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s * 0.4, s * r, s * r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // far ridge / skyline, then near ridge (parallax)
  ridge(H * 0.545, 92, d.far, skyOffset * 46, 11);
  if (d.scenery === 'harbour') skyline(H * 0.555, skyOffset * 70);
  ridge(H * 0.585, 62, d.near, skyOffset * 95, 23);
  // sea / valley floor band under the horizon
  ctx.fillStyle = d.sea; ctx.fillRect(0, H * 0.585, W, H * 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  const rand2 = rng(99);
  for (let i = 0; i < 46; i++) {
    const x = (rand2() * W - skyOffset * 130 % W + W) % W;
    ctx.fillRect(x, H * 0.59 + rand2() * H * 0.07, 16 + rand2() * 42, 2);
  }
}
function ridge(baseY, amp, color, offset, seed) {
  const rand = rng(seed);
  const peaks = [];
  for (let i = 0; i <= 14; i++) peaks.push(0.35 + rand() * 0.65);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, baseY);
  const step = W / 7, off = ((offset % step) + step) % step;
  for (let i = -1; i <= 8; i++) {
    const x = i * step - off, h = peaks[((i % 14) + 14) % 14] * amp;
    ctx.lineTo(x + step / 2, baseY - h); ctx.lineTo(x + step, baseY - peaks[(((i + 1) % 14) + 14) % 14] * amp * 0.45);
  }
  ctx.lineTo(W, baseY); ctx.closePath(); ctx.fill();
}
function skyline(baseY, offset) {
  const rand = rng(31);
  const widths = [], heights = [];
  for (let i = 0; i < 22; i++) { widths.push(38 + rand() * 54); heights.push(46 + rand() * 118); }
  let x = -((offset % 1400) + 1400) % 1400;
  ctx.fillStyle = '#0a1830';
  for (let rep = 0; rep < 2; rep++) {
    let bx = x + rep * 1400;
    for (let i = 0; i < 22; i++) {
      ctx.fillRect(bx, baseY - heights[i], widths[i], heights[i]);
      bx += widths[i] + 7;
    }
  }
  // lit windows + neon signs
  const rand2 = rng(77);
  x = -((offset % 1400) + 1400) % 1400;
  for (let rep = 0; rep < 2; rep++) {
    let bx = x + rep * 1400;
    for (let i = 0; i < 22; i++) {
      for (let wy = 0; wy < heights[i] - 14; wy += 13)
        for (let wx = 5; wx < widths[i] - 6; wx += 11)
          if (rand2() < 0.42) {
            ctx.fillStyle = rand2() < 0.16 ? '#ff2e88' : rand2() < 0.3 ? '#00e5c7' : '#ffd98a';
            ctx.globalAlpha = 0.55 + rand2() * 0.45;
            ctx.fillRect(bx + wx, baseY - heights[i] + 7 + wy, 5, 7);
          }
      ctx.globalAlpha = 1;
      bx += widths[i] + 7;
    }
  }
}

const SPRITE_H = { palm: 3050, pine: 3450, lamp: 2650, sign: 2050, rock: 1500, umbrella: 1900, balloon: 3300, crate: 1750, barrel: 1450, crane: 3900, stand: 2700, gantry: 3450 };

function render() {
  drawSky();
  const camH = [1150, 1500, 980][camMode];
  const depth = player.boostT > 0 ? 0.74 : 0.84;
  const playerZ = camH * 0.84;
  const camZRaw = player.progress - playerZ;
  const camZ = ((camZRaw % track.length) + track.length) % track.length;
  const baseSeg = findSegment(track, camZ);
  const basePct = (((camZ % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(track, player.progress);
  const playerPct = (((player.progress % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPct);
  const N = track.segments.length;

  // Bucket dynamic objects by segment for the sprite pass.
  const dyn = new Map();
  const put = (z, obj) => {
    const idx = ((Math.floor(z / SEG_LEN) % N) + N) % N;
    if (!dyn.has(idx)) dyn.set(idx, []);
    dyn.get(idx).push(obj);
  };
  const relAhead = z => ((z - camZ) % track.length + track.length) % track.length;
  const inView = z => { const r = relAhead(z); return r > 650 && r < DRAW_DIST * SEG_LEN; };
  for (const a of ais) if (inView(a.progress)) put(a.progress, { kind: 'kart', ai: a, lane: a.lane, z: a.progress });
  for (const b of track.boxes) if (b.taken <= 0 && inView(b.z)) put(b.z, { kind: 'box', lane: b.lane, z: b.z });
  for (const c of track.coins) if (c.taken <= 0 && inView(c.z)) put(c.z, { kind: 'coin', lane: c.lane, z: c.z });
  for (const p of track.pads) if (inView(p.z)) put(p.z, { kind: 'pad', lane: p.lane, z: p.z });
  for (const s of slicks) if (inView(s.progress)) put(s.progress, { kind: 'slick', lane: s.lane, z: s.progress });
  for (const c of comets) if (inView(c.progress)) put(c.progress, { kind: 'comet', lane: c.lane, z: c.progress });

  let maxY = H, x = 0, dx = -(baseSeg.curve * basePct);
  const rendered = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % N];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2) * 0.82;
    seg.clip = maxY;
    const zOff = seg.looped ? track.length : 0;
    project(seg.p1, player.x * ROAD_W - x, playerY + camH, camZ - zOff, depth);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + camH, camZ - zOff, depth);
    x += dx; dx += seg.curve;
    rendered.push(seg);
    if (seg.p1.camera.z <= depth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawSegment(seg);
    maxY = seg.p1.screen.y;
  }
  // Sprites far → near.
  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = rendered[n];
    const scale = seg.p1.screen.scale;
    if (scale <= 0) continue;
    const items = dyn.get(seg.index) || [];
    const all = [
      ...seg.sprites.map(s => ({ kind: 'scenery', s, lane: s.offset })),
      ...items,
    ].sort((a, b) => Math.abs(b.lane) - Math.abs(a.lane));
    for (const it of all) {
      const sx = seg.p1.screen.x + scale * it.lane * ROAD_W * W / 2;
      const sy = seg.p1.screen.y;
      if (sy > seg.clip + 4 && it.kind !== 'kart') continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, Math.max(0, seg.clip)); ctx.clip();
      if (seg.fog > 0.03) ctx.globalAlpha = 1 - seg.fog * 0.72;
      if (it.kind === 'scenery') {
        const s = it.s;
        let h = (SPRITE_H[s.kind] || 2200) * s.scale * scale * H / 2;
        if (s.kind === 'gantry') h = seg.p1.screen.w * 2 / 2.24;
        if (h > 3 && sx > -h * 1.6 && sx < W + h * 1.6) drawScenery(ctx, s.kind, sx, sy, h, s.seed, trackDef.scenery, tGlobal);
      } else if (it.kind === 'kart') {
        const a = it.ai;
        const w = 560 * scale * W / 2;
        if (w > 4) drawKart(ctx, sx, sy, w, RACERS[a.ci], {
          t: tGlobal, phase: a.phase, speedPct: a.speed / MAX_SPEED,
          lean: clamp(-seg.curve * 0.12, -1, 1), boost: a.boostT > 0 ? 0.9 : 0,
          shield: a.shieldT > 0, spin: a.spinT > 0 ? (1.25 - a.spinT) * 9 : 0,
          number: a.ci + 1,
        });
        if (w > 52) { // name plate
          ctx.font = '800 13px system-ui,sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(16,8,36,0.55)';
          const tw = ctx.measureText(a.name).width + 14;
          roundRect(sx - tw / 2, sy - w * 0.98 - 12, tw, 19, 9); ctx.fill();
          ctx.fillStyle = '#fff8ec'; ctx.fillText(a.name, sx, sy - w * 0.98 + 2);
        }
      } else if (it.kind === 'box') {
        const s = 305 * scale * W / 2;
        if (s > 4) drawItemBox(ctx, sx, sy - s * 0.85, s, tGlobal, it.z / 1000);
      } else if (it.kind === 'coin') {
        const s = 245 * scale * W / 2;
        if (s > 3) drawCoin(ctx, sx, sy - s * 0.8, s, tGlobal, it.z / 700);
      } else if (it.kind === 'slick') {
        const w = seg.p1.screen.w * 0.62;
        if (w > 6) drawSlick(ctx, sx, sy, w, tGlobal);
      } else if (it.kind === 'comet') {
        const s = Math.max(6, 420 * scale * W / 2);
        const g = ctx.createRadialGradient(sx, sy - s, 1, sx, sy - s, s * 1.5);
        g.addColorStop(0, 'rgba(255,246,200,0.95)'); g.addColorStop(0.4, 'rgba(255,150,60,0.8)');
        g.addColorStop(1, 'rgba(255,80,60,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy - s, s * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff6c9'; ctx.beginPath(); ctx.arc(sx, sy - s, s * 0.42, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
  drawPlayerKart();
  // particles
  for (const p of particles) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
    ctx.globalAlpha = clamp(p.life * 1.8, 0, 1);
    ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (player.boostT > 0) { // speed streaks
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    const rand = rng(Math.floor(tGlobal * 24));
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2, r0 = 330 + rand() * 260;
      const cx = W / 2 + Math.cos(a) * r0, cy = H / 2 + Math.sin(a) * r0 * 0.62;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 64, cy + Math.sin(a) * 40); ctx.stroke();
    }
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(10,4,28,0)'); vg.addColorStop(1, 'rgba(10,4,28,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (state !== 'title') drawHUD();
  if (state === 'countdown') drawCountdown();
}

function drawSegment(seg) {
  const d = trackDef;
  const alt = Math.floor(seg.index / 3) % 2 === 0;
  const { x: x1, y: y1, w: w1 } = seg.p1.screen;
  const { x: x2, y: y2, w: w2 } = seg.p2.screen;
  ctx.fillStyle = alt ? d.groundA : d.groundB;
  ctx.fillRect(0, y2, W, y1 - y2);
  const r1 = w1 * 1.14, r2 = w2 * 1.14;
  poly(x1 - r1, y1, x1 + r1, y1, x2 + r2, y2, x2 - r2, y2, alt ? d.rumbleA : d.rumbleB);
  poly(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? d.roadA : d.roadB);
  if (seg.index < 2) { // chequered start line
    const cols = 8;
    for (let i = 0; i < cols; i++) {
      ctx.fillStyle = (i + seg.index) % 2 ? '#17141f' : '#fff8ec';
      const a1 = x1 - w1 + (2 * w1 * i) / cols, a2 = x1 - w1 + (2 * w1 * (i + 1)) / cols;
      const b1 = x2 - w2 + (2 * w2 * i) / cols, b2 = x2 - w2 + (2 * w2 * (i + 1)) / cols;
      poly(a1, y1, a2, y1, b2, y2, b1, y2, ctx.fillStyle);
    }
  } else if (alt) { // lane dashes
    for (const lane of [-0.34, 0.34]) {
      const lw1 = Math.max(1, w1 * 0.016), lw2 = Math.max(1, w2 * 0.016);
      poly(x1 + lane * w1 - lw1, y1, x1 + lane * w1 + lw1, y1,
           x2 + lane * w2 + lw2, y2, x2 + lane * w2 - lw2, y2, d.lane);
    }
  }
  // boost pad chevrons painted on this segment
  for (const p of track.pads) {
    if (Math.floor(p.z / SEG_LEN) % track.segments.length !== seg.index) continue;
    const pulse = 0.65 + Math.sin(tGlobal * 6) * 0.35;
    ctx.fillStyle = `rgba(0,229,199,${0.75 * pulse})`;
    const cx1 = x1 + p.lane * w1, cx2 = x2 + p.lane * w2;
    const pw1 = w1 * 0.30, pw2 = w2 * 0.30;
    poly(cx1 - pw1, y1, cx1, y1 - (y1 - y2) * 0.9, cx1 + pw1, y1, cx1, y1 - (y1 - y2) * 0.45, ctx.fillStyle);
    ctx.fillStyle = `rgba(255,255,255,${0.5 * pulse})`;
    poly(cx2 - pw2 * 0.6, y2 + (y1 - y2) * 0.2, cx2, y2 - (y1 - y2) * 0.35,
         cx2 + pw2 * 0.6, y2 + (y1 - y2) * 0.2, cx2, y2 + (y1 - y2) * 0.05, ctx.fillStyle);
  }
  fogRect(y1, y2, seg.fog);
}

function drawPlayerKart() {
  if (camMode === 2) { // hood cam: nose + wheel only
    ctx.fillStyle = RACERS[0].body;
    ctx.beginPath(); ctx.moveTo(W / 2 - 240, H); ctx.quadraticCurveTo(W / 2, H - 190, W / 2 + 240, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = RACERS[0].trim;
    ctx.beginPath(); ctx.moveTo(W / 2 - 46, H); ctx.quadraticCurveTo(W / 2, H - 168, W / 2 + 46, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1d1a28'; ctx.lineWidth = 17;
    ctx.beginPath(); ctx.arc(W / 2, H + 46, 118, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    return;
  }
  const w = camMode === 1 ? 258 : 336;
  const shX = shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
  const shY = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const off = player.offroad && player.speed > 600 ? Math.sin(tGlobal * 47) * 3.2 : 0;
  drawKart(ctx, W / 2 + player.steer * 26 + shX, H - 14 + shY + off, w, RACERS[0], {
    t: tGlobal, speedPct: player.speed / MAX_SPEED, lean: player.steer,
    drift: player.drifting ? -player.driftDir * 0.17 : -player.steer * 0.05,
    boost: player.boostT > 0 ? 1 : 0, shield: player.shieldT > 0,
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    spin: player.spinT > 0 ? (1.25 - player.spinT) * 10 : 0, number: 1,
  });
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function glass(x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(18,10,42,0.58)'; roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function drawHUD() {
  const rows = standings(); finalRows = rows;
  const pos = rows.findIndex(r => r.me) + 1;
  ctx.textBaseline = 'alphabetic';
  // lap + times, top-left
  glass(18, 16, 252, 96);
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 15px system-ui,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(trackDef.name.toUpperCase(), 34, 42);
  ctx.fillStyle = '#fff8ec'; ctx.font = '900 40px system-ui,sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, trackDef.laps)}/${trackDef.laps}`, 32, 84);
  ctx.font = '700 14.5px system-ui,sans-serif'; ctx.fillStyle = '#d9cdf5';
  ctx.fillText(`⏱ ${fmtTime(raceTime)}   best ${fmtTime(player.bestLap)}`, 34, 104);
  // standings ticker, left
  glass(18, 126, 196, 8 * 27 + 16);
  rows.forEach((r, i) => {
    const y = 126 + 30 + i * 27;
    if (r.me) { ctx.fillStyle = 'rgba(255,210,63,0.30)'; roundRect(24, y - 18, 184, 24, 7); ctx.fill(); }
    ctx.fillStyle = RACERS[r.ci].body; roundRect(34, y - 13, 13, 13, 3.5); ctx.fill();
    ctx.fillStyle = r.me ? '#fff3b0' : '#fff8ec';
    ctx.font = `${r.me ? '900' : '700'} 15px system-ui,sans-serif`; ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${r.name}`, 56, y);
    if (i > 0 && !r.finished) {
      const gap = (rows[0].progress - r.progress) / (MAX_SPEED * 0.9);
      ctx.fillStyle = '#b7a8dd'; ctx.font = '600 12px system-ui,sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('+' + gap.toFixed(1), 202, y);
    }
  });
  // position + minimap, top-right
  glass(W - 318, 16, 132, 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 14px system-ui,sans-serif';
  ctx.fillText('POSITION', W - 252, 42);
  ctx.fillStyle = '#fff8ec'; ctx.font = '900 52px system-ui,sans-serif';
  ctx.fillText(`${pos}`, W - 268, 94);
  ctx.font = '800 22px system-ui,sans-serif'; ctx.fillStyle = '#d9cdf5';
  ctx.fillText('/ 8', W - 222, 94);
  glass(W - 172, 16, 154, 128);
  drawMinimap(W - 160, 28, 130, 104);
  // item slot + coins, bottom-left
  glass(18, H - 128, 118, 110);
  ctx.textAlign = 'center';
  if (player.rouletteT > 0) {
    const icons = Object.values(ITEMS).map(i => i.icon);
    ctx.font = '52px system-ui,sans-serif';
    ctx.fillText(icons[Math.floor(tGlobal * 14) % icons.length], 77, H - 62);
    ctx.fillStyle = '#ffd23f'; ctx.font = '900 13px system-ui,sans-serif';
    ctx.fillText('ROLLING…', 77, H - 34);
  } else if (player.item) {
    const it = ITEMS[player.item];
    ctx.font = '54px system-ui,sans-serif';
    ctx.fillText(it.icon, 77, H - 60);
    ctx.fillStyle = '#fff8ec'; ctx.font = '900 12.5px system-ui,sans-serif';
    ctx.fillText(it.label + (player.itemCharges > 1 ? ` ×${player.itemCharges}` : ''), 77, H - 36);
    ctx.fillStyle = '#b7a8dd'; ctx.font = '700 11px system-ui,sans-serif';
    ctx.fillText('E / CLICK', 77, H - 22);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    roundRect(48, H - 112, 58, 58, 12); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#b7a8dd'; ctx.font = '800 11.5px system-ui,sans-serif';
    ctx.fillText('STAR BOX', 77, H - 38);
    ctx.fillText('= ITEM', 77, H - 23);
  }
  glass(148, H - 74, 118, 56);
  drawCoin(ctx, 176, H - 46, 30, tGlobal, 1);
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff8ec'; ctx.font = '900 25px system-ui,sans-serif';
  ctx.fillText(`× ${player.coins}`, 198, H - 37);
  if (player.magnetT > 0) { ctx.fillStyle = '#9be8ff'; ctx.font = '800 12px system-ui,sans-serif'; ctx.fillText('🧲 MAGNET', 160, H - 84); }
  if (player.shieldT > 0) { ctx.fillStyle = '#9be8ff'; ctx.font = '800 12px system-ui,sans-serif'; ctx.fillText('🫧 SHIELD', 160, H - 100); }
  // speed gauge, bottom-right
  const gx = W - 118, gy = H - 92;
  glass(gx - 88, gy - 76, 176, 132, 18);
  const kmh = Math.round(Math.abs(player.speed) / MAX_SPEED * 132);
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  const frac = clamp(Math.abs(player.speed) / (MAX_SPEED * 1.34), 0, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(gx, gy, 56, a0, a1); ctx.stroke();
  const grad = ctx.createLinearGradient(gx - 56, gy, gx + 56, gy);
  grad.addColorStop(0, '#00e5c7'); grad.addColorStop(0.6, '#ffd23f'); grad.addColorStop(1, '#ff5964');
  ctx.strokeStyle = grad;
  ctx.beginPath(); ctx.arc(gx, gy, 56, a0, a0 + (a1 - a0) * frac); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff8ec'; ctx.font = '900 40px system-ui,sans-serif';
  ctx.fillText(String(kmh), gx, gy + 14);
  ctx.fillStyle = '#b7a8dd'; ctx.font = '800 12px system-ui,sans-serif';
  ctx.fillText('KM/H', gx, gy + 34);
  // drift meter, bottom-centre
  if (player.drifting || player.driftCharge > 0) {
    const mw = 280, mx = W / 2 - mw / 2, my = H - 44;
    glass(mx - 8, my - 26, mw + 16, 44, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(mx, my - 8, mw, 13, 6); ctx.fill();
    const f = clamp(player.driftCharge / 2.2, 0, 1);
    ctx.fillStyle = player.driftCharge > 1.5 ? '#ff9a3d' : player.driftCharge > 0.55 ? '#57c8ff' : '#ffe9b0';
    if (f > 0) { roundRect(mx, my - 8, mw * f, 13, 6); ctx.fill(); }
    ctx.fillStyle = '#fff8ec'; ctx.font = '900 12.5px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(player.driftCharge > 1.5 ? '🔥 SUPER BOOST READY — RELEASE!' :
      player.driftCharge > 0.55 ? '💨 BOOST READY — RELEASE!' : 'DRIFTING…', W / 2, my + 14);
  }
  // centre banner
  if (bannerT > 0) {
    const a = clamp(bannerT / 0.35, 0, 1);
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = '900 54px system-ui,sans-serif';
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(24,10,48,0.75)';
    ctx.strokeText(banner, W / 2, 158);
    ctx.fillStyle = '#fff8ec'; ctx.fillText(banner, W / 2, 158);
    if (bannerSub) {
      ctx.font = '800 21px system-ui,sans-serif';
      ctx.lineWidth = 6; ctx.strokeText(bannerSub, W / 2, 192);
      ctx.fillStyle = '#ffd98a'; ctx.fillText(bannerSub, W / 2, 192);
    }
    ctx.globalAlpha = 1;
  }
  // wrong-way / offroad hint
  if (player.offroad && player.speed > 500 && state === 'race') {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffb3ba'; ctx.font = '900 17px system-ui,sans-serif';
    ctx.fillText('⚠ OFF ROAD — SLOW!', W / 2, H - 168);
  }
}

function drawMinimap(x, y, w, h) {
  const pts = track.map;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = x + p[0] * w, py = y + p[1] * h;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(24,10,48,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  const dot = (progress, color, r) => {
    const idx = ((Math.floor(progress / SEG_LEN) % pts.length) + pts.length) % pts.length;
    const p = pts[idx];
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + p[0] * w, y + p[1] * h, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 1.4; ctx.stroke();
  };
  for (const a of ais) dot(a.progress, RACERS[a.ci].body, 4);
  dot(player.progress, '#ffd23f', 6);
  ctx.fillStyle = '#fff8ec'; ctx.font = '900 10px system-ui,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('START', x + pts[0][0] * w + 7, y + pts[0][1] * h + 3);
}

function drawCountdown() {
  const n = Math.ceil(countdownT - 0.6);
  ctx.textAlign = 'center';
  if (countdownT > 0.6) {
    const frac = (countdownT - 0.6) % 1;
    const scale = 1 + frac * 0.35;
    ctx.save(); ctx.translate(W / 2, 336); ctx.scale(scale, scale);
    ctx.font = '900 150px system-ui,sans-serif';
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(24,10,48,0.8)';
    ctx.strokeText(String(n), 0, 52);
    ctx.fillStyle = ['#ff5964', '#ffb03a', '#ffd23f'][n - 1] || '#fff8ec';
    ctx.fillText(String(n), 0, 52);
    ctx.restore();
    // start lights
    for (let i = 0; i < 3; i++) {
      const lit = 3 - n >= i;
      ctx.fillStyle = 'rgba(18,10,42,0.7)';
      ctx.beginPath(); ctx.arc(W / 2 - 52 + i * 52, 168, 21, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lit ? '#ff2244' : 'rgba(255,255,255,0.18)';
      if (lit) { ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 22; }
      ctx.beginPath(); ctx.arc(W / 2 - 52 + i * 52, 168, 15, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#fff8ec'; ctx.font = '800 20px system-ui,sans-serif';
    ctx.fillText('Hold ↑ / W — launch on green!', W / 2, 222);
  }
}

// ---------- main loop ----------
const SHOT = new URLSearchParams(location.search).get('shot');
let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = SHOT ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (paused) { render(); return; }
  tGlobal += dt;
  if (bannerT > 0) bannerT -= dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 16);
  updateParticles(dt);

  if (state === 'title') {
    // Attract mode: cruise the circuit behind the title card.
    player.speed = lerp(player.speed, 1450, dt);
    player.progress += player.speed * dt;
    player.x = lerp(player.x, Math.sin(tGlobal * 0.4) * 0.4, dt);
    for (const a of ais) { a.speed = lerp(a.speed, 1400, dt); a.progress += a.speed * dt; }
    if (player.progress > track.length * 0.92) setupRace('title');
    sound.engine(0, false, false);
  } else if (state === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT - 0.6);
    if (n !== lastCount && n >= 1 && n <= 3) { lastCount = n; sound.beep(false); }
    if (countdownT <= 0.6 && lastCount !== 0) {
      lastCount = 0; sound.beep(true);
      showBanner('GO! 🏁', '', 1.1);
      state = 'race'; raceTime = 0; player.lapStart = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) player.boostT = 0.85; // clean launch
    }
    sound.engine(keys.has('ArrowUp') || keys.has('KeyW') ? 0.55 : 0.12, false, true);
  } else if (state === 'race' && dt > 0) {
    raceTime += dt;
    const steps = 2, sdt = dt / steps;
    for (let i = 0; i < steps; i++) { updatePlayer(sdt); updateAI(sdt); updateHazards(sdt); }
    sound.engine(clamp(player.speed / MAX_SPEED, 0, 1.2), player.drifting, true);
  } else if (state === 'finished') {
    player.speed = Math.max(0, player.speed - 500 * dt);
    player.progress += player.speed * dt;
    for (const a of ais) { a.speed = Math.max(0, a.speed - 420 * dt); a.progress += a.speed * dt; }
    sound.engine(clamp(player.speed / MAX_SPEED, 0, 1), false, player.speed > 60);
  }
  render();
}

// ---------- screenshot staging (?shot=cover|grid|drift|results) ----------
function stageShot(name) {
  const q = new URLSearchParams(location.search);
  if (!q.has('shot')) return false;
  $('title').classList.add('hidden');
  if (name === 'grid') {
    selectedTrack = 0; setupRace('countdown');
    state = 'countdown'; countdownT = 2.55; lastCount = 2;
    raceTime = 0;
  } else if (name === 'drift') {
    selectedTrack = 1; setupRace('race'); state = 'race';
    // find a hard bend with a box row nearby
    let z = track.length * 2 + 9000;
    for (let i = 60; i < track.segments.length - 40; i++) {
      if (Math.abs(track.segments[i].curve) > 4.2) { z = track.length * 2 + i * SEG_LEN; break; }
    }
    player.progress = z; player.x = 0.28; player.speed = MAX_SPEED * 1.18;
    player.drifting = true; player.driftDir = -1; player.driftCharge = 1.8;
    player.boostT = 1.4; player.shieldT = 0; player.item = 'triple'; player.itemCharges = 2;
    player.lap = 3; player.coins = 9; raceTime = 96.4; player.bestLap = 31.8;
    ais.forEach((a, i) => {
      a.progress = z + [1500, 4200, -1800, 6800, -4200, 9800, -7600][i];
      a.lane = [-0.4, 0.35, 0.5, -0.2, -0.55, 0.15, 0.6][i];
      a.speed = MAX_SPEED * 0.94; if (i === 0) a.boostT = 1;
    });
    slicks.push({ progress: z + 5200, lane: -0.3, owner: 'MIRA', age: 3 });
    for (const b of track.boxes) if (Math.abs(b.z - (z % track.length)) < 3400) b.taken = 5;
    showBanner('🏁 FINAL LAP!', 'last lap 0:31.8 · 5th of 8', 9);
    for (let i = 0; i < 42; i++) particles.push({
      x: W / 2 + 170 + Math.random() * 260, y: H - 16 - Math.random() * 56,
      vx: 200 + Math.random() * 300, vy: -60 - Math.random() * 160,
      life: 0.9, grav: 300, color: i % 3 ? '#ff9a3d' : '#57c8ff', size: 3 + Math.random() * 4, rot: 0,
    });
  } else if (name === 'results') {
    selectedTrack = 0; setupRace('race'); state = 'race';
    player.progress = track.length * 1.35; player.x = 0.1; player.speed = 1500;
    player.lap = 3; player.coins = 10; raceTime = 98.6; player.bestLap = 31.4;
    ais.forEach((a, i) => { a.progress = trackDef.laps * track.length - 2400 - i * 3100; a.lane = (i % 3 - 1) * 0.45; a.speed = 1500; });
    player.progress = trackDef.laps * track.length + 400;
    player.finished = false;
    ais[0].finished = true; ais[0].finishTime = 101.2;
    ais[1].finished = true; ais[1].finishTime = 103.8;
    finishRace();
    player.progress = track.length * 1.35; // backdrop keeps racing behind the card
    player.speed = 1500;
  } else { // cover
    selectedTrack = 0; setupRace('race'); state = 'race';
    const z = track.length + 6350;
    player.progress = z; player.x = -0.12; player.speed = MAX_SPEED * 0.97;
    player.lap = 2; player.coins = 7; player.item = 'shield'; player.itemCharges = 1;
    raceTime = 43.7; player.bestLap = 32.6;
    ais.forEach((a, i) => {
      a.progress = z + [1350, 3300, -1700, 5600, -4300, -7200, -10500][i];
      a.lane = [0.42, -0.38, 0.55, 0.1, -0.5, -0.15, 0.62][i];
      a.speed = MAX_SPEED * 0.93; if (i === 1) a.shieldT = 5; if (i === 3) a.boostT = 1;
    });
    showBanner('LAP 2 / 3', 'last lap 0:32.6 · 4th of 8', 9);
  }
  state = name === 'results' ? 'finished' : state;
  render();
  return true;
}

buildTrackCards();
setupRace('title');
refreshBest();
if (SHOT) stageShot(SHOT);
requestAnimationFrame(frame);
