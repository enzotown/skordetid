/* Skördetid — plocka bara de mogna bären.
   Busken bär gröna och röda bär. Barnet plockar de mogna, låter de gröna sitta kvar,
   och när alla mogna är plockade går tiden framåt: natt, sol — och samma buske har fler
   röda bär. Tre dagar, en stjärna per dag, sedan fest. Ingen timer, inga minuspoäng:
   ett grönt bär som trycks svarar vänligt och sitter kvar. */
'use strict';

const cv = document.getElementById('c');
// Skolappar's snippet (kotten.js from skolappar.org): anonymous counts of rounds for class mode
const report = (name, value) => window.skolappar?.event(name, value);
const ctx = cv.getContext('2d');
const live = document.getElementById('sr');

const COL = {
  sky1: '#9ed8f2', sky2: '#cdeaf6', sky3: '#f4f6e4',
  hill1: '#b6e0b8', hill2: '#cdebc6',
  grass: '#7cb86a', grassD: '#66a45b', grassL: '#98cf80',
  ground: '#6aa758', soil: '#9a7048',
  pine: '#3f7a54', pineD: '#2f6042',
  bushD: '#4d8a4e', bushM: '#69a95c', bushL: '#8cc46f', bushLL: '#a9d78f',
  trunk: '#8a5a35', trunkD: '#6d4426',
  wood: '#d09a63', woodD: '#a8743f', woodL: '#e8bd8a',
  ink: '#3f4b58', dim: '#6f7d88', cream: '#fffdf7',
  star: '#f7c948', starD: '#dfa616',
  berry: '#d23f4d', berryD: '#9c2431', berryL: '#f08a90',
  green: '#a9c86e', greenD: '#7d9c4c', greenL: '#d3e6a6',
  sun: '#ffd76a', sunD: '#f0b53f',
  night: '#1b2145'
};

const SLOTS = [
  [-0.58, 0.16], [-0.30, -0.34], [0.16, -0.48], [0.55, -0.10],
  [0.36, 0.30], [-0.04, 0.04], [-0.40, 0.46], [0.04, 0.54]
];
const LEFT_PLAN = [0, 0, 0, 1, 1, 1, 2, 2];

let W = 0, H = 0, DPR = 1, U = 1;
const L = {
  groundY: 0, bx: 0, by: 0, R: 0,
  clumps: [], tufts: [], clouds: [], stars: [],
  berries: [], berryR: 26, berryHit: 50,
  basket: { x: 0, y: 0, w: 0, h: 0, rim: 0 },
  kotten: { x: 0, y: 0, w: 100 },
  suns: [], starSlots: [],
  play: { x: 0, y: 0, r: 52 },
  next: { x: 0, y: 0, r: 52 },
  again: { x: 0, y: 0, r: 52 },
  titleY: 0, pillY: 0
};

const G = {
  screen: 'intro',           // intro | spel
  phase: 'plocka',           // plocka | dagklar | natt | fest
  day: 1, stars: 0,
  berries: [], basket: [], fly: [], confetti: [], sparks: [],
  t: 0, last: 0, night: 0, nightDir: 0, nightHold: 0,
  pending: 0, pendingFn: null,
  drag: null, dragBerry: null,
  lastGreenSaid: -9, lastSay: '', shakeX: 0,
  festT: 0, popBerry: -1, popT: 0
};

/* ---------------- små hjälpmedel ---------------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function el(cx, cy, rx, ry, col) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.1, Math.abs(rx)), Math.max(0.1, Math.abs(ry)), 0, 0, Math.PI * 2);
  ctx.fillStyle = col; ctx.fill();
}
function ci(cx, cy, r, col) {
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.1, Math.abs(r)), 0, Math.PI * 2);
  ctx.fillStyle = col; ctx.fill();
}
function starPath(cx, cy, r, col, col2) {
  ctx.save(); ctx.translate(cx, cy); ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
    i ? ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = col2 || col; ctx.stroke();
  ctx.restore();
}
function text(str, x, y, size, col, align, weight) {
  ctx.font = (weight || 'bold') + ' ' + Math.round(size) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = col;
  ctx.fillText(str, x, y);
}
function fitText(str, x, y, size, maxW, col, align, weight) {
  let s = size;
  const set = () => { ctx.font = (weight || 'bold') + ' ' + Math.round(s) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif'; };
  set();
  while (ctx.measureText(str).width > maxW && s > 11) { s -= 1; set(); }
  text(str, x, y, s, col, align, weight);
}
function hash(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

/* ---------------- ljud ---------------- */
let actx = null;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
const sfx = {
  plock: () => { tone(700, 0.09, 'sine', 0.05, 0, 1050); tone(1400, 0.06, 'triangle', 0.018, 0.05); },
  land: () => { tone(330, 0.07, 'sine', 0.045, 0, 250); },
  nej: () => { tone(300, 0.14, 'sine', 0.04, 0, 235); tone(220, 0.16, 'sine', 0.03, 0.1, 190); },
  green: () => tone(520, 0.1, 'triangle', 0.022, 0, 560),
  star: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'sine', 0.045, i * 0.08)); },
  natt: () => { [523, 440, 349].forEach((f, i) => tone(f, 0.5, 'sine', 0.035, i * 0.22)); },
  morgon: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.32, 'triangle', 0.04, i * 0.12)); },
  win: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.34, 'triangle', 0.045, i * 0.11)); }
};

/* ---------------- röst ---------------- */
let röst = null;
function say(str, now) {
  /* rösten är en inspelad mp3-fil (Shipholm TTS) – saknas den är appen tyst */
  if (!str) return;
  if (window.__rost && window.__rost(str)) return;
}

/* ---------------- layout ---------------- */
function layout() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(300, window.innerWidth);
  H = Math.max(300, window.innerHeight);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const portrait = H > W;
  U = clamp(Math.min(W, H) / 760, 0.62, 1.25);

  L.groundY = Math.round(H * (portrait ? 0.705 : 0.695));
  L.bx = W * (portrait ? 0.52 : 0.53);
  L.R = portrait ? Math.min(W * 0.40, H * 0.225) : Math.min(W * 0.255, H * 0.315);
  L.by = L.groundY - L.R * 0.66;

  L.berryR = clamp(L.R * 0.135, 17, 34);
  L.berryHit = Math.max(30, L.berryR * 1.75);

  L.berries = SLOTS.map(([dx, dy], i) => ({
    x: L.bx + dx * L.R,
    y: L.by + dy * L.R * 0.92
  }));

  /* bladklumpar — samma slump varje gång */
  L.clumps = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + hash(i) * 0.5;
    const d = 0.52 + hash(i + 40) * 0.42;
    const top = clamp(0.5 - Math.sin(a) * 0.5, 0, 1);
    L.clumps.push({
      x: Math.cos(a) * L.R * d,
      y: Math.sin(a) * L.R * 0.78 * d - L.R * 0.05,
      r: L.R * (0.20 + hash(i + 90) * 0.13),
      c: top > 0.62 ? COL.bushL : (i % 3 ? COL.bushM : COL.bushD)
    });
  }

  L.tufts = [];
  for (let i = 0; i < 22; i++) {
    L.tufts.push({
      x: hash(i + 3) * W,
      y: L.groundY + 12 + hash(i + 17) * (H - L.groundY - 12),
      h: 8 + hash(i + 31) * 16,
      f: i % 5 === 0
    });
  }

  L.clouds = [
    { x: W * 0.20, y: H * 0.14, s: U * 1.0 },
    { x: W * 0.72, y: H * 0.09, s: U * 0.75 }
  ];
  L.stars = [];
  for (let i = 0; i < 42; i++) {
    L.stars.push({ x: hash(i + 7) * W, y: hash(i + 61) * L.groundY * 0.85, r: 0.8 + hash(i + 101) * 1.7 });
  }

  /* korg */
  const bw = clamp(Math.min(W * 0.27, H * 0.27), 96, 210);
  const bh = bw * 0.68;
  L.basket = {
    x: W * (portrait ? 0.185 : 0.185),
    y: L.groundY - bh * 0.52,
    w: bw, h: bh, rim: 0
  };
  L.basket.rim = L.basket.y + bh * 0.12;

  /* Kotten */
  const kw = clamp(Math.min(W, H) * 0.19, 70, 150);
  L.kotten = { x: W * (portrait ? 0.845 : 0.875), y: L.groundY + (H - L.groundY) * 0.55, w: kw };

  /* knappar */
  const br = clamp(Math.min(W, H) * 0.075, 40, 62);
  L.play = { x: W * 0.5, y: H - br - 26 * U, r: br };
  L.next = { x: W * 0.5, y: H - br - 22 * U, r: br };
  L.again = { x: W * 0.5, y: H - br - 22 * U, r: br };

  L.suns = [0, 1, 2].map(i => ({
    x: 80 + 27 * U + i * 42 * U,
    y: 30 * U, r: 15 * U
  }));
  L.starSlots = [0, 1, 2].map(i => ({ x: W - 26 * U - 22 * U - (2 - i) * 40 * U, y: 30 * U, r: 16 * U }));

  L.titleY = H * (portrait ? 0.135 : 0.145);
  L.pillY = L.titleY + 62 * U;

  G.berries.forEach((b, i) => {
    b.x = L.berries[i].x; b.y = L.berries[i].y;
  });
}

/* ---------------- speltillstånd ---------------- */
function newBush() {
  G.berries = LEFT_PLAN.map((left, i) => ({
    id: i, left, picked: false,
    p: clamp(1 - left / 3, 0, 1), pd: clamp(1 - left / 3, 0, 1),
    x: 0, y: 0, wob: 0, pop: 0
  }));
  G.basket = [];
  G.fly = []; G.confetti = []; G.sparks = [];
  G.day = 1; G.stars = 0; G.phase = 'plocka';
  G.night = 0; G.nightDir = 0; G.nightHold = 0;
  G.pending = 0; G.pendingFn = null;
  G.picks = 0; G.greenTaps = 0;
  layout();
}

function startGame() {
  newBush();
  G.screen = 'spel';
  report('round_start');
  audio();
  sfx.star();
  say('Plocka bara de mogna bären. De gröna får sitta kvar.', true);
}

function ripe() { return G.berries.filter(b => !b.picked && b.left <= 0); }

function pick(b) {
  if (b.picked || b.left > 0) return;
  b.picked = true;
  G.picks++;
  G.fly.push({ b, x0: b.x, y0: b.y, t: 0, dur: 0.46, landed: false });
  sfx.plock();
  say('Mums, ett moget bär!', true);
  sparkle(b.x, b.y);
  if (ripe().length === 0) {
    G.pending = 0.75;
    G.pendingFn = () => dayClear();
  }
}

function green(b) {
  b.wob = 1;
  G.greenTaps++;
  sfx.nej();
  if (G.t - G.lastGreenSaid > 2.2) {
    G.lastGreenSaid = G.t;
    report('hint');
    say('Den är grön. Den får sitta kvar.', true);
  }
}

function sparkle(x, y) {
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 90;
    G.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, life: 0.6, r: 2 + Math.random() * 3 });
  }
}

function dayClear() {
  if (G.phase !== 'plocka') return;
  G.phase = 'dagklar';
  G.stars = Math.min(3, G.stars + 1);
  sfx.star();
  say(G.day < 3 ? 'Alla mogna bär är plockade!' : 'Alla mogna bär är plockade! Titta så många bär!', true);
  for (let i = 0; i < 16; i++) {
    G.confetti.push({
      x: W * (0.3 + Math.random() * 0.4), y: H * 0.3,
      vx: (Math.random() - 0.5) * 200, vy: -60 - Math.random() * 160,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8,
      col: [COL.star, COL.berry, COL.mint || '#6cc3ae', COL.cream][i % 4],
      s: 5 + Math.random() * 5, t: 0, life: 2.2
    });
  }
}

function nextDay() {
  if (G.phase !== 'dagklar') return;
  if (G.day >= 3) { fest(); return; }
  G.phase = 'natt';
  G.night = 0; G.nightDir = 1; G.nightHold = 0;
  sfx.natt();
  say('Nu blir det natt. I morgon är fler bär mogna.', true);
}

function dawn() {
  G.day += 1;
  G.berries.forEach(b => {
    if (b.picked) return;
    b.left -= 1;
    b.pd = clamp(1 - b.left / 3, 0, 1);
    if (b.left <= 0) { b.pop = 1; sparkle(b.x, b.y); }
  });
  sfx.morgon();
  say('En ny dag! Titta, nu är fler bär röda.', true);
}

function fest() {
  report('round_done', Math.round(G.picks * 100 / Math.max(1, G.picks + G.greenTaps)));
  G.phase = 'fest';
  G.festT = 0;
  sfx.win();
  say('Bra jobbat! Nu är korgen full.', true);
  for (let i = 0; i < 60; i++) {
    G.confetti.push({
      x: W * (0.2 + Math.random() * 0.6), y: H * (0.15 + Math.random() * 0.2),
      vx: (Math.random() - 0.5) * 260, vy: -80 - Math.random() * 220,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9,
      col: [COL.star, COL.berry, '#6cc3ae', COL.cream, '#9ec8f0'][i % 5],
      s: 5 + Math.random() * 6, t: 0, life: 2.8
    });
  }
}

/* ---------------- pek ---------------- */
function pt(e) {
  const r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function berryAt(p) {
  let hit = null, best = 1e9;
  G.berries.forEach(b => {
    if (b.picked) return;
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < L.berryHit && d < best) { best = d; hit = b; }
  });
  return hit;
}
function inBasket(p) {
  const b = L.basket;
  return p.x > b.x - b.w / 2 - 16 && p.x < b.x + b.w / 2 + 16 &&
    p.y > b.y - 30 && p.y < b.y + b.h + 24;
}
function onDown(e) {
  audio();
  const p = pt(e);
  G.drag = p; G.dragBerry = berryAt(p);
  if (G.screen === 'intro') { return; }
  if (G.phase === 'fest') {
    if (Math.hypot(p.x - L.again.x, p.y - L.again.y) < L.again.r * 1.25) { startGame(); return; }
    popBasket(p);
  }
}
function onUp(e) {
  const p = pt(e);
  if (G.screen === 'intro') { startGame(); G.drag = null; return; }
  if (G.phase === 'dagklar') {
    if (Math.hypot(p.x - L.next.x, p.y - L.next.y) < L.next.r * 1.25) nextDay();
    G.drag = null; return;
  }
  if (G.phase === 'fest') {
    if (Math.hypot(p.x - L.again.x, p.y - L.again.y) < L.again.r * 1.25) startGame();
    else popBasket(p);
    G.drag = null; return;
  }
  if (G.phase !== 'plocka') { G.drag = null; return; }

  const atUp = berryAt(p);
  const dragged = G.drag && Math.hypot(p.x - G.drag.x, p.y - G.drag.y) > 18;
  let target = atUp;
  if (!target && dragged && G.dragBerry && !G.dragBerry.picked && inBasket(p)) target = G.dragBerry;
  if (target) {
    if (target.left <= 0) pick(target);
    else if (!dragged || !inBasket(p)) green(target);
    else green(target);
  }
  G.drag = null; G.dragBerry = null;
}
function popBasket(p) {
  const b = L.basket, n = G.basket.length;
  if (!n) return;
  /* ligger trycket i korgen? spela en liten ton och låt bäret hoppa */
  if (p.x > b.x - b.w / 2 && p.x < b.x + b.w / 2 && p.y > b.rim - 20 && p.y < b.y + b.h) {
    G.popT = 0.5;
    tone(440 + (n % 5) * 90, 0.12, 'triangle', 0.04, 0, 520 + (n % 5) * 90);
  }
}
cv.addEventListener('pointerdown', onDown, { passive: true });
cv.addEventListener('pointerup', onUp, { passive: true });
cv.addEventListener('pointercancel', () => { G.drag = null; G.dragBerry = null; });
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 120));

/* ---------------- uppdatering ---------------- */
function update(dt) {
  G.t += dt;

  G.berries.forEach(b => {
    b.p += (b.pd - b.p) * Math.min(1, dt * 3.2);
    if (Math.abs(b.pd - b.p) < 0.015) b.p = b.pd;
    if (b.wob > 0) b.wob = Math.max(0, b.wob - dt * 2.2);
    if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 1.4);
  });

  /* bär som flyger till korgen */
  for (let i = G.fly.length - 1; i >= 0; i--) {
    const f = G.fly[i];
    f.t += dt;
    const k = clamp(f.t / f.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    const tx = L.basket.x, ty = L.basket.rim - L.basket.h * 0.1;
    f.x = lerp(f.x0, tx, e);
    f.y = lerp(f.y0, ty, e) - Math.sin(e * Math.PI) * 70 * U;
    if (k >= 1 && !f.landed) {
      f.landed = true;
      G.basket.push({ id: f.b.id, t: 0 });
      sfx.land();
      G.fly.splice(i, 1);
    }
  }
  G.basket.forEach(b => { b.t = Math.min(1, b.t + dt * 4); });

  /* natt och morgon */
  if (G.nightDir !== 0) {
    if (G.nightDir > 0) {
      G.night = Math.min(1, G.night + dt * 1.15);
      if (G.night >= 1) {
        G.nightHold += dt;
        if (G.nightHold > 0.55) { G.nightDir = -1; dawn(); }
      }
    } else {
      G.night = Math.max(0, G.night - dt * 0.95);
      if (G.night <= 0) {
        G.nightDir = 0;
        G.phase = 'plocka';
        G.pending = 0; G.pendingFn = null;
      }
    }
  }

  if (G.pending > 0) {
    G.pending -= dt;
    if (G.pending <= 0 && G.pendingFn) { const fn = G.pendingFn; G.pendingFn = null; fn(); }
  }

  for (let i = G.sparks.length - 1; i >= 0; i--) {
    const s = G.sparks[i];
    s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt;
    if (s.t > s.life) G.sparks.splice(i, 1);
  }
  for (let i = G.confetti.length - 1; i >= 0; i--) {
    const c = G.confetti[i];
    c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 320 * dt;
    c.rot += c.vr * dt;
    if (c.t > c.life || c.y > H + 40) G.confetti.splice(i, 1);
  }
  if (G.popT > 0) G.popT = Math.max(0, G.popT - dt);
  if (G.phase === 'fest') G.festT += dt;
  if (G.shakeX !== 0) G.shakeX *= 0.86;
}

/* ---------------- teckning ---------------- */
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, L.groundY);
  g.addColorStop(0, COL.sky1); g.addColorStop(0.55, COL.sky2); g.addColorStop(1, COL.sky3);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, L.groundY + 2);

  /* moln */
  L.clouds.forEach((c, i) => {
    const x = ((c.x + G.t * (6 + i * 4)) % (W + 260 * U)) - 130 * U;
    ctx.save(); ctx.globalAlpha = 0.9 * (1 - G.night * 0.7);
    el(x, c.y, 52 * U * c.s, 24 * U * c.s, '#ffffff');
    el(x - 34 * U * c.s, c.y + 8 * U * c.s, 30 * U * c.s, 17 * U * c.s, '#ffffff');
    el(x + 34 * U * c.s, c.y + 6 * U * c.s, 32 * U * c.s, 18 * U * c.s, '#ffffff');
    ctx.restore();
  });

  /* kullar */
  ctx.beginPath();
  ctx.moveTo(0, L.groundY);
  ctx.quadraticCurveTo(W * 0.18, L.groundY - 90 * U, W * 0.42, L.groundY - 18 * U);
  ctx.quadraticCurveTo(W * 0.62, L.groundY - 86 * U, W * 0.82, L.groundY - 26 * U);
  ctx.quadraticCurveTo(W * 0.92, L.groundY - 60 * U, W, L.groundY - 30 * U);
  ctx.lineTo(W, L.groundY + 4); ctx.lineTo(0, L.groundY + 4);
  ctx.closePath(); ctx.fillStyle = COL.hill2; ctx.fill();
}

function drawGround() {
  const g = ctx.createLinearGradient(0, L.groundY - 10 * U, 0, H);
  g.addColorStop(0, COL.grassL); g.addColorStop(0.45, COL.grass); g.addColorStop(1, COL.grassD);
  ctx.fillStyle = g;
  ctx.fillRect(0, L.groundY - 6, W, H - L.groundY + 6);

  /* kant */
  ctx.beginPath();
  ctx.moveTo(0, L.groundY);
  for (let x = 0; x <= W; x += 24) {
    ctx.lineTo(x, L.groundY + Math.sin(x * 0.05) * 2.5);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.stroke();

  L.tufts.forEach(t => {
    const sway = Math.sin(G.t * 1.4 + t.x * 0.02) * 2;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.quadraticCurveTo(t.x + sway, t.y - t.h * 0.6, t.x + sway * 1.6, t.y - t.h);
    ctx.strokeStyle = t.f ? '#5f9b52' : '#8bc474'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    if (t.f) {
      ci(t.x + sway * 1.6, t.y - t.h, 3.4, '#fff6d8');
      ci(t.x + sway * 1.6, t.y - t.h, 1.6, COL.star);
    }
  });
}

function drawBush() {
  const { bx, by, R } = L;
  /* skugga */
  el(bx, L.groundY + 6 * U, R * 0.9, R * 0.13, 'rgba(52,86,44,.22)');

  /* stam och grenar */
  ctx.strokeStyle = COL.trunkD; ctx.lineWidth = R * 0.085; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, L.groundY + 4); ctx.lineTo(bx - R * 0.03, by + R * 0.28); ctx.stroke();
  ctx.lineWidth = R * 0.05;
  [[-0.40, -0.12], [0.36, -0.18], [-0.06, -0.34]].forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(bx, by + R * 0.22);
    ctx.quadraticCurveTo(bx + dx * R * 0.6, by + R * 0.1, bx + dx * R, by + dy * R);
    ctx.stroke();
  });

  /* mörk bas */
  el(bx, by + R * 0.05, R * 0.99, R * 0.86, COL.bushD);
  el(bx - R * 0.05, by - R * 0.06, R * 0.9, R * 0.76, COL.bushM);
  el(bx - R * 0.12, by - R * 0.16, R * 0.68, R * 0.55, COL.bushL);

  /* klumpar */
  L.clumps.forEach(c => {
    const cx = bx + c.x, cy = by + c.y;
    ci(cx, cy, c.r, c.c);
    ctx.save(); ctx.globalAlpha = 0.30;
    ci(cx - c.r * 0.3, cy - c.r * 0.34, c.r * 0.52, '#d7efbc');
    ctx.restore();
  });

  /* små löv vid kanten */
  ctx.fillStyle = COL.bushLL;
  for (let i = 0; i < 14; i++) {
    const a = hash(i + 200) * Math.PI * 2;
    const d = 0.78 + hash(i + 300) * 0.22;
    const lx = bx + Math.cos(a) * R * d, ly = by + Math.sin(a) * R * 0.78 * d;
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(a);
    el(0, 0, R * 0.10, R * 0.045, COL.bushLL);
    ctx.restore();
  }
}

/* Färgen är betydelsen: grönt = inte mogen, rött = mogen.
   Nyansen går grön → gulgrön → gul → röd, så ett bär som är moget i morgon
   ser "nästan" ut men aldrig färdigt. Bara p = 1 ger det röda bäret. */
const BERRY_RAMP = [
  [0.00, [146, 187, 96]],
  [0.50, [160, 196, 90]],
  [0.78, [206, 196, 84]],
  [0.92, [206, 96, 78]],
  [1.00, [210, 63, 77]]
];
function berryColor(b) {
  const p = clamp(b.p, 0, 1);
  let i = 0;
  while (i < BERRY_RAMP.length - 2 && p > BERRY_RAMP[i + 1][0]) i++;
  const [p0, c0] = BERRY_RAMP[i], [p1, c1] = BERRY_RAMP[i + 1];
  const k = clamp((p - p0) / (p1 - p0), 0, 1);
  const c = c0.map((v, j) => Math.round(lerp(v, c1[j], k)));
  return 'rgb(' + c.join(',') + ')';
}

function drawBerries() {
  G.berries.forEach(b => {
    if (b.picked) return;
    const wob = b.wob > 0 ? Math.sin(b.wob * 34) * b.wob * 5 : 0;
    const pop = b.pop > 0 ? 1 + Math.sin(b.pop * Math.PI) * 0.22 : 1;
    const r = L.berryR * (0.86 + b.p * 0.14) * pop;
    const x = b.x + wob, y = b.y;

    /* skugga mot busken */
    el(x + r * 0.14, y + r * 0.34, r * 0.95, r * 0.8, 'rgba(28,58,28,.24)');

    const col = berryColor(b);
    ci(x, y, r, col);
    /* ljus kant */
    ctx.save(); ctx.globalAlpha = 0.55;
    ci(x - r * 0.26, y - r * 0.3, r * 0.42, b.left <= 0 ? COL.berryL : COL.greenL);
    ctx.restore();
    /* bärets lilla krona */
    ctx.strokeStyle = b.p > 0.55 ? '#6d8f3f' : '#6d8f3f';
    ctx.lineWidth = Math.max(1.4, r * 0.10); ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.86);
      ctx.lineTo(x + Math.cos(a) * r * 0.34, y - r * 0.86 + Math.sin(a) * r * 0.34 - r * 0.08);
      ctx.stroke();
    }
    /* gnistra på mogna bär */
    if (b.left <= 0) {
      const tw = 0.55 + 0.45 * Math.sin(G.t * 3 + b.id);
      ctx.save(); ctx.globalAlpha = 0.85 * tw; ctx.translate(x + r * 0.42, y + r * 0.1); ctx.rotate(G.t * 0.8);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, rad = i % 2 ? r * 0.10 : r * 0.30;
        i ? ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.fillStyle = '#fff8d8'; ctx.fill();
      ctx.restore();
    }
  });
}

function drawKotten() {
  const k = L.kotten;
  const bob = Math.sin(G.t * 1.8) * 3 * U;
  const waving = G.screen === 'intro' || G.phase === 'fest' || G.phase === 'dagklar';
  const wave = waving ? (0.55 + 0.45 * Math.sin(G.t * 4.2)) : 0;
  el(k.x, k.y + 4, k.w * 0.42, k.w * 0.10, 'rgba(52,86,44,.22)');
  KOTTEN.drawAtFeet(ctx, k.x, k.y + bob, k.w, { wave });
}

function drawBasket() {
  const b = L.basket;
  const yTop = b.y;
  const bh = b.h;
  const rimY = yTop + bh * 0.17;         // den främre kanten — den skär bären
  const r = b.w * 0.088;

  /* skugga */
  el(b.x, yTop + bh + 2, b.w * 0.46, bh * 0.12, 'rgba(52,86,44,.22)');

  /* bakre kant (ljus trälist) */
  rr(b.x - b.w * 0.47, yTop - bh * 0.06, b.w * 0.94, bh * 0.12, bh * 0.06);
  ctx.fillStyle = COL.woodL; ctx.fill();

  /* mörk insida */
  ctx.beginPath();
  ctx.moveTo(b.x - b.w * 0.47, yTop + bh * 0.02);
  ctx.lineTo(b.x + b.w * 0.47, yTop + bh * 0.02);
  ctx.lineTo(b.x + b.w * 0.40, rimY + bh * 0.02);
  ctx.lineTo(b.x - b.w * 0.40, rimY + bh * 0.02);
  ctx.closePath();
  const gin = ctx.createLinearGradient(0, yTop, 0, rimY);
  gin.addColorStop(0, '#4f351f'); gin.addColorStop(1, '#7a5531');
  ctx.fillStyle = gin; ctx.fill();

  /* bären: en hög som vilar i öppningen, nederdelen skärs av framkanten */
  const n = Math.min(G.basket.length, 8);
  const rows = [
    { y: rimY - r * 0.28, dx: [-0.33, -0.11, 0.11, 0.33] },
    { y: rimY - r * 1.36, dx: [-0.22, 0, 0.22] },
    { y: rimY - r * 2.38, dx: [0] }
  ];
  let k = 0;
  for (let ri = 0; ri < rows.length && k < n; ri++) {
    const row = rows[ri];
    for (let ci2 = 0; ci2 < row.dx.length && k < n; ci2++, k++) {
      const bb = G.basket[k];
      const grow = clamp(bb ? bb.t : 1, 0, 1);
      const r2 = r * (0.45 + 0.55 * grow);
      const cx = b.x + row.dx[ci2] * b.w;
      const cy = row.y + (1 - grow) * 26;
      ci(cx, cy, r2, COL.berry);
      ctx.save(); ctx.globalAlpha = 0.62;
      ci(cx - r2 * 0.28, cy - r2 * 0.3, r2 * 0.38, COL.berryL);
      ctx.restore();
      ctx.lineWidth = Math.max(1.2, r2 * 0.10); ctx.strokeStyle = '#6d8f3f'; ctx.lineCap = 'round';
      for (let j = 0; j < 4; j++) {
        const a = -Math.PI / 2 + (j - 1.5) * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r2 * 0.82);
        ctx.lineTo(cx + Math.cos(a) * r2 * 0.3, cy - r2 * 0.82 + Math.sin(a) * r2 * 0.3);
        ctx.stroke();
      }
    }
  }

  /* framsida: trapets från den främre kanten ned till botten */
  ctx.beginPath();
  ctx.moveTo(b.x - b.w * 0.47, rimY);
  ctx.lineTo(b.x + b.w * 0.47, rimY);
  ctx.lineTo(b.x + b.w * 0.37, yTop + bh);
  ctx.quadraticCurveTo(b.x, yTop + bh + bh * 0.11, b.x - b.w * 0.37, yTop + bh);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, rimY, 0, yTop + bh);
  g.addColorStop(0, COL.woodL); g.addColorStop(0.45, COL.wood); g.addColorStop(1, COL.woodD);
  ctx.fillStyle = g; ctx.fill();

  /* flätning */
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(b.x - b.w * 0.47, rimY);
  ctx.lineTo(b.x + b.w * 0.47, rimY);
  ctx.lineTo(b.x + b.w * 0.37, yTop + bh);
  ctx.quadraticCurveTo(b.x, yTop + bh + bh * 0.11, b.x - b.w * 0.37, yTop + bh);
  ctx.closePath(); ctx.clip();
  ctx.strokeStyle = 'rgba(120,80,42,.30)'; ctx.lineWidth = Math.max(1.4, bh * 0.020);
  for (let i = 1; i < 5; i++) {
    const yy = rimY + ((yTop + bh - rimY) * i) / 5;
    ctx.beginPath(); ctx.moveTo(b.x - b.w * 0.5, yy); ctx.lineTo(b.x + b.w * 0.5, yy); ctx.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(b.x + i * b.w * 0.16, rimY);
    ctx.lineTo(b.x + i * b.w * 0.132, yTop + bh);
    ctx.stroke();
  }
  ctx.restore();

  /* främre kant: ljus list som tydligt skär bären */
  rr(b.x - b.w * 0.49, rimY - bh * 0.045, b.w * 0.98, bh * 0.09, bh * 0.045);
  ctx.fillStyle = COL.woodL; ctx.fill();
  ctx.strokeStyle = COL.woodD; ctx.lineWidth = Math.max(1.5, bh * 0.014); ctx.stroke();

  /* skylt med antal prickar */
  if (n > 0) {
    const tw = Math.min(b.w * 0.62, 120), th = tw * 0.44;
    const tx = b.x, ty = b.y + b.h + th * 0.78;
    rr(tx - tw / 2, ty - th / 2, tw, th, th * 0.28);
    ctx.fillStyle = COL.cream; ctx.fill();
    ctx.strokeStyle = COL.woodD; ctx.lineWidth = 2; ctx.stroke();
    const cols = Math.min(4, n), rows = Math.ceil(n / 4);
    const dr = Math.min(th * 0.16, tw * 0.075);
    const gapx = Math.min(tw * 0.16, dr * 2.6), gapy = dr * 2.5;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4), col = i % 4;
      const cnt = Math.min(4, n - row * 4);
      const x0 = tx - ((cnt - 1) * gapx) / 2;
      ci(x0 + col * gapx, ty + (row - (rows - 1) / 2) * gapy, dr, COL.berry);
    }
  }
}

function drawHUD() {
  /* dagarna: solarna uppe till vänster, i en egen ljus platta */
  const s0 = L.suns[0], s2 = L.suns[2];
  const px = s0.x - s0.r - 12 * U, pw = (s2.x + s2.r + 12 * U) - px;
  rr(px, s0.y - s0.r - 9 * U, pw, s0.r * 2 + 18 * U, (s0.r * 2 + 18 * U) / 2);
  ctx.fillStyle = 'rgba(255,253,247,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(63,75,88,.10)'; ctx.lineWidth = 1.5; ctx.stroke();

  L.suns.forEach((s, i) => {
    const dag = i + 1 <= G.day;
    const curr = i + 1 === G.day;
    ctx.save();
    if (curr) {
      ctx.globalAlpha = 0.30; ci(s.x, s.y, s.r * 1.65, COL.sun); ctx.globalAlpha = 1;
    }
    ci(s.x, s.y, s.r * (curr ? 1.0 : 0.82), dag ? COL.sun : 'rgba(140,160,170,.30)');
    if (dag) ci(s.x - s.r * 0.2, s.y - s.r * 0.2, s.r * 0.55, '#fff0ae');
    ctx.restore();
  });

  /* stjärnorna till höger: fyllda för varje klar dag, i egna ljusa brickor */
  L.starSlots.forEach((s, i) => {
    const fylld = i < G.stars;
    ci(s.x, s.y, s.r * 1.35, 'rgba(255,253,247,.82)');
    starPath(s.x, s.y, s.r, fylld ? COL.star : 'rgba(150,166,176,.28)', fylld ? COL.starD : 'rgba(63,75,88,.10)');
    if (fylld) { ctx.save(); ctx.globalAlpha = .55; ci(s.x - s.r * 0.2, s.y - s.r * 0.25, s.r * 0.22, '#fff'); ctx.restore(); }
  });
}

function drawVidare(cx, cy, t, typ, label) {
  const r = typ === 'next' ? L.next.r : L.play.r;
  const pulse = 1 + 0.035 * Math.sin(t * 6.2);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ci(cx, cy + r * 0.14, r * 1.02, '#2f4a2c');
  ctx.restore();
  ci(cx, cy, r * pulse, '#ffffff');
  const rr2 = r * 0.94 * pulse;
  ci(cx, cy, rr2 * 0.86, '#6cc3ae');

  ctx.save();
  ctx.translate(cx, cy); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffffff';
  if (typ === 'play') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.20, -r * 0.34); ctx.lineTo(r * 0.36, 0); ctx.lineTo(-r * 0.20, r * 0.34);
    ctx.closePath(); ctx.fill();
  } else if (typ === 'again') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.30, Math.PI * 0.35, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.30, -r * 0.16); ctx.lineTo(r * 0.06, -r * 0.02); ctx.lineTo(r * 0.30, r * 0.14);
    ctx.closePath(); ctx.fill();
  } else {
    /* sol med pil: nästa dag */
    ci(0, -r * 0.04, r * 0.24, '#ffffff');
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.save(); ctx.rotate(a);
      rr(-r * 0.035, -r * 0.45, r * 0.07, r * 0.11, r * 0.03); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(r * 0.22, r * 0.34); ctx.lineTo(r * 0.48, r * 0.34); ctx.lineTo(r * 0.48, r * 0.18);
    ctx.lineTo(r * 0.64, r * 0.40); ctx.lineTo(r * 0.48, r * 0.62); ctx.lineTo(r * 0.48, r * 0.46);
    ctx.lineTo(r * 0.22, r * 0.46); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  /* text under i egen ljus pill */
  if (label) {
    ctx.font = 'bold ' + Math.round(13 * U) + 'px "Trebuchet MS", system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 22 * U;
    const ty = cy + r * pulse + 15 * U;
    rr(cx - tw / 2, ty - 12 * U, tw, 24 * U, 12 * U);
    ctx.fillStyle = COL.cream; ctx.fill();
    text(label, cx, ty, 13 * U, COL.ink);
  }
}

function drawIntro() {
  /* titel */
  const t = 'SKÖRDETID';
  ctx.save();
  ctx.font = 'bold ' + Math.round(clamp(W * 0.085, 30, 62)) + 'px "Trebuchet MS", system-ui, sans-serif';
  const tw = ctx.measureText(t).width + 44 * U;
  rr(W / 2 - tw / 2, L.titleY - 36 * U, tw, 66 * U, 26 * U);
  ctx.fillStyle = 'rgba(255,253,247,.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(63,75,88,.10)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  fitText(t, W / 2, L.titleY - 2 * U, clamp(W * 0.075, 28, 54), W * 0.80, COL.ink);

  /* mening */
  ctx.font = 'bold ' + Math.round(17 * U) + 'px "Trebuchet MS", system-ui, sans-serif';
  const s = 'Plocka bara de mogna bären';
  const pw = ctx.measureText(s).width + 30 * U;
  rr(W / 2 - pw / 2, L.pillY - 4 * U, pw, 34 * U, 17 * U);
  ctx.fillStyle = COL.cream; ctx.fill();
  text(s, W / 2, L.pillY + 13 * U, 17 * U, COL.ink);

  drawVidare(L.play.x, L.play.y, G.t, 'play', 'BÖRJA');
}

function drawNight() {
  const a = G.night;
  ctx.save();
  ctx.fillStyle = 'rgba(24,30,66,' + (0.66 * a) + ')';
  ctx.fillRect(0, 0, W, H);
  /* stjärnor */
  L.stars.forEach(s => {
    ctx.globalAlpha = a * (0.35 + 0.65 * hash(s.x + s.y));
    ci(s.x, s.y, s.r, '#fff8dc');
  });
  ctx.globalAlpha = a;
  const mx = W * 0.80, my = H * 0.14;
  ci(mx, my, 26 * U, '#fdf6d8');
  ci(mx + 12 * U, my - 6 * U, 22 * U, 'rgba(24,30,66,' + (0.55 + 0.35 * a) + ')');
  ctx.restore();

  if (a > 0.35) {
    ctx.save();
    ctx.globalAlpha = clamp((a - 0.35) / 0.4, 0, 1);
    text(G.nightDir > 0 ? 'Gonatt!' : 'God morgon!', W / 2, H * 0.42, clamp(W * 0.055, 24, 44), '#fff8dc');
    ctx.restore();
  }
}

function drawFest() {
  ctx.save();
  ctx.globalAlpha = clamp(G.festT * 2, 0, 1);
  const t = 'SKÖRDETID!';
  ctx.font = 'bold ' + Math.round(clamp(W * 0.085, 28, 58)) + 'px "Trebuchet MS", system-ui, sans-serif';
  const tw = ctx.measureText(t).width + 48 * U;
  rr(W / 2 - tw / 2, L.titleY - 34 * U, tw, 64 * U, 26 * U);
  ctx.fillStyle = 'rgba(255,253,247,.94)'; ctx.fill();
  ctx.restore();
  fitText(t, W / 2, L.titleY, clamp(W * 0.072, 26, 52), W * 0.8, COL.ink);
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  drawSky();
  drawGround();
  drawBasket();
  drawBush();
  drawBerries();
  drawKotten();

  if (G.screen === 'intro') drawIntro();
  else {
    drawHUD();
    if (G.phase === 'dagklar') {
      /* dags för nästa dag */
      drawVidare(L.next.x, L.next.y, G.t, 'next', G.day < 3 ? 'NÄSTA DAG' : 'FEST');
    }
    if (G.phase === 'fest') {
      drawFest();
      drawVidare(L.again.x, L.again.y, G.t, 'again', 'EN GÅNG TILL');
    }
  }

  /* flygande bär */
  G.fly.forEach(f => {
    const r = L.berryR;
    ci(f.x, f.y, r * 0.9, COL.berry);
    ctx.save(); ctx.globalAlpha = .6;
    ci(f.x - r * 0.26, f.y - r * 0.28, r * 0.34, COL.berryL);
    ctx.restore();
  });

  /* gnistor */
  G.sparks.forEach(s => {
    ctx.save();
    ctx.globalAlpha = clamp(1 - s.t / s.life, 0, 1);
    ci(s.x, s.y, s.r, '#fff3b0');
    ctx.restore();
  });

  /* konfetti */
  G.confetti.forEach(c => {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(1 - c.t / c.life, 0, 1);
    ctx.fillStyle = c.col;
    ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s * 0.62);
    ctx.restore();
  });

  if (G.night > 0) drawNight();
}

/* ---------------- loop ---------------- */
function frame(ts) {
  const dt = G.last ? Math.min(0.05, (ts - G.last) / 1000) : 0.016;
  G.last = ts;
  try { update(dt); draw(); } catch (e) { (window.__errs = window.__errs || []).push(String(e && e.stack || e)); }
  requestAnimationFrame(frame);
}

layout();
newBush();
G.screen = 'intro';
requestAnimationFrame(frame);

/* service worker: bara live, så lokala tester inte serverar gammal kod */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------------- testkrok ---------------- */
window.__sk = {
  state: () => ({
    screen: G.screen, phase: G.phase, day: G.day, stars: G.stars,
    basket: G.basket.length, night: +G.night.toFixed(2),
    ripe: G.berries.filter(b => !b.picked && b.left <= 0).length,
    green: G.berries.filter(b => !b.picked && b.left > 0).length,
    errs: (window.__errs || []).slice()
  }),
  berries: () => G.berries.filter(b => !b.picked).map(b => ({
    id: b.id, left: b.left, x: Math.round(b.x), y: Math.round(b.y), p: +b.p.toFixed(2)
  })),
  pos: (id) => { const b = G.berries.find(x => x.id === id); return b ? { x: b.x, y: b.y, left: b.left, picked: b.picked } : null; },
  tap: (id) => {
    const b = G.berries.find(x => x.id === id);
    if (!b) return false;
    fire('pointerdown', b.x, b.y);
    fire('pointerup', b.x, b.y);
    return true;
  },
  tapXY: (x, y) => { fire('pointerdown', x, y); fire('pointerup', x, y); },
  drag: (id) => {
    const b = G.berries.find(x => x.id === id);
    if (!b) return false;
    fire('pointerdown', b.x, b.y);
    fire('pointerup', L.basket.x, L.basket.rim);
    return true;
  },
  next: () => { const p = { x: L.next.x, y: L.next.y }; fire('pointerdown', p.x, p.y); fire('pointerup', p.x, p.y); },
  play: () => { fire('pointerdown', L.play.x, L.play.y); fire('pointerup', L.play.x, L.play.y); },
  start: () => startGame(),
  fest: () => fest(),
  layout: () => ({ W, H, groundY: L.groundY, basket: L.basket, kotten: L.kotten, berryR: L.berryR, berries: L.berries, play: L.play, next: L.next }),
  said: () => G.lastSay
};
function fire(type, x, y) {
  const r = cv.getBoundingClientRect();
  cv.dispatchEvent(new PointerEvent(type, {
    clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true
  }));
}