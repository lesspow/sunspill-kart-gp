// SUNSPILL KART GP — every sprite is drawn with canvas paths at render time:
// karts with drivers, verge scenery, item boxes and coins. No image assets.

export const RACERS = [
  { name: 'YOU', body: '#ff5964', trim: '#ffd23f', helmet: '#fff3e2', suit: '#22304a' },
  { name: 'MIRA', body: '#00b4d8', trim: '#caf0f8', helmet: '#ff8fab', suit: '#123a5e' },
  { name: 'OTTO', body: '#ffb03a', trim: '#7a3b12', helmet: '#2ec4b6', suit: '#4a2c14' },
  { name: 'PIP', body: '#7bd747', trim: '#1d5c2e', helmet: '#ffe45e', suit: '#24401f' },
  { name: 'SABLE', body: '#9b5de5', trim: '#f1c0ff', helmet: '#00f5d4', suit: '#2c1a4e' },
  { name: 'REX', body: '#ef476f', trim: '#ffd166', helmet: '#118ab2', suit: '#3d1430' },
  { name: 'JUNO', body: '#f4f1de', trim: '#e07a5f', helmet: '#3d405b', suit: '#5e4a3a' },
  { name: 'KODA', body: '#26547c', trim: '#ffd166', helmet: '#ef476f', suit: '#16283d' },
];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Draw a kart from behind, centred on (x, y) at its wheels, `w` pixels wide.
// opts: lean (-1..1), drift (radians of yaw), spin, boost 0..1, shield, brake, t.
export function drawKart(ctx, x, y, w, c, o = {}) {
  const u = w / 100; // unit
  ctx.save();
  ctx.translate(x, y);
  // ground shadow
  ctx.fillStyle = 'rgba(10,6,24,0.38)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 52 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();
  const bob = Math.sin((o.t || 0) * 31 + (o.phase || 0)) * (o.speedPct || 0) * 1.6 * u;
  ctx.translate(0, bob);
  ctx.rotate((o.lean || 0) * 0.07 + (o.drift || 0));
  if (o.spin) ctx.rotate(o.spin);
  const sq = 1 - Math.abs(o.drift || 0) * 0.25;
  ctx.scale(sq, 1);

  // boost flames
  if (o.boost > 0.05) {
    for (const sx of [-26, 26]) {
      const fl = (34 + Math.sin((o.t || 0) * 47 + sx) * 9) * o.boost;
      const g = ctx.createLinearGradient(0, -8 * u, 0, (fl) * u);
      g.addColorStop(0, 'rgba(255,244,180,0.95)'); g.addColorStop(0.45, 'rgba(255,140,40,0.85)');
      g.addColorStop(1, 'rgba(255,60,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo((sx - 8) * u, -10 * u); ctx.lineTo((sx + 8) * u, -10 * u);
      ctx.lineTo(sx * u, fl * u); ctx.closePath(); ctx.fill();
    }
  }
  // rear wheels
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#17141f';
    rr(ctx, sx * 38 * u - 11 * u, -30 * u, 22 * u, 32 * u, 7 * u); ctx.fill();
    ctx.fillStyle = '#2c2738';
    rr(ctx, sx * 38 * u - 7 * u, -27 * u, 14 * u, 26 * u, 5 * u); ctx.fill();
    ctx.fillStyle = c.trim;
    ctx.beginPath(); ctx.arc(sx * 38 * u, -14 * u, 5.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, sx * 38 * u - 9 * u, -29 * u, 5 * u, 28 * u, 2 * u); ctx.fill();
  }
  // chassis + side pods
  ctx.fillStyle = shade(c.body, -34);
  rr(ctx, -40 * u, -34 * u, 80 * u, 22 * u, 8 * u); ctx.fill();
  ctx.fillStyle = c.body;
  rr(ctx, -38 * u, -40 * u, 76 * u, 24 * u, 9 * u); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, -36 * u, -40 * u, 72 * u, 7 * u, 4 * u); ctx.fill();
  // exhausts
  for (const sx of [-26, 26]) {
    ctx.fillStyle = '#8d93a5'; rr(ctx, (sx - 6) * u, -16 * u, 12 * u, 9 * u, 3 * u); ctx.fill();
    ctx.fillStyle = '#22202e'; ctx.beginPath(); ctx.ellipse(sx * u, -8 * u, 4.4 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
  // brake lights
  ctx.fillStyle = o.brake ? '#ff2244' : '#a31630';
  if (o.brake) { ctx.shadowColor = '#ff2244'; ctx.shadowBlur = 14 * u; }
  rr(ctx, -18 * u, -24 * u, 36 * u, 5 * u, 2.5 * u); ctx.fill();
  ctx.shadowBlur = 0;
  // seat + driver torso
  ctx.fillStyle = '#1d1a28'; rr(ctx, -19 * u, -62 * u, 38 * u, 34 * u, 10 * u); ctx.fill();
  ctx.fillStyle = c.suit; rr(ctx, -15 * u, -60 * u, 30 * u, 28 * u, 9 * u); ctx.fill();
  ctx.fillStyle = c.trim; rr(ctx, -15 * u, -44 * u, 30 * u, 5 * u, 2 * u); ctx.fill();
  // arms to the wheel
  ctx.strokeStyle = c.suit; ctx.lineWidth = 8 * u; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 13 * u, -54 * u);
    ctx.quadraticCurveTo(sx * 24 * u, -46 * u, sx * 17 * u, -38 * u); ctx.stroke();
    ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(sx * 17 * u, -38 * u, 4.4 * u, 0, Math.PI * 2); ctx.fill();
  }
  // helmet with stripe + visor glint
  ctx.fillStyle = c.helmet;
  ctx.beginPath(); ctx.arc(0, -68 * u, 15 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.body;
  ctx.beginPath(); ctx.arc(0, -68 * u, 15 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-6 * u, -74 * u, 4.6 * u, 7 * u, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = shade(c.helmet, -40);
  rr(ctx, -15 * u, -58 * u, 30 * u, 4 * u, 2 * u); ctx.fill();
  // spoiler on struts, number roundel
  ctx.fillStyle = '#1d1a28';
  rr(ctx, -24 * u, -44 * u, 5 * u, 12 * u, 2 * u); ctx.fill();
  rr(ctx, 19 * u, -44 * u, 5 * u, 12 * u, 2 * u); ctx.fill();
  ctx.fillStyle = shade(c.body, -18);
  rr(ctx, -44 * u, -52 * u, 88 * u, 10 * u, 4 * u); ctx.fill();
  ctx.fillStyle = c.trim; rr(ctx, -44 * u, -52 * u, 88 * u, 4 * u, 2 * u); ctx.fill();
  for (const sx of [-1, 1]) { ctx.fillStyle = shade(c.body, -40); rr(ctx, sx * 44 * u - (sx > 0 ? 4 : 0) * u, -58 * u, 4 * u, 18 * u, 2 * u); ctx.fill(); }
  if (o.number != null && w > 46) {
    ctx.fillStyle = '#fff8ec'; ctx.beginPath(); ctx.arc(0, -47 * u, 7.6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22304a'; ctx.font = `900 ${10.5 * u}px system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(o.number), 0, -46.5 * u);
  }
  ctx.restore();

  // bubble shield over the whole kart
  if (o.shield) {
    ctx.save(); ctx.translate(x, y - 34 * u);
    const g = ctx.createRadialGradient(-18 * u, -24 * u, 6 * u, 0, 0, 62 * u);
    g.addColorStop(0, 'rgba(180,240,255,0.10)'); g.addColorStop(0.8, 'rgba(90,200,255,0.16)');
    g.addColorStop(1, 'rgba(90,200,255,0.42)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 60 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,245,255,0.75)'; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 52 * u, Math.PI * 1.15, Math.PI * 1.45); ctx.stroke();
    ctx.restore();
  }
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// Item box: a tumbling glass cube with a glowing star.
export function drawItemBox(ctx, x, y, s, t, seed = 0) {
  const bob = Math.sin(t * 3 + seed * 9) * s * 0.10;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(Math.sin(t * 2.2 + seed * 7) * 0.16);
  const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(140,240,255,0.75)'); g.addColorStop(0.5, 'rgba(90,160,255,0.45)');
  g.addColorStop(1, 'rgba(255,120,220,0.55)');
  ctx.fillStyle = g; rr(ctx, -s / 2, -s / 2, s, s, s * 0.16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, s * 0.045); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.moveTo(-s / 2, -s * 0.18); ctx.lineTo(s / 2, -s * 0.18);
  ctx.moveTo(-s * 0.18, -s / 2); ctx.lineTo(-s * 0.18, s / 2); ctx.stroke();
  // star
  ctx.fillStyle = '#fff3b0'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = s * 0.35;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.15 : s * 0.34;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawCoin(ctx, x, y, s, t, seed = 0) {
  const sq = Math.abs(Math.cos(t * 4 + seed * 6)) * 0.75 + 0.25;
  ctx.save(); ctx.translate(x, y + Math.sin(t * 3 + seed * 8) * s * 0.08); ctx.scale(sq, 1);
  const g = ctx.createRadialGradient(-s * 0.2, -s * 0.25, s * 0.1, 0, 0, s * 0.55);
  g.addColorStop(0, '#fff6c9'); g.addColorStop(0.6, '#ffd23f'); g.addColorStop(1, '#e09f1f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97e12'; ctx.lineWidth = Math.max(1, s * 0.06); ctx.stroke();
  ctx.fillStyle = '#fff0b3'; ctx.font = `900 ${s * 0.62}px system-ui,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('S', 0, s * 0.03);
  ctx.restore();
}

export function drawSlick(ctx, x, y, w, t) {
  ctx.save(); ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.55);
  g.addColorStop(0, 'rgba(70,40,110,0.92)'); g.addColorStop(0.7, 'rgba(40,22,70,0.88)');
  g.addColorStop(1, 'rgba(40,22,70,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.55, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `hsla(${(t * 60) % 360},85%,72%,0.55)`; ctx.lineWidth = Math.max(1, w * 0.02);
  ctx.beginPath(); ctx.ellipse(-w * 0.1, -w * 0.02, w * 0.3, w * 0.085, -0.15, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
  ctx.restore();
}

// Verge scenery. `h` is the sprite height in pixels, base at (x, y).
export function drawScenery(ctx, kind, x, y, h, seed, theme, t) {
  ctx.save(); ctx.translate(x, y);
  const u = h / 100;
  ctx.fillStyle = 'rgba(10,6,24,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 0, 26 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
  if (kind === 'palm') {
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 6 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(7 * u, -52 * u, 15 * u, -84 * u); ctx.stroke();
    ctx.strokeStyle = '#1f9e63'; ctx.lineWidth = 5 * u;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.05 + i * 0.16), ex = 15 * u + Math.cos(a) * 42 * u, ey = -84 * u - Math.sin(a) * 26 * u + 14 * u;
      ctx.beginPath(); ctx.moveTo(15 * u, -84 * u);
      ctx.quadraticCurveTo(15 * u + Math.cos(a) * 26 * u, -84 * u - Math.sin(a) * 30 * u, ex, ey); ctx.stroke();
    }
    ctx.fillStyle = '#8a5a2b';
    for (const dx of [9, 20]) { ctx.beginPath(); ctx.arc(dx * u, -80 * u, 5 * u, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === 'pine') {
    ctx.fillStyle = '#5a3a22'; rr(ctx, -3 * u, -22 * u, 6 * u, 22 * u, 2 * u); ctx.fill();
    const greens = ['#14532d', '#1a6b3c', '#21854c'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      const wdt = (46 - i * 11) * u, top = (-52 - i * 24) * u, bot = (-18 - i * 22) * u;
      ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(wdt / 2, bot); ctx.lineTo(-wdt / 2, bot); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,120,0.5)';
    ctx.beginPath(); ctx.moveTo(0, -100 * u); ctx.lineTo(9 * u, -78 * u); ctx.lineTo(0, -78 * u); ctx.closePath(); ctx.fill();
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#2b3245'; ctx.lineWidth = 4 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -78 * u); ctx.quadraticCurveTo(0, -88 * u, 14 * u, -88 * u); ctx.stroke();
    const glow = ctx.createRadialGradient(16 * u, -86 * u, 1, 16 * u, -86 * u, 26 * u);
    glow.addColorStop(0, 'rgba(255,230,160,0.85)'); glow.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(16 * u, -86 * u, 26 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(16 * u, -86 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'sign') {
    const boards = [['DRIFT!', '#ff5964'], ['BOOST →', '#00b4d8'], ['SUNSPILL', '#ffb03a'], ['LAP ↑', '#7bd747'], ['GP ★', '#9b5de5']];
    const [txt, col] = boards[Math.floor(seed * boards.length) % boards.length];
    ctx.fillStyle = '#3a3f52'; rr(ctx, -2.5 * u, -46 * u, 5 * u, 46 * u, 2 * u); ctx.fill();
    ctx.fillStyle = col; rr(ctx, -30 * u, -78 * u, 60 * u, 34 * u, 5 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.4 * u; rr(ctx, -27 * u, -75 * u, 54 * u, 28 * u, 4 * u); ctx.stroke();
    if (h > 34) {
      ctx.fillStyle = '#fff8ec'; ctx.font = `900 ${15 * u}px system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, -60 * u);
    }
  } else if (kind === 'rock') {
    ctx.fillStyle = '#6b6076';
    ctx.beginPath(); ctx.moveTo(-30 * u, 0); ctx.lineTo(-18 * u, -30 * u); ctx.lineTo(2 * u, -44 * u);
    ctx.lineTo(24 * u, -26 * u); ctx.lineTo(32 * u, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a7d99';
    ctx.beginPath(); ctx.moveTo(-18 * u, -30 * u); ctx.lineTo(2 * u, -44 * u); ctx.lineTo(10 * u, -18 * u); ctx.lineTo(-6 * u, -14 * u); ctx.closePath(); ctx.fill();
  } else if (kind === 'umbrella') {
    const cols = ['#ff5964', '#00b4d8', '#ffd23f', '#ff8fab'];
    ctx.strokeStyle = '#e8e0d0'; ctx.lineWidth = 3.4 * u;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4 * u, -52 * u); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#fff3e2' : cols[Math.floor(seed * 4) % 4];
      ctx.beginPath(); ctx.moveTo(4 * u, -66 * u);
      ctx.arc(4 * u, -52 * u, 38 * u, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'balloon') {
    const cols = ['#ff5964', '#ffb03a', '#00b4d8', '#9b5de5'];
    const col = cols[Math.floor(seed * 4) % 4];
    const sway = Math.sin(t * 0.9 + seed * 20) * 5 * u;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6 * u;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sway * 0.4, -44 * u, sway, -72 * u); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(sway, -88 * u, 15 * u, 18 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(sway - 5 * u, -96 * u, 4.6 * u, 8 * u, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(col, -40);
    ctx.beginPath(); ctx.moveTo(sway - 4 * u, -71 * u); ctx.lineTo(sway + 4 * u, -71 * u); ctx.lineTo(sway, -64 * u); ctx.closePath(); ctx.fill();
  } else if (kind === 'crate' || kind === 'barrel') {
    if (kind === 'crate') {
      const cols = ['#c96f2e', '#2e7fa8', '#a83a5c'];
      ctx.fillStyle = cols[Math.floor(seed * 3) % 3]; rr(ctx, -26 * u, -44 * u, 52 * u, 44 * u, 3 * u); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3 * u;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo((-26 + i * 13) * u, -44 * u); ctx.lineTo((-26 + i * 13) * u, 0); ctx.stroke(); }
      ctx.fillStyle = shade(cols[Math.floor(seed * 3) % 3], 26); rr(ctx, -26 * u, -52 * u, 40 * u, 10 * u, 3 * u); ctx.fill();
    } else {
      ctx.fillStyle = '#2e7fa8'; rr(ctx, -15 * u, -40 * u, 30 * u, 40 * u, 5 * u); ctx.fill();
      ctx.fillStyle = '#ffd23f'; rr(ctx, -15 * u, -30 * u, 30 * u, 6 * u, 2 * u); ctx.fill();
      rr(ctx, -15 * u, -14 * u, 30 * u, 6 * u, 2 * u); ctx.fill();
    }
  } else if (kind === 'crane') {
    ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 5 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16 * u, 0); ctx.lineTo(-16 * u, -96 * u); ctx.lineTo(44 * u, -96 * u); ctx.stroke();
    ctx.lineWidth = 2.6 * u; ctx.strokeStyle = 'rgba(255,176,58,0.7)';
    ctx.beginPath(); ctx.moveTo(-16 * u, -70 * u); ctx.lineTo(30 * u, -96 * u);
    ctx.moveTo(-16 * u, -44 * u); ctx.lineTo(8 * u, -96 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.moveTo(34 * u, -96 * u); ctx.lineTo(34 * u, -58 * u); ctx.stroke();
    ctx.fillStyle = '#a83a5c'; rr(ctx, 20 * u, -58 * u, 28 * u, 18 * u, 2 * u); ctx.fill();
  } else if (kind === 'stand') {
    // grandstand: raked tiers, crowd dots, striped roof
    ctx.fillStyle = '#39415e'; rr(ctx, -62 * u, -52 * u, 124 * u, 52 * u, 4 * u); ctx.fill();
    const crowd = ['#ffd23f', '#ff8fab', '#9be8ff', '#fff3e2', '#7bd747', '#ffb03a'];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 15; i++) {
      ctx.fillStyle = crowd[(i * 3 + row * 7 + Math.floor(seed * 9)) % crowd.length];
      ctx.beginPath(); ctx.arc((-54 + i * 7.6) * u, (-12 - row * 10) * u, 2.9 * u, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff3e2' : '#ff5964';
      ctx.beginPath();
      ctx.moveTo((-66 + i * 16.5) * u, -54 * u); ctx.lineTo((-58 + i * 16.5) * u, -70 * u);
      ctx.lineTo((-41.5 + i * 16.5) * u, -70 * u); ctx.lineTo((-49.5 + i * 16.5) * u, -54 * u);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'gantry') {
    // start/finish gantry spanning the road (drawn wide by caller scale)
    ctx.fillStyle = '#232a44';
    rr(ctx, -108 * u, -96 * u, 9 * u, 96 * u, 3 * u); ctx.fill();
    rr(ctx, 99 * u, -96 * u, 9 * u, 96 * u, 3 * u); ctx.fill();
    const g = ctx.createLinearGradient(-108 * u, 0, 108 * u, 0);
    g.addColorStop(0, '#ff5964'); g.addColorStop(0.5, '#ffb03a'); g.addColorStop(1, '#9b5de5');
    ctx.fillStyle = g; rr(ctx, -112 * u, -122 * u, 224 * u, 30 * u, 7 * u); ctx.fill();
    // chequer strip
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#17141f' : '#fff8ec';
      ctx.fillRect((-112 + i * 14) * u, (-96 + j * 5) * u, 14 * u, 5 * u);
    }
    if (h > 40) {
      ctx.fillStyle = '#fff8ec'; ctx.font = `900 ${19 * u}px system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★ SUNSPILL GP ★', 0, -106 * u);
    }
    // start lights
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#ff2244', '#ffb03a', '#2ee66b'][i];
      ctx.beginPath(); ctx.arc((-16 + i * 16) * u, -86 * u, 5.4 * u, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
