/* SnackTrain-Führerschein: kleines Browserspiel ohne externe Bibliotheken.
   Welt-Koordinaten in Zentimetern, Ursprung = Tischmitte, x nach rechts, y nach unten. */
'use strict';
(() => {
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const TAU = Math.PI * 2;
let R = Math.random;
const rnd = (a, b) => a + R() * (b - a);
const pick = a => a[Math.floor(R() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- Konstanten
const TW = 230, TH = 160, FLOOR = 12, VW = TW + 2 * FLOOR, VH = TH + 2 * FLOOR;
const OVER = 7.6;          // halbe Breite der Schalen-Anhänger
const VMAX = 42;           // cm/s bei vollem Hebel
const ACC = 75;            // cm/s²
const TOL = 4.5;           // Halte-Toleranz (cm) für Schale/Lok
const HOLD = 0.5;          // so lange muss die Lok stehen (s)
const A_SPILL = 58;        // Querbeschleunigung, ab der gekleckert wird (cm/s²)
const LOCO = [[0, 11], [11.8, 20.8], [21.6, 32.6]];
const BOWLS = [44, 63, 82, 101, 120];
const TASKS = 5;

const ING = {
  kaese: { n: 'Raclettekäse', e: '🧀', k: 7 }, kartoffel: { n: 'Kartoffeln', e: '🥔', k: 6 },
  pilz: { n: 'Champignons', e: '🍄', k: 8 }, gurke: { n: 'Gewürzgurken', e: '🥒', k: 6 },
  paprika: { n: 'Paprika', e: '🫑', k: 9 }, mais: { n: 'Mais', e: '🌽', k: 16 },
  zwiebel: { n: 'Perlzwiebeln', e: '🧅', k: 10 }, tomate: { n: 'Tomaten', e: '🍅', k: 7 },
  dip: { n: 'Knoblauchdip', e: '🧄', liquid: '#efe6cc', k: 0 },
  gummi: { n: 'Gummibärchen', e: '🐻', k: 9 }, schoko: { n: 'Schokolade', e: '🍫', k: 7 },
  marsh: { n: 'Marshmallows', e: '☁️', k: 8 }, erdbeere: { n: 'Erdbeeren', e: '🍓', k: 6 },
  streusel: { n: 'Streusel', e: '🌈', k: 26 }, keks: { n: 'Kekse', e: '🍪', k: 5 },
  popcorn: { n: 'Popcorn', e: '🍿', k: 10 }, banane: { n: 'Bananen', e: '🍌', k: 7 },
  schokososse: { n: 'Schokosoße', e: '🥣', liquid: '#5b3119', k: 0 },
};
const THEMES = {
  raclette: { cls: 'R', clsName: 'Raclette-Express', cargo: 'Raclette-Zutaten',
    solids: ['kaese', 'kartoffel', 'pilz', 'gurke', 'paprika', 'mais', 'zwiebel', 'tomate'], sauce: 'dip',
    seats: [{ n: 'Platz Rot', e: '🔴', c: '#d62839' }, { n: 'Platz Blau', e: '🔵', c: '#2d6cdf' }, { n: 'Platz Grün', e: '🟢', c: '#2f9e5b' }, { n: 'Platz Gelb', e: '🟡', c: '#e9b949' }] },
  suess: { cls: 'S', clsName: 'Süßigkeiten-Shuttle', cargo: 'Süßigkeiten',
    solids: ['gummi', 'schoko', 'marsh', 'erdbeere', 'streusel', 'keks', 'popcorn', 'banane'], sauce: 'schokososse',
    seats: [{ n: 'Teddy', e: '🧸', toy: 'teddy', c: '#b07a45' }, { n: 'Ente', e: '🦆', toy: 'ente', c: '#f5c518' }, { n: 'Hase', e: '🐰', toy: 'hase', c: '#f2a7c3' }, { n: 'Dino', e: '🦕', toy: 'dino', c: '#5cb85c' }] },
};

// ---------------------------------------------------------------- Strecke
function makeTrack(P) {
  const n = P.length, cum = [0]; let L = 0;
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(L); }
  const N = Math.round(L), step = L / N, X = new Float32Array(N), Y = new Float32Array(N), A = new Float32Array(N), K = new Float32Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const d = i * step; while (cum[j + 1] < d) j++;
    const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1), a = P[j], b = P[(j + 1) % n];
    X[i] = a[0] + (b[0] - a[0]) * t; Y[i] = a[1] + (b[1] - a[1]) * t;
  }
  for (let i = 0; i < N; i++) { const p = (i + N - 1) % N, q = (i + 1) % N; A[i] = Math.atan2(Y[q] - Y[p], X[q] - X[p]); }
  const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
  const K0 = new Float32Array(N);
  for (let i = 0; i < N; i++) K0[i] = ad(A[(i + 3) % N], A[(i + N - 3) % N]) / (6 * step);
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += K0[(i + k + N) % N]; K[i] = s / 7; }
  const T = { X, Y, A, K, N, L, step };
  T.wrap = s => ((s % L) + L) % L;
  T.wd = (a, b) => { let d = T.wrap(a - b); return d > L / 2 ? d - L : d; };
  T.pos = s => { s = T.wrap(s); const f = s / step, i = Math.floor(f) % N, t = f - Math.floor(f), k = (i + 1) % N; return { x: X[i] + (X[k] - X[i]) * t, y: Y[i] + (Y[k] - Y[i]) * t }; };
  T.ang = s => A[Math.round(T.wrap(s) / step) % N];
  T.kap = s => K[Math.round(T.wrap(s) / step) % N];
  T.near = (x, y) => { let b = 1e18, bi = 0; for (let i = 0; i < N; i++) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < b) { b = d; bi = i; } } return { s: bi * step, d: Math.sqrt(b), i: bi }; };
  T.inside = (x, y) => { let c = false; for (let i = 0, k = N - 1; i < N; k = i++) { if ((Y[i] > y) !== (Y[k] > y) && x < (X[k] - X[i]) * (y - Y[i]) / (Y[k] - Y[i]) + X[i]) c = !c; } return c; };
  return T;
}

function genTrack() {
  for (let tries = 0; tries < 600; tries++) {
    const a = rnd(58, 82), b = rnd(34, 48), n = rnd(2, 3.4), h = [];
    const nh = Math.floor(rnd(0, 3.2));
    for (let i = 0; i < nh; i++) h.push({ k: 2 + Math.floor(R() * 3), amp: rnd(0.03, 0.12) * (R() < 0.5 ? -1 : 1), ph: R() * TAU });
    const rot = R() < 0.35 ? rnd(-0.14, 0.14) : 0, cx = rnd(-8, 8), cy = rnd(-4, 4), P = [];
    for (let i = 0; i < 720; i++) {
      const t = i / 720 * TAU, c = Math.cos(t), s = Math.sin(t);
      let r = Math.pow(Math.pow(Math.abs(c) / a, n) + Math.pow(Math.abs(s) / b, n), -1 / n), m = 1;
      for (const q of h) m += q.amp * Math.cos(q.k * t + q.ph);
      r *= m; const x = r * c, y = r * s;
      P.push([x * Math.cos(rot) - y * Math.sin(rot) + cx, x * Math.sin(rot) + y * Math.cos(rot) + cy]);
    }
    const T = makeTrack(P);
    let ok = true, mx = 0, my = 0;
    for (let i = 0; i < T.N && ok; i++) {
      if (Math.abs(T.X[i]) > TW / 2 - 30 || Math.abs(T.Y[i]) > TH / 2 - 30) ok = false;
      if (Math.abs(T.K[i]) > 1 / 21) ok = false;
      mx += T.X[i]; my += T.Y[i];
    }
    if (!ok) continue;
    T.cx = mx / T.N; T.cy = my / T.N;
    if (T.near(T.cx, T.cy).d < OVER + 24) continue;
    return T;
  }
  const P = []; for (let i = 0; i < 360; i++) { const t = i / 360 * TAU; P.push([70 * Math.cos(t), 40 * Math.sin(t)]); }
  const T = makeTrack(P); T.cx = 0; T.cy = 0; return T;
}

// ---------------------------------------------------------------- Tisch decken
let theme = 'raclette', themeChoice = 'random', world = null;

function genWorld(key) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const w = tryWorld(key);
    if (w) return w;
  }
  return tryWorld(key, true);
}

function tryWorld(key, force) {
  const th = THEMES[key], T = genTrack(), objs = [], stations = [], tags = [];
  const free = (x, y, r, gap) => { for (const o of objs) if (Math.hypot(o.x - x, o.y - y) < o.r + r + (gap || 1.5)) return false; return true; };
  const inTable = (x, y, r) => Math.abs(x) <= TW / 2 - r - 1.5 && Math.abs(y) <= TH / 2 - r - 1.5;
  const arcOk = (s, sep) => stations.every(st => Math.abs(T.wd(s, st.s)) >= sep);

  objs.push({ k: key === 'raclette' ? 'raclette' : 'castle', x: T.cx, y: T.cy, r: 23, rot: R() * TAU });

  function place(r, dmin, dmax, opt) {
    for (let relax = 0; relax < 3; relax++) {
      const sep = opt.sep * (1 - relax * 0.25), cands = [];
      for (let i = 0; i < 1500 && cands.length < 40; i++) {
        const x = rnd(-TW / 2 + r + 2, TW / 2 - r - 2), y = rnd(-TH / 2 + r + 2, TH / 2 - r - 2);
        if (!free(x, y, r)) continue;
        const nr = T.near(x, y);
        if (nr.d < dmin || nr.d > dmax) continue;
        if (opt.outside && T.inside(x, y)) continue;
        if (sep && !arcOk(nr.s, sep)) continue;
        let score = 0;
        if (stations.length) score = Math.min(...stations.map(st => Math.abs(T.wd(nr.s, st.s))));
        cands.push({ x, y, s: nr.s, i: nr.i, score: score + R() * 8 });
      }
      if (cands.length) { cands.sort((a, b) => b.score - a.score); return cands[0]; }
    }
    return null;
  }
  function placeNear(cx, cy, r, maxD, gap) {
    for (let i = 0; i < 300; i++) {
      const a = R() * TAU, d = rnd(0, maxD), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (!inTable(x, y, r) || !free(x, y, r, gap)) continue;
      if (T.near(x, y).d < OVER + r + 1.2) continue;
      return { x, y };
    }
    return null;
  }
  const outward = (x, y, i) => { const dx = x - T.X[i], dy = y - T.Y[i], l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };

  // Sitzplätze (Teller) außen an der Strecke
  const seatDefs = shuffle(th.seats);
  for (const sd of seatDefs) {
    const p = place(11, OVER + 12.5, OVER + 20, { outside: true, sep: 46 });
    if (!p) continue;
    const o = { k: 'plate', x: p.x, y: p.y, r: 11, items: [], seat: sd, rot: R() * TAU };
    objs.push(o);
    const st = { type: 'seat', s: p.s, obj: o, name: sd.n, e: sd.e, def: sd };
    stations.push(st); o.st = st;
    const ow = outward(p.x, p.y, p.i);
    if (key === 'raclette') {
      const nap = { k: 'napkin', x: p.x, y: p.y, r: 0, c: sd.c, rot: Math.atan2(ow.y, ow.x) };
      objs.splice(objs.length - 1, 0, nap);
      const g = placeNear(p.x + ow.x * 15, p.y + ow.y * 15, 9, 10, 1.5);
      if (g) objs.push({ k: 'pan', x: g.x, y: g.y, r: 9, rot: Math.atan2(ow.y, ow.x) + rnd(-0.6, 0.6) });
      const gl = placeNear(p.x, p.y, 4.4, 20, 1.5);
      if (gl) objs.push({ k: 'glass', x: gl.x, y: gl.y, r: 4.4 });
    } else {
      const gx = p.x + ow.x * 18, gy = p.y + ow.y * 18;
      if (inTable(gx, gy, 6) && free(gx, gy, 7, 0.5)) objs.push({ k: sd.toy, x: gx, y: gy, r: 7.5, rot: Math.atan2(-ow.y, -ow.x) + Math.PI / 2 });
      else { const g = placeNear(p.x + ow.x * 10, p.y + ow.y * 10, 7.5, 16, 1); if (g) objs.push({ k: sd.toy, x: g.x, y: g.y, r: 7.5, rot: Math.atan2(p.y - g.y, p.x - g.x) + Math.PI / 2 }); }
      const c = placeNear(p.x, p.y, 3.6, 20, 1.5);
      if (c) objs.push({ k: 'cup', x: c.x, y: c.y, r: 3.6, c: sd.c });
    }
  }
  const seats = stations.filter(s => s.type === 'seat');

  // Zutaten-Behälter nah an der Strecke
  const solids = shuffle(th.solids).slice(0, 5), conts = [th.sauce, ...solids];
  for (const ing of conts) {
    const board = ing === 'kaese', liquid = !!ING[ing].liquid, r = board ? 8.5 : liquid ? 7 : 6.5;
    const p = place(r, OVER + r + 1.3, OVER + r + 5, { sep: 26 });
    if (!p) continue;
    const ang = T.A[p.i];
    const o = { k: board ? 'board' : liquid ? 'pot' : 'cbowl', x: p.x, y: p.y, r, ing, rot: ang + (board ? 0 : R() * TAU), fill: [], col: pick(['#fbfaf6', '#f1e6d2', '#d9e4ef', '#e9d3c3', '#dfe9dc']) };
    if (!liquid) { const k = board ? 7 : Math.min(12, ING[ing].k + 3); for (let i = 0; i < k; i++) { const a = R() * TAU, d = Math.sqrt(R()) * (board ? 3 : r - 2.6); o.fill.push({ x: board ? (i - k / 2 + 0.5) * 1.55 : Math.cos(a) * d, y: board ? rnd(-0.6, 0.6) : Math.sin(a) * d, r: board ? 0.25 + rnd(-0.1, 0.1) : R() * TAU, sd: R() }); } }
    objs.push(o);
    const st = { type: 'cont', s: p.s, obj: o, ing, name: ING[ing].n, e: ING[ing].e };
    stations.push(st); o.st = st;
  }
  const contsSt = stations.filter(s => s.type === 'cont');
  if (!force && (seats.length < 3 || contsSt.filter(c => !ING[c.ing].liquid).length < 3 || !contsSt.some(c => ING[c.ing].liquid))) return null;

  // Deko
  const decoKinds = key === 'raclette' ? ['glass', 'glass', 'mill', 'carafe', 'pan', 'mill'] : ['ball', 'top', 'car', 'blocks', 'duckling', 'rings', 'ball'];
  const decoCount = {};
  for (let i = 0; i < 16; i++) {
    const k = pick(decoKinds);
    if ((decoCount[k] = (decoCount[k] || 0) + 1) > 2) continue;
    const r = { glass: 4.4, mill: 3.4, carafe: 6, pan: 9, ball: 4.5, top: 4.6, car: 5.5, blocks: 6.5, duckling: 3.6, rings: 5 }[k];
    for (let t = 0; t < 60; t++) {
      const x = rnd(-TW / 2 + r + 2, TW / 2 - r - 2), y = rnd(-TH / 2 + r + 2, TH / 2 - r - 2);
      if (!free(x, y, r, 3) || T.near(x, y).d < OVER + r + 1.5) continue;
      objs.push({ k, x, y, r, rot: R() * TAU, c: pick(['#e63946', '#2d6cdf', '#2f9e5b', '#f4a300', '#9b5de5']) });
      break;
    }
  }
  // Kabel des Raclette-Ofens bis zur nächsten Tischkante
  let cable = null;
  if (key === 'raclette') {
    const ex = T.cx < 0 ? -TW / 2 - 20 : TW / 2 + 20, ey = rnd(-TH / 4, TH / 4);
    cable = [[T.cx, T.cy], [T.cx + (ex - T.cx) * 0.45, T.cy + rnd(-12, 12)], [T.cx + (ex - T.cx) * 0.8, ey + rnd(-10, 10)], [ex, ey]];
  }
  const cloth = { a: rnd(-0.07, 0.07), w: rnd(176, 196), h: rnd(118, 132), x: rnd(-6, 6), y: rnd(-4, 4) };
  // Planken des Fußbodens
  const planks = []; for (let y = -260; y < 260; y += 13) { let x = -300 + rnd(-60, 0); while (x < 300) { const l = rnd(50, 110); planks.push([x, y, l, R()]); x += l; } }
  return { key, T, objs, stations, seats, conts: contsSt, cable, cloth, planks, tags };
}

// ---------------------------------------------------------------- Zeichnen: Helfer
let SPX = 1;   // Gerätepixel pro cm (für Schatten)
function sh(g, blur, ox, oy, a) { g.shadowColor = `rgba(20,18,30,${a == null ? 0.3 : a})`; g.shadowBlur = blur * SPX; g.shadowOffsetX = (ox || 0) * SPX; g.shadowOffsetY = (oy || 0) * SPX; }
function nosh(g) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0; }
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
function fillC(g, c) { g.fillStyle = c; g.fill(); }
function strokeC(g, c, w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); }

const GUMMI = ['#e63946', '#f77f00', '#fcbf49', '#7cb518', '#f1f1e6', '#c1121f'];
const SPRINK = ['#e63946', '#2d6cdf', '#fcbf49', '#7cb518', '#f72585', '#ffffff'];
function drawItem(g, t, x, y, rot, sd, sc) {
  g.save(); g.translate(x, y); g.rotate(rot || 0); if (sc && sc !== 1) g.scale(sc, sc);
  switch (t) {
    case 'kaese':
      rr(g, -1.8, -1.15, 3.6, 2.3, 0.35); fillC(g, '#f7cf52'); strokeC(g, '#d9a521', 0.14);
      rr(g, -1.8, -1.15, 3.6, 0.5, 0.25); fillC(g, '#e3a83a');
      circ(g, -0.6, 0.25, 0.32); fillC(g, '#e9b83e'); circ(g, 0.85, -0.05, 0.22); fillC(g, '#e9b83e'); break;
    case 'kartoffel':
      ell(g, 0, 0, 1.35, 1.0); fillC(g, '#d8a965'); strokeC(g, '#b5833f', 0.12);
      circ(g, -0.4, -0.2, 0.12); fillC(g, '#a8763a'); circ(g, 0.5, 0.3, 0.1); fillC(g, '#a8763a');
      ell(g, -0.3, -0.35, 0.5, 0.25, -0.3); fillC(g, 'rgba(255,240,200,.45)'); break;
    case 'pilz':
      g.beginPath(); g.arc(0, -0.15, 1.15, Math.PI, 0); g.lineTo(0.45, -0.15); g.lineTo(0.42, 1.0); g.lineTo(-0.42, 1.0); g.lineTo(-0.45, -0.15); g.closePath();
      fillC(g, '#f0e4cf'); strokeC(g, '#b99c74', 0.14);
      g.beginPath(); g.arc(0, -0.15, 0.85, Math.PI, 0); strokeC(g, '#d9c4a2', 0.12); break;
    case 'gurke':
      ell(g, 0, 0, 1.45, 0.72); fillC(g, '#55762a'); strokeC(g, '#3d5a1c', 0.12);
      for (let i = -2; i <= 2; i++) { circ(g, i * 0.5, (i % 2) * 0.25, 0.1); fillC(g, '#87a948'); }
      ell(g, 0, -0.3, 0.9, 0.15); fillC(g, 'rgba(255,255,255,.25)'); break;
    case 'paprika':
      g.beginPath(); g.arc(0, 2.2, 2.3, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.lineCap = 'round';
      strokeC(g, sd < 0.34 ? '#d62828' : sd < 0.67 ? '#f6bd1d' : '#4c9a2a', 0.75); g.lineCap = 'butt'; break;
    case 'mais':
      circ(g, 0, 0, 0.45); fillC(g, '#f4c430'); circ(g, -0.12, -0.12, 0.15); fillC(g, '#fde58a'); break;
    case 'zwiebel':
      circ(g, 0, 0, 0.62); fillC(g, '#f8f4e9'); strokeC(g, '#d5ccb5', 0.1); circ(g, -0.18, -0.2, 0.18); fillC(g, '#fff'); break;
    case 'tomate':
      circ(g, 0, 0, 0.95); fillC(g, '#de3a2f'); circ(g, -0.3, -0.3, 0.25); fillC(g, 'rgba(255,255,255,.35)');
      g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.45, Math.sin(a) * 0.45); } strokeC(g, '#3f8a2a', 0.16); break;
    case 'gummi': {
      const c = GUMMI[Math.floor(sd * GUMMI.length)]; g.fillStyle = c; g.globalAlpha *= 0.92;
      circ(g, 0, -0.75, 0.5); g.fill(); circ(g, -0.38, -1.12, 0.2); g.fill(); circ(g, 0.38, -1.12, 0.2); g.fill();
      ell(g, 0, 0.3, 0.62, 0.75); g.fill(); circ(g, -0.6, 0.0, 0.22); g.fill(); circ(g, 0.6, 0.0, 0.22); g.fill();
      circ(g, -0.38, 0.98, 0.24); g.fill(); circ(g, 0.38, 0.98, 0.24); g.fill();
      g.globalAlpha = 1; circ(g, -0.15, -0.9, 0.12); fillC(g, 'rgba(255,255,255,.55)'); break; }
    case 'schoko':
      rr(g, -0.85, -0.85, 1.7, 1.7, 0.18); fillC(g, '#6a3a1f'); strokeC(g, '#4a2612', 0.12);
      g.beginPath(); g.moveTo(0, -0.85); g.lineTo(0, 0.85); g.moveTo(-0.85, 0); g.lineTo(0.85, 0); strokeC(g, '#4f2914', 0.1); break;
    case 'marsh':
      circ(g, 0, 0, 0.88); fillC(g, sd < 0.5 ? '#ffd3e2' : '#fff6ef'); strokeC(g, sd < 0.5 ? '#e9a8c0' : '#e6d6cc', 0.12);
      circ(g, -0.25, -0.25, 0.3); fillC(g, 'rgba(255,255,255,.7)'); break;
    case 'erdbeere':
      g.beginPath(); g.moveTo(0, 1.2); g.bezierCurveTo(-1.4, 0.2, -1.1, -1.0, 0, -0.75); g.bezierCurveTo(1.1, -1.0, 1.4, 0.2, 0, 1.2);
      fillC(g, '#e53935'); g.fillStyle = '#ffe082'; for (const [a, b] of [[-0.4, -0.2], [0.35, -0.3], [0, 0.2], [-0.3, 0.5], [0.3, 0.55], [0, -0.45]]) { circ(g, a, b, 0.07); g.fill(); }
      g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.55; g.moveTo(0, -0.8); g.lineTo(Math.cos(a) * 0.6, -0.8 + Math.sin(a) * 0.45); } strokeC(g, '#43a047', 0.22); break;
    case 'streusel':
      rr(g, -0.45, -0.13, 0.9, 0.26, 0.13); fillC(g, SPRINK[Math.floor(sd * SPRINK.length)]); break;
    case 'keks':
      circ(g, 0, 0, 1.3); fillC(g, '#d9a35b'); strokeC(g, '#b47d3a', 0.12); g.fillStyle = '#4a2612';
      for (const [a, b] of [[-0.5, -0.3], [0.4, -0.5], [0.1, 0.4], [-0.4, 0.55], [0.7, 0.3]]) { circ(g, a, b, 0.17); g.fill(); } break;
    case 'popcorn':
      g.fillStyle = '#fff7df'; for (const [a, b] of [[-0.35, -0.2], [0.35, -0.25], [0, 0.32], [0.05, -0.5]]) { circ(g, a, b, 0.45); g.fill(); }
      circ(g, 0, 0, 0.25); fillC(g, '#f2cf6b'); break;
    case 'banane':
      circ(g, 0, 0, 0.85); fillC(g, '#fbf0bf'); strokeC(g, '#e6d38a', 0.14); g.fillStyle = '#b59a52';
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; circ(g, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.07); g.fill(); } break;
    default: // Tropfen (Soße)
      circ(g, 0, 0, 0.75); fillC(g, t); circ(g, -0.22, -0.22, 0.22); fillC(g, 'rgba(255,255,255,.4)');
  }
  g.restore();
}

// ---------------------------------------------------------------- Zeichnen: Szene (statisch)
function drawFloor(g, W) {
  g.fillStyle = '#c99a63'; g.fillRect(-400, -400, 800, 800);
  for (const [x, y, l, s] of W.planks) {
    g.fillStyle = `hsl(${30 + s * 6},${42 + s * 10}%,${52 + s * 9}%)`; g.fillRect(x, y, l - 0.4, 12.6);
    g.fillStyle = 'rgba(90,50,20,.08)'; g.fillRect(x, y + 3 + s * 6, l - 0.4, 0.3);
  }
}
function drawTable(g, W) {
  sh(g, 6, 1.5, 2.5, 0.35); rr(g, -TW / 2, -TH / 2, TW, TH, 3); fillC(g, '#f5f3ee'); nosh(g);
  const gr = g.createLinearGradient(0, -TH / 2, 0, TH / 2); gr.addColorStop(0, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(0,0,0,.04)');
  rr(g, -TW / 2, -TH / 2, TW, TH, 3); fillC(g, gr);
  const c = W.cloth;
  g.save(); g.translate(c.x, c.y); g.rotate(c.a);
  sh(g, 2, 0.3, 0.6, 0.25);
  if (W.key === 'raclette') {
    g.fillStyle = '#1f2b45'; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); nosh(g);
    g.save(); g.beginPath(); g.rect(-c.w / 2, -c.h / 2, c.w, c.h); g.clip();
    for (let i = -c.w / 2; i < c.w / 2; i += 1.1) { g.fillStyle = i % 2.2 < 1.1 ? 'rgba(120,140,190,.07)' : 'rgba(0,0,0,.08)'; g.fillRect(i, -c.h / 2, 0.45, c.h); }
    for (let j = -c.h / 2; j < c.h / 2; j += 1.3) { g.fillStyle = 'rgba(140,160,210,.05)'; g.fillRect(-c.w / 2, j, c.w, 0.5); }
    g.restore();
    g.strokeStyle = '#2b3a5c'; g.lineWidth = 0.3;
    for (let i = -c.w / 2; i < c.w / 2; i += 0.9) { g.beginPath(); g.moveTo(i, -c.h / 2); g.lineTo(i + 0.2, -c.h / 2 - 1.6 - (i * 7 % 1)); g.moveTo(i, c.h / 2); g.lineTo(i - 0.2, c.h / 2 + 1.6 + (i * 5 % 1)); g.stroke(); }
  } else {
    g.fillStyle = '#fff4f6'; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); nosh(g);
    g.save(); g.beginPath(); g.rect(-c.w / 2, -c.h / 2, c.w, c.h); g.clip(); g.fillStyle = 'rgba(240,110,150,.22)';
    for (let i = -c.w / 2; i < c.w / 2; i += 10) g.fillRect(i, -c.h / 2, 5, c.h);
    for (let j = -c.h / 2; j < c.h / 2; j += 10) g.fillRect(-c.w / 2, j, c.w, 5);
    g.restore();
    rr(g, -c.w / 2, -c.h / 2, c.w, c.h, 0.5); strokeC(g, '#f3a5bd', 0.6);
  }
  g.restore();
}
function trackPath(g, T, off) {
  g.beginPath();
  for (let i = 0; i <= T.N; i++) { const k = i % T.N, a = T.A[k], x = T.X[k] - Math.sin(a) * off, y = T.Y[k] + Math.cos(a) * off; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.closePath();
}
function drawTrack(g, T) {
  g.lineJoin = 'round';
  sh(g, 1.2, 0.35, 0.6, 0.45); trackPath(g, T, 0); strokeC(g, '#c9a06a', 4.4); nosh(g);
  trackPath(g, T, 0); strokeC(g, '#e2bd88', 3.9);
  trackPath(g, T, 0); strokeC(g, '#e9c899', 2.4);
  for (const o of [-1.05, 1.05]) { trackPath(g, T, o); strokeC(g, '#8f673c', 0.62); trackPath(g, T, o + (o > 0 ? 0.42 : -0.42)); strokeC(g, 'rgba(255,240,215,.55)', 0.18); }
  // Maserung
  const rr2 = mulberry32(T.N * 7 + 3);
  g.strokeStyle = 'rgba(150,100,50,.18)'; g.lineWidth = 0.1;
  for (let i = 0; i < T.N; i += 2) { const s0 = i, len = 3 + rr2() * 9, off = (rr2() < 0.5 ? -1 : 1) * (1.5 + rr2() * 0.5); g.beginPath(); for (let k = 0; k < len; k++) { const j = (s0 + k) % T.N, a = T.A[j]; const x = T.X[j] - Math.sin(a) * off, y = T.Y[j] + Math.cos(a) * off; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  // Stoßstellen der Holzschienen mit Verbinder
  let s = 0; const pieces = [17, 20, 20, 14];
  while (s < T.L - 8) {
    const j = Math.round(s / T.step) % T.N, a = T.A[j], nx = -Math.sin(a), ny = Math.cos(a), x = T.X[j], y = T.Y[j];
    g.beginPath(); g.moveTo(x - nx * 2.2, y - ny * 2.2); g.lineTo(x + nx * 2.2, y + ny * 2.2); strokeC(g, '#9b7244', 0.22);
    const tx = Math.cos(a), ty = Math.sin(a);
    circ(g, x + tx * 0.75, y + ty * 0.75, 0.55); strokeC(g, 'rgba(120,80,40,.5)', 0.12);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + tx * 0.3, y + ty * 0.3); strokeC(g, 'rgba(120,80,40,.5)', 0.4);
    s += pieces[Math.floor(rr2() * pieces.length)] + (Math.abs(T.K[j]) > 0.02 ? -2 : 0);
  }
}
function drawCable(g, c) {
  g.beginPath(); g.moveTo(c[0][0], c[0][1]); g.bezierCurveTo(c[1][0], c[1][1], c[2][0], c[2][1], c[3][0], c[3][1]);
  sh(g, 0.6, 0.2, 0.4, 0.4); strokeC(g, '#16161a', 0.8); nosh(g); strokeC(g, 'rgba(255,255,255,.12)', 0.2);
}

function drawObj(g, o) {
  g.save(); g.translate(o.x, o.y);
  switch (o.k) {
    case 'raclette': {
      g.rotate(o.rot);
      sh(g, 3, 0.8, 1.6, 0.4);
      for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * TAU); rr(g, 19.5, -2.1, 3.8, 4.2, 0.9); fillC(g, '#1d1d20'); g.restore(); }
      circ(g, 0, 0, 21.2); fillC(g, '#b9bcc2'); nosh(g);
      circ(g, 0, 0, 21.2); strokeC(g, '#d9dce1', 0.5);
      sh(g, 2.4, 0.4, 1.2, 0.45); circ(g, 0, 0, 19); fillC(g, '#2a2a2e'); nosh(g);
      const gr = g.createRadialGradient(-6, -6, 2, 0, 0, 19); gr.addColorStop(0, '#47474d'); gr.addColorStop(1, '#232327');
      circ(g, 0, 0, 18.4); fillC(g, gr);
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.5; g.lineCap = 'round';
      for (let i = 0; i < 26; i++) { g.save(); g.rotate(i / 26 * TAU); g.beginPath(); g.moveTo(5.6, 0); for (let r = 5.6; r < 17.4; r += 0.6) g.lineTo(r, Math.sin(r * 0.55) * 1.1); g.stroke(); g.restore(); }
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 0.25;
      for (let i = 0; i < 26; i++) { g.save(); g.rotate(i / 26 * TAU + 0.03); g.beginPath(); g.moveTo(5.6, 0.3); for (let r = 5.6; r < 17.4; r += 0.6) g.lineTo(r, Math.sin(r * 0.55) * 1.1 + 0.3); g.stroke(); g.restore(); }
      circ(g, 0, 0, 5); fillC(g, '#2f2f34'); strokeC(g, 'rgba(0,0,0,.4)', 0.3);
      g.lineCap = 'butt'; break;
    }
    case 'castle': {
      g.rotate(o.rot);
      sh(g, 3, 0.8, 1.6, 0.35); rr(g, -17, -17, 34, 34, 3); fillC(g, '#e9cf9e'); nosh(g);
      rr(g, -17, -17, 34, 34, 3); strokeC(g, '#c9a66b', 0.5);
      const cols = ['#e63946', '#2d6cdf', '#f4a300', '#2f9e5b', '#9b5de5'];
      for (const [x, y, w, h, c] of [[-16, -16, 9, 9, 0], [7, -16, 9, 9, 1], [-16, 7, 9, 9, 2], [7, 7, 9, 9, 3], [-7, -16, 14, 5, 4], [-7, 11, 14, 5, 0], [-16, -7, 5, 14, 1], [11, -7, 5, 14, 2]]) {
        sh(g, 1, 0.3, 0.5, 0.3); rr(g, x, y, w, h, 0.8); fillC(g, cols[c]); nosh(g); rr(g, x + 0.8, y + 0.8, w - 1.6, h * 0.35, 0.5); fillC(g, 'rgba(255,255,255,.22)');
      }
      for (const [x, y, c] of [[-11.5, -11.5, 3], [11.5, -11.5, 0], [-11.5, 11.5, 4], [11.5, 11.5, 2]]) { sh(g, 1.4, 0.4, 0.7, 0.35); circ(g, x, y, 3.6); fillC(g, cols[c]); nosh(g); g.beginPath(); g.moveTo(x - 3.6, y); g.lineTo(x, y - 3.6); g.lineTo(x + 3.6, y); g.lineTo(x, y + 3.6); g.closePath(); fillC(g, 'rgba(0,0,0,.15)'); }
      sh(g, 2, 0.5, 1, 0.35); circ(g, 0, 0, 6.5); fillC(g, '#f4a300'); nosh(g);
      for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 6.5, i / 8 * TAU, (i + 1) / 8 * TAU); g.closePath(); fillC(g, i % 2 ? '#e63946' : '#ffd166'); }
      circ(g, 0, 0, 1.2); fillC(g, '#fff');
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -9); strokeC(g, '#6b4a2b', 0.5);
      g.beginPath(); g.moveTo(0, -9); g.lineTo(4, -7.8); g.lineTo(0, -6.6); fillC(g, '#e63946'); break;
    }
    case 'napkin':
      g.rotate(o.rot); sh(g, 0.8, 0.2, 0.3, 0.2); rr(g, -6, -15, 22, 30, 1.2); fillC(g, o.c); nosh(g);
      rr(g, -6, -15, 22, 30, 1.2); fillC(g, 'rgba(255,255,255,.18)');
      g.beginPath(); g.moveTo(5, -15); g.lineTo(5, 15); strokeC(g, 'rgba(0,0,0,.12)', 0.3); break;
    case 'plate': {
      sh(g, 2.2, 0.5, 1.1, 0.35); circ(g, 0, 0, 11); fillC(g, '#ece6d8'); nosh(g);
      const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 11); gr.addColorStop(0, '#f8f4ea'); gr.addColorStop(1, '#ddd5c4');
      circ(g, 0, 0, 10.6); fillC(g, gr); circ(g, 0, 0, 7.4); strokeC(g, 'rgba(160,145,120,.35)', 0.3);
      circ(g, 0, 0, 7.2); fillC(g, '#f3eee3');
      for (const it of o.items) { if (it.liq) { circ(g, it.x, it.y, it.r); fillC(g, it.liq); circ(g, it.x - it.r * 0.3, it.y - it.r * 0.3, it.r * 0.3); fillC(g, 'rgba(255,255,255,.3)'); } else drawItem(g, it.t, it.x, it.y, it.rot, it.sd); }
      break;
    }
    case 'pan':
      g.rotate(o.rot);
      sh(g, 0.8, 0.2, 0.4, 0.25); rr(g, -8, -6, 12, 12, 0.6); fillC(g, '#b8895a'); nosh(g);
      rr(g, -8, -6, 12, 12, 0.6); fillC(g, 'rgba(255,255,255,.08)');
      sh(g, 1.3, 0.3, 0.6, 0.4);
      g.beginPath(); g.moveTo(-7, -4.6); g.lineTo(-7, 4.6); g.lineTo(1.5, 3.2); g.lineTo(2.8, 0); g.lineTo(1.5, -3.2); g.closePath(); fillC(g, '#232326'); nosh(g);
      g.beginPath(); g.moveTo(-6.2, -3.8); g.lineTo(-6.2, 3.8); g.lineTo(1, 2.6); g.lineTo(2, 0); g.lineTo(1, -2.6); g.closePath(); fillC(g, '#34343a');
      rr(g, 2.4, -0.9, 6.5, 1.8, 0.8); fillC(g, '#18181b');
      g.save(); g.rotate(0.25); sh(g, 0.6, 0.2, 0.3, 0.3); rr(g, -5, -1.0, 6, 2.2, 0.8); fillC(g, '#d9b07c'); rr(g, 0.6, -0.45, 6.4, 0.9, 0.45); fillC(g, '#cfa36e'); nosh(g); g.restore(); break;
    case 'glass': {
      sh(g, 1, 0.3, 0.6, 0.18); circ(g, 0, 0, 4.2); fillC(g, 'rgba(225,238,245,.55)'); nosh(g);
      g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.lineTo(Math.cos(a) * 4.2, Math.sin(a) * 4.2); } g.closePath(); strokeC(g, 'rgba(255,255,255,.95)', 0.35);
      circ(g, 0, 0, 3.1); fillC(g, 'rgba(190,215,230,.45)'); circ(g, 0, 0, 3.1); strokeC(g, 'rgba(255,255,255,.6)', 0.2);
      g.beginPath(); g.arc(0, 0, 3.6, -2.6, -1.4); strokeC(g, 'rgba(255,255,255,.95)', 0.5); break;
    }
    case 'carafe':
      sh(g, 1.4, 0.4, 0.7, 0.2); circ(g, 0, 0, 5.8); fillC(g, 'rgba(215,232,242,.6)'); nosh(g);
      circ(g, 0, 0, 5.8); strokeC(g, 'rgba(255,255,255,.95)', 0.4); circ(g, 0, 0, 2.2); fillC(g, 'rgba(160,195,215,.6)'); strokeC(g, '#fff', 0.3);
      g.beginPath(); g.arc(0, 0, 4.6, -2.6, -1.3); strokeC(g, '#fff', 0.6); break;
    case 'mill':
      g.rotate(o.rot);
      for (const [x, c, d] of [[-1.6, '#f4f2ee', '#9a9a9a'], [1.6, '#2c2c30', '#d0d0d0']]) {
        sh(g, 0.9, 0.3, 0.5, 0.35); circ(g, x, 0, 1.45); fillC(g, c); nosh(g); circ(g, x, 0, 1.45); strokeC(g, 'rgba(0,0,0,.2)', 0.12);
        g.fillStyle = d; for (const [a, b] of [[0, 0], [-0.45, -0.3], [0.45, -0.3], [0, 0.5]]) { circ(g, x + a, b, 0.14); g.fill(); }
      }
      break;
    case 'board': {
      g.rotate(o.rot); sh(g, 1.4, 0.4, 0.8, 0.35); rr(g, -8.5, -5.2, 17, 10.4, 1.2); fillC(g, '#c9955a'); nosh(g);
      rr(g, -8.5, -5.2, 17, 10.4, 1.2); strokeC(g, '#a8763f', 0.3);
      g.strokeStyle = 'rgba(120,70,30,.18)'; g.lineWidth = 0.15; for (let i = -4; i <= 4; i += 1.3) { g.beginPath(); g.moveTo(-8, i); g.bezierCurveTo(-3, i + 0.5, 3, i - 0.5, 8, i); g.stroke(); }
      for (const f of o.fill) drawItem(g, 'kaese', f.x * 0.9, f.y, Math.PI / 2 + f.r, f.sd, 1.2); break;
    }
    case 'cbowl': {
      sh(g, 1.6, 0.4, 0.9, 0.35); circ(g, 0, 0, o.r); fillC(g, o.col); nosh(g);
      circ(g, 0, 0, o.r); strokeC(g, 'rgba(0,0,0,.12)', 0.25);
      const gr = g.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, o.r - 0.8); gr.addColorStop(0, 'rgba(255,255,255,.0)'); gr.addColorStop(1, 'rgba(0,0,0,.18)');
      circ(g, 0, 0, o.r - 0.8); fillC(g, gr);
      for (const f of o.fill) drawItem(g, o.ing, f.x, f.y, f.r, f.sd);
      g.beginPath(); g.arc(0, 0, o.r - 0.4, -2.5, -1.2); strokeC(g, 'rgba(255,255,255,.8)', 0.35); break;
    }
    case 'pot': {
      const lc = ING[o.ing].liquid;
      sh(g, 1.6, 0.4, 0.9, 0.35); circ(g, 0, 0, o.r); fillC(g, '#f4f1ea'); nosh(g);
      circ(g, 0, 0, o.r - 1); fillC(g, lc); circ(g, -1.5, -1.5, 1.6); fillC(g, 'rgba(255,255,255,.25)');
      g.save(); g.rotate(o.rot); circ(g, 1.2, 0.8, 2); fillC(g, '#cfd3da'); rr(g, 2.5, 0.2, 8, 1.2, 0.6); sh(g, 0.6, 0.2, 0.3, 0.3); fillC(g, '#cfd3da'); nosh(g); g.restore();
      circ(g, 0, 0, o.r); strokeC(g, 'rgba(0,0,0,.1)', 0.25); break;
    }
    case 'cup':
      sh(g, 1, 0.3, 0.5, 0.3); circ(g, 0, 0, 3.5); fillC(g, o.c); nosh(g); circ(g, 0, 0, 2.7); fillC(g, '#fff'); circ(g, 0, 0, 2.3); fillC(g, '#ffe9a8');
      rr(g, 3, -0.8, 2, 1.6, 0.7); fillC(g, o.c); break;
    case 'ball':
      sh(g, 1.4, 0.4, 0.8, 0.35); circ(g, 0, 0, 4.4); fillC(g, '#fff'); nosh(g); g.rotate(o.rot);
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 4.4, i * TAU / 3, i * TAU / 3 + TAU / 6); g.closePath(); fillC(g, ['#e63946', '#2d6cdf', '#f4a300'][i]); }
      circ(g, -1.4, -1.4, 1.2); fillC(g, 'rgba(255,255,255,.45)'); break;
    case 'top':
      sh(g, 1.2, 0.4, 0.8, 0.35); circ(g, 0, 0, 4.5); fillC(g, '#9b5de5'); nosh(g);
      circ(g, 0, 0, 3.3); fillC(g, '#f4a300'); circ(g, 0, 0, 2.1); fillC(g, '#2f9e5b'); circ(g, 0, 0, 0.9); fillC(g, '#6b4a2b'); break;
    case 'car':
      g.rotate(o.rot); sh(g, 1, 0.3, 0.6, 0.35);
      for (const [x, y] of [[-3, -2.6], [3, -2.6], [-3, 2.6], [3, 2.6]]) { rr(g, x - 1.1, y - 0.6, 2.2, 1.2, 0.4); fillC(g, '#222'); }
      rr(g, -5, -2.4, 10, 4.8, 1.6); fillC(g, o.c); nosh(g); rr(g, -1.8, -1.8, 4, 3.6, 0.8); fillC(g, 'rgba(200,230,255,.8)'); rr(g, -1.3, -1.4, 3, 2.8, 0.6); fillC(g, o.c); break;
    case 'blocks': {
      g.rotate(o.rot);
      for (const [x, y, c, s] of [[-3.5, -2.5, '#e63946', 0], [1, -3, '#2d6cdf', 1], [-1, 2, '#f4a300', 0], [3.4, 2.4, '#2f9e5b', 2]]) {
        sh(g, 0.9, 0.3, 0.5, 0.35);
        if (s === 1) { circ(g, x, y, 2); fillC(g, c); } else if (s === 2) { g.beginPath(); g.moveTo(x - 2.2, y + 1.8); g.lineTo(x + 2.2, y + 1.8); g.lineTo(x, y - 2); g.closePath(); fillC(g, c); } else { rr(g, x - 2, y - 2, 4, 4, 0.4); fillC(g, c); }
        nosh(g);
      }
      break;
    }
    case 'rings':
      sh(g, 1, 0.3, 0.6, 0.35); circ(g, 0, 0, 4.9); fillC(g, '#e63946'); nosh(g);
      circ(g, 0, 0, 3.9); fillC(g, '#f4a300'); circ(g, 0, 0, 2.9); fillC(g, '#2f9e5b'); circ(g, 0, 0, 1.9); fillC(g, '#2d6cdf'); circ(g, 0, 0, 0.9); fillC(g, '#d9b07c'); break;
    case 'duckling': case 'ente': {
      const s = o.k === 'ente' ? 1.9 : 1; g.rotate(o.rot); g.scale(s, s);
      sh(g, 1 / s, 0.3, 0.5, 0.35); ell(g, 0, 0.6, 2.4, 3); fillC(g, '#f9d423'); nosh(g);
      circ(g, 0, -2, 1.7); fillC(g, '#fbe04a'); g.beginPath(); g.moveTo(-0.7, -3.4); g.lineTo(0, -4.8); g.lineTo(0.7, -3.4); g.closePath(); fillC(g, '#f77f00');
      circ(g, -0.8, -2.4, 0.3); fillC(g, '#222'); circ(g, 0.8, -2.4, 0.3); fillC(g, '#222');
      ell(g, -1.7, 1, 0.8, 1.6, 0.3); fillC(g, '#efc21c'); ell(g, 1.7, 1, 0.8, 1.6, -0.3); fillC(g, '#efc21c'); break;
    }
    case 'teddy':
      g.rotate(o.rot); sh(g, 1.4, 0.4, 0.8, 0.35);
      ell(g, 0, 2.4, 4.4, 4.6); fillC(g, '#a8703f'); nosh(g);
      for (const [x, y] of [[-4.2, 1.2], [4.2, 1.2], [-2.6, 6.3], [2.6, 6.3]]) { circ(g, x, y, 1.6); fillC(g, '#9a6536'); }
      ell(g, 0, 2.8, 2.6, 2.8); fillC(g, '#d9a66f');
      circ(g, -2.8, -4.8, 1.5); fillC(g, '#9a6536'); circ(g, 2.8, -4.8, 1.5); fillC(g, '#9a6536');
      circ(g, 0, -2.8, 3.4); fillC(g, '#b07a45'); ell(g, 0, -1.7, 1.5, 1.1); fillC(g, '#e2b98a'); circ(g, 0, -2.1, 0.5); fillC(g, '#2a1a10');
      circ(g, -1.2, -3.6, 0.38); fillC(g, '#1a1a1a'); circ(g, 1.2, -3.6, 0.38); fillC(g, '#1a1a1a');
      g.beginPath(); g.moveTo(-1.4, 0.2); g.quadraticCurveTo(0, 1.3, 1.4, 0.2); strokeC(g, '#d62839', 0.8); break;
    case 'hase':
      g.rotate(o.rot); sh(g, 1.4, 0.4, 0.8, 0.35);
      ell(g, 0, 2.4, 4, 4.4); fillC(g, '#f6f1ec'); nosh(g); ell(g, 0, 2.8, 2.2, 2.6); fillC(g, '#fde3ec');
      ell(g, -1.4, -7.2, 1.1, 3.4, -0.15); fillC(g, '#f6f1ec'); ell(g, 1.4, -7.2, 1.1, 3.4, 0.15); fillC(g, '#f6f1ec');
      ell(g, -1.4, -7.1, 0.5, 2.5, -0.15); fillC(g, '#f6b7cc'); ell(g, 1.4, -7.1, 0.5, 2.5, 0.15); fillC(g, '#f6b7cc');
      circ(g, 0, -2.6, 3.1); fillC(g, '#fbf7f3'); circ(g, -1.1, -3.3, 0.36); fillC(g, '#222'); circ(g, 1.1, -3.3, 0.36); fillC(g, '#222'); circ(g, 0, -2, 0.45); fillC(g, '#f28aa8'); break;
    case 'dino':
      g.rotate(o.rot); sh(g, 1.4, 0.4, 0.8, 0.35);
      ell(g, 0, 2, 3.8, 5); fillC(g, '#5cb85c'); nosh(g);
      g.beginPath(); g.moveTo(-1.5, 6); g.quadraticCurveTo(0, 11, 2.5, 10.5); g.quadraticCurveTo(1, 8, 1.5, 6); fillC(g, '#4aa64a');
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-0.8, -1 + i * 1.8); g.lineTo(0, -1.8 + i * 1.8); g.lineTo(0.8, -1 + i * 1.8); fillC(g, '#f4a300'); }
      ell(g, 0, -4, 2.6, 3); fillC(g, '#6cc86c'); circ(g, -1.1, -5, 0.4); fillC(g, '#222'); circ(g, 1.1, -5, 0.4); fillC(g, '#222');
      for (const [x, y] of [[-3.6, 0], [3.6, 0], [-3, 5], [3, 5]]) { circ(g, x, y, 1.2); fillC(g, '#4aa64a'); } break;
  }
  g.restore();
}

// ---------------------------------------------------------------- Zug zeichnen
function cabShape(g) { // Länge 11, Breite 4.6, Nase bei +x
  g.beginPath(); g.moveTo(-5.5, -2.3); g.lineTo(1.2, -2.3); g.bezierCurveTo(3.8, -2.3, 5.5, -1.2, 5.6, 0); g.bezierCurveTo(5.5, 1.2, 3.8, 2.3, 1.2, 2.3); g.lineTo(-5.5, 2.3); g.closePath();
}
function drawCab(g, lit) {
  cabShape(g); fillC(g, '#f5f5f2');
  const gr = g.createLinearGradient(0, -2.3, 0, 2.3); gr.addColorStop(0, 'rgba(255,255,255,.7)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.12)');
  cabShape(g); fillC(g, gr); cabShape(g); strokeC(g, '#c9c9c4', 0.15);
  g.fillStyle = '#d62839'; g.fillRect(-5.5, -2.35, 6.8, 0.42); g.fillRect(-5.5, 1.93, 6.8, 0.42);
  g.beginPath(); g.moveTo(2.2, -1.9); g.bezierCurveTo(3.6, -1.7, 4.4, -1.0, 4.5, 0); g.bezierCurveTo(4.4, 1.0, 3.6, 1.7, 2.2, 1.9); g.quadraticCurveTo(2.9, 0, 2.2, -1.9); fillC(g, '#23272f');
  g.beginPath(); g.moveTo(2.6, -1.4); g.quadraticCurveTo(3.4, -1.1, 3.7, -0.5); strokeC(g, 'rgba(255,255,255,.35)', 0.18);
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(-4.5, -0.6, 4.6, 1.2);
  for (const y of [-1.25, 1.25]) { circ(g, 5.15, y * 0.55, 0.28); fillC(g, lit > 0.05 ? `rgba(255,236,170,${0.5 + lit * 0.5})` : '#d8d8d2'); }
  for (const x of [-4, -1]) { g.fillStyle = '#1c1c1c'; g.fillRect(x, -2.6, 1.6, 0.3); g.fillRect(x, 2.3, 1.6, 0.3); }
}
function drawMid(g) {
  rr(g, -4.5, -2.4, 9, 4.8, 0.8); fillC(g, '#f2f2ee');
  const gr = g.createLinearGradient(0, -2.4, 0, 2.4); gr.addColorStop(0, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(0,0,0,.12)');
  rr(g, -4.5, -2.4, 9, 4.8, 0.8); fillC(g, gr); rr(g, -4.5, -2.4, 9, 4.8, 0.8); strokeC(g, '#c9c9c4', 0.15);
  rr(g, -3.4, -1.4, 6.8, 2.8, 0.5); strokeC(g, 'rgba(0,0,0,.08)', 0.15);
  g.beginPath(); g.moveTo(0.6, -0.5); g.quadraticCurveTo(1.4, 0, 0.9, 0.6); strokeC(g, '#555', 0.25);
}
function drawGlow(g, x, y, a, k) {
  if (k < 0.03) return;
  const gx = x + Math.cos(a) * 6, gy = y + Math.sin(a) * 6, gr = g.createRadialGradient(gx, gy, 0, gx, gy, 9);
  gr.addColorStop(0, `rgba(255,226,140,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,226,140,0)');
  g.fillStyle = gr; circ(g, gx, gy, 9); g.fill();
}
function bowlPose(T, s) { const p = T.pos(s), a = T.pos(s + 4), b = T.pos(s - 4); return { x: p.x, y: p.y, a: Math.atan2(a.y - b.y, a.x - b.x) }; }
function segPose(T, s1, s2) { const a = T.pos(s1), b = T.pos(s2); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(a.y - b.y, a.x - b.x) }; }

function drawTrain(g, T, st, t) {
  const s = st.s, poses = BOWLS.map(o => bowlPose(T, s - o)), loco = LOCO.map(([a, b]) => segPose(T, s - a, s - b));
  // Schatten
  g.fillStyle = 'rgba(15,15,30,.25)';
  for (const p of poses) { circ(g, p.x + 0.6, p.y + 0.9, 7.4); g.fill(); }
  for (const p of loco) { g.save(); g.translate(p.x + 0.5, p.y + 0.8); g.rotate(p.a); rr(g, -5.6, -2.6, 11.2, 5.2, 1.6); g.fill(); g.restore(); }
  // Verbindungslaschen
  const link = (a, b, grey) => {
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
    g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(dy, dx));
    if (grey) { rr(g, 0, -0.5, l, 1, 0.5); fillC(g, '#9aa0a8'); rr(g, l - 2.2, -1.3, 2.4, 2.6, 0.6); fillC(g, '#f3f3f0'); strokeC(g, '#c8c8c2', 0.12); }
    else { rr(g, -0.8, -1.45, l + 1.6, 2.9, 1.2); fillC(g, '#f6f6f3'); strokeC(g, '#cfcfca', 0.14); }
    g.restore();
  };
  const lug = (p, d) => ({ x: p.x + Math.cos(p.a) * d, y: p.y + Math.sin(p.a) * d });
  for (let i = 0; i < poses.length - 1; i++) link(lug(poses[i], -8.6), lug(poses[i + 1], 8.6));
  link(T.pos(s - 32.6), lug(poses[0], 8.6), true);
  // Schalen-Anhänger
  for (let i = 0; i < poses.length; i++) {
    const p = poses[i], b = st.bowls[i];
    const wob = b.wob || 0, jx = wob ? Math.sin(t * 38 + i) * 0.25 * wob : 0;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    rr(g, -9.6, -1.6, 19.2, 3.2, 1.5); fillC(g, '#f6f6f3'); strokeC(g, '#cfcfca', 0.14);
    circ(g, 0, 0, 7.3); fillC(g, '#f7f7f4'); circ(g, 0, 0, 7.3); strokeC(g, '#d0d0ca', 0.16);
    for (const d of [-8.6, 8.6]) { circ(g, d, 0, 1.05); fillC(g, '#c9ccd1'); circ(g, d, 0, 0.75); fillC(g, '#eef0f3'); circ(g, d - 0.25, -0.25, 0.25); fillC(g, '#fff'); }
    g.translate(jx, 0);
    const og = g.createRadialGradient(-2, -2.5, 0.5, 0, 0, 6.4); og.addColorStop(0, '#f4f6f8'); og.addColorStop(0.6, '#b9bec5'); og.addColorStop(1, '#8c929a');
    circ(g, 0, 0, 6.4); fillC(g, og);
    const ig = g.createRadialGradient(1.5, 1.5, 0.3, 0, 0, 5.6); ig.addColorStop(0, '#dfe3e7'); ig.addColorStop(0.55, '#9aa1a9'); ig.addColorStop(0.85, '#d5d9de'); ig.addColorStop(1, '#7d838b');
    circ(g, 0, 0, 5.7); fillC(g, ig);
    g.beginPath(); g.arc(0, 0, 4.6, 2.2, 3.4); strokeC(g, 'rgba(255,255,255,.7)', 0.6);
    if (b.liquid > 0.01) {
      const lc = b.liqColor; circ(g, 0, 0, 2.4 + 3.1 * Math.min(1, b.liquid)); fillC(g, lc);
      circ(g, -1.2 + jx, -1.2, 1.2 * Math.min(1, b.liquid)); fillC(g, 'rgba(255,255,255,.28)');
    }
    g.rotate(-p.a);
    for (const it of b.items) drawItem(g, it.t, it.x, it.y, it.rot, it.sd);
    g.rotate(p.a);
    if (b.warn > 0.01) { circ(g, 0, 0, 6.6); strokeC(g, `rgba(255,120,40,${0.8 * b.warn})`, 0.7); }
    g.restore();
  }
  // Lok
  const fwd = st.v > 0.3, rev = st.v < -0.3, breath = 0.5 - 0.5 * Math.cos(t * TAU / 3.2), br = Math.max(0, (breath - 0.35) / 0.65);
  const litF = fwd ? 1 : rev ? br : br, litR = rev ? 1 : fwd ? br : br;
  for (let i = 0; i < 3; i++) {
    const p = loco[i]; g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    if (i === 0) drawCab(g, litF); else if (i === 1) drawMid(g); else { g.rotate(Math.PI); drawCab(g, litR); }
    g.restore();
  }
  drawGlow(g, loco[0].x, loco[0].y, loco[0].a, litF);
  drawGlow(g, loco[2].x, loco[2].y, loco[2].a + Math.PI, litR);
}

// ---------------------------------------------------------------- Layout & Ansicht
const view = { sc: 4, ox: 0, oy: 0, rot: 0, dpr: 1, W: 0, H: 0 };
let staticCv = document.createElement('canvas'), staticDirty = true;
function w2s(x, y) { return view.rot ? { x: view.ox - view.sc * y, y: view.oy + view.sc * x } : { x: view.ox + view.sc * x, y: view.oy + view.sc * y }; }
function setWorld(g) { const s = view.sc * view.dpr, ox = view.ox * view.dpr, oy = view.oy * view.dpr; if (view.rot) g.setTransform(0, s, -s, 0, ox, oy); else g.setTransform(s, 0, 0, s, ox, oy); }

const card = $('card'), lever = $('lever'), nav = document.querySelector('.topnav'), toastEl = $('toast');
function layout() {
  const W = innerWidth, H = innerHeight, opts = [];
  // Flache Querformat-Bildschirme: Navigation schrumpft und wandert über den Hebel-Bereich
  const mini = H < 520 && W > H;
  nav.classList.toggle('mini', mini);
  const top = mini ? 8 : 56;
  for (const rot of [0, 1]) {
    const vw = rot ? VH : VW, vh = rot ? VW : VH;
    for (const dmin of [104, 318]) { const sc = Math.min((W - dmin) / vw, (H - top - 8) / vh), dock = clamp(W - vw * sc - 12, 96, 420); opts.push({ rot, d: 'r', sc, fits: dock - 96 >= 190 }); }
    { const sc = Math.min((W - 8) / vw, (H - top - 156) / vh); opts.push({ rot, d: 'b', sc, fits: W - 100 >= 190 }); }
  }
  opts.forEach(o => o.score = o.sc * (o.fits ? 1 : 0.88));
  opts.sort((a, b) => b.score - a.score);
  const o = opts[0], vw = o.rot ? VH : VW, vh = o.rot ? VW : VH, tw = vw * o.sc, th = vh * o.sc;
  view.sc = o.sc; view.rot = o.rot; view.W = W; view.H = H;
  let cardBox, levBox;
  if (o.d === 'r') {
    const dock = clamp(W - tw - 12, 96, 420), gx = (W - tw - dock - 4) / 2;
    view.ox = gx + tw / 2; view.oy = top + (H - top) / 2 - 2;
    const dx = gx + tw + 4, dh = Math.min(H - top - 16, 460), lw = Math.min(100, dock - 4);
    levBox = { x: dx + dock - lw - 4, y: top + (H - top - dh) / 2, w: lw, h: dh };
    if (dock - lw - 14 >= 176) cardBox = { x: dx + 4, y: top + 4, w: Math.min(330, dock - lw - 18), h: null, compact: false };
    else cardBox = { x: 8, y: top + 2, w: Math.min(250, W * 0.42), compact: true };
  } else {
    const dockH = clamp(H - top - th - 8, 150, 330);
    const gy = top + (H - top - th - dockH) / 2;
    view.ox = W / 2; view.oy = gy + th / 2;
    const dy = gy + th + 2, lw = Math.min(96, dockH * 0.42);
    levBox = { x: W - lw - 8, y: dy, w: lw, h: dockH - 8 };
    cardBox = { x: 8, y: dy, w: Math.min(W - lw - 26, 420), hMax: dockH - 8, compact: dockH < 200 };
  }
  if (mini) {
    const dx = o.d === 'r' ? cardBox.x : 8, dw = o.d === 'r' ? W - cardBox.x - 8 : W - 16;
    nav.style.left = (dx + dw / 2) + 'px'; nav.style.top = '6px';
    const shift = 50; levBox.y += shift; levBox.h -= shift; if (!cardBox.compact) cardBox.y += shift;
    if (o.d === 'r' && !cardBox.compact) cardBox.hMax = H - cardBox.y - 8;
  } else { nav.style.left = ''; nav.style.top = ''; }
  toastEl.style.left = view.ox + 'px';
  toastEl.style.top = (view.oy - (view.rot ? VW : VH) * view.sc / 2 + 10) + 'px';
  Object.assign(lever.style, { left: levBox.x + 'px', top: levBox.y + 'px', width: levBox.w + 'px', height: levBox.h + 'px' });
  Object.assign(card.style, { left: cardBox.x + 'px', top: cardBox.y + 'px', width: cardBox.w + 'px', maxHeight: cardBox.hMax ? cardBox.hMax + 'px' : '' });
  card.classList.toggle('compact', !!cardBox.compact); card.classList.toggle('narrow', cardBox.w < 250);
  view.dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cv.width = Math.round(W * view.dpr); cv.height = Math.round(H * view.dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  staticCv.width = cv.width; staticCv.height = cv.height;
  staticDirty = true;
}

function tag(g, x, y, text, col) {
  g.font = `700 ${11 * view.dpr}px Nunito, system-ui, sans-serif`;
  const w = g.measureText(text).width + 12 * view.dpr, h = 17 * view.dpr;
  g.fillStyle = 'rgba(255,253,247,.92)'; rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fill();
  g.strokeStyle = col || 'rgba(0,0,0,.15)'; g.lineWidth = 1.5 * view.dpr; g.stroke();
  g.fillStyle = '#1d2433'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5 * view.dpr);
}

function renderStatic() {
  const g = staticCv.getContext('2d'), W = world;
  SPX = view.sc * view.dpr;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, staticCv.width, staticCv.height);
  setWorld(g);
  drawFloor(g, W); drawTable(g, W);
  for (const o of W.objs) if (o.k === 'napkin') drawObj(g, o);
  if (W.cable) drawCable(g, W.cable);
  drawTrack(g, W.T);
  for (const o of W.objs) if (o.k !== 'napkin') drawObj(g, o);
  // Namensschilder (immer aufrecht)
  g.setTransform(1, 0, 0, 1, 0, 0);
  const small = view.sc < 2.6;
  for (const st of W.stations) {
    const o = st.obj, p = w2s(o.x, o.y), off = (o.r + 2.5) * view.sc + 8;
    let ty = p.y + off; if (ty > view.oy + (view.rot ? VW : VH) * view.sc / 2 - 6) ty = p.y - off;
    if (!small) tag(g, p.x * view.dpr, ty * view.dpr, st.name, st.type === 'seat' ? st.def.c : null);
  }
  staticDirty = false;
}

// ---------------------------------------------------------------- Spielzustand
const train = { s: 0, v: 0, bowls: [] };
let mode = 'menu', leverVal = 0, leverLock = false, spring = localStorage.getItem('st_spring') === '1';
let particles = [], crumbs = [], hold = null, task = null, taskIdx = 0, lic = null, deliveries = 0, now = 0;
function resetBowls() { train.bowls = BOWLS.map(() => ({ items: [], liquid: 0, liqTarget: 0, liqColor: '', ing: null, slosh: 0, wob: 0, warn: 0, pending: 0 })); }

function newWorld() {
  theme = themeChoice === 'random' ? (Math.random() < 0.5 ? 'raclette' : 'suess') : themeChoice;
  R = mulberry32((Math.random() * 2 ** 31) | 0);
  world = genWorld(theme);
  R = Math.random;
  resetBowls(); particles = []; crumbs = []; hold = null;
  train.s = world.T.L * 0.3; train.v = 0;
  staticDirty = true;
}

// ---------------------------------------------------------------- Hebel (wie in der App)
const LZ = 172, LR = 112;
lever.innerHTML = `<svg viewBox="0 0 100 360" preserveAspectRatio="xMidYMid meet" id="lsvg">
<defs><linearGradient id="lpl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f3750"/><stop offset="1" stop-color="#1a1f30"/></linearGradient>
<linearGradient id="lbr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#e9b949"/><stop offset="1" stop-color="#9a6510"/></linearGradient>
<radialGradient id="lba" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#ff9a9a"/><stop offset=".45" stop-color="#e63946"/><stop offset="1" stop-color="#7f1020"/></radialGradient></defs>
<rect x="3" y="3" width="94" height="354" rx="22" fill="url(#lpl)" fill-opacity=".93" stroke="url(#lbr)" stroke-width="3"/>
<text class="ld" x="50" y="34" text-anchor="middle">▲ VOR</text><text class="ld" x="50" y="324" text-anchor="middle">▼ RÜCK</text>
<g id="ltk" stroke="#6b7493" stroke-width="2" stroke-linecap="round"></g>
<rect x="12" y="${LZ - LR}" width="6" height="${2 * LR}" rx="3" fill="#0b0e18"/>
<rect id="lbf" x="12" y="${LZ}" width="6" height="0" fill="#4ade80"/><rect id="lbv" x="12" y="${LZ}" width="6" height="0" fill="#fb923c"/>
<rect x="44" y="${LZ - LR - 8}" width="12" height="${2 * LR + 16}" rx="6" fill="#0b0e18"/>
<g id="lhd"><rect x="18" y="-11" width="62" height="22" rx="11" fill="url(#lbr)" stroke="#7a5512" stroke-width="2"/>
<rect x="26" y="-2.5" width="44" height="5" rx="2.5" fill="#00000030"/><circle cx="78" cy="0" r="14" fill="url(#lba)" stroke="#7f1020" stroke-width="2"/><circle cx="74" cy="-4" r="4" fill="#fff" opacity=".45"/></g>
<g id="llock" style="display:none"><rect x="8" y="44" width="84" height="${LZ - 50}" rx="10" fill="#0c1022" opacity=".72"/><text x="50" y="${(LZ + 40) / 2}" text-anchor="middle" font-size="22">🔒</text><text class="ls" x="50" y="${(LZ + 40) / 2 + 20}" text-anchor="middle">nur rückwärts</text></g>
<text id="lnum" x="50" y="346" text-anchor="middle">0 %</text>
</svg>`;
{ let t = ''; for (let v = -100; v <= 100; v += 25) { const y = LZ - v * LR / 100, m = v % 50 === 0; t += `<line x1="${m ? 24 : 30}" y1="${y}" x2="40" y2="${y}"/><line x1="60" y1="${y}" x2="${m ? 76 : 70}" y2="${y}"/>`; } $('ltk').innerHTML = t; }
const LS = $('lsvg'), LH = $('lhd'), LBF = $('lbf'), LBV = $('lbv'), LN = $('lnum'), LL = $('llock');
function drawLever() {
  const y = LZ - leverVal * LR / 100;
  LH.setAttribute('transform', `translate(0 ${y.toFixed(1)})`);
  LBF.setAttribute('y', leverVal > 0 ? y : LZ); LBF.setAttribute('height', leverVal > 0 ? LZ - y : 0);
  LBV.setAttribute('height', leverVal < 0 ? y - LZ : 0);
  LN.textContent = Math.abs(Math.round(leverVal)) + ' %';
  LS.setAttribute('class', leverVal > 0 ? 'f' : leverVal < 0 ? 'r' : '');
  LL.style.display = leverLock ? '' : 'none';
}
function setLever(v, snap) {
  v = clamp(v, leverLock ? -100 : -100, leverLock ? 0 : 100);
  if (snap !== false && Math.abs(v) < 5) v = 0;
  if ((v === 0) !== (leverVal === 0) && navigator.vibrate) try { navigator.vibrate(12); } catch (e) { }
  leverVal = v; drawLever();
}
let drag = null, springAnim = false;
function svgY(ev) { const p = LS.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(LS.getScreenCTM().inverse()).y; }
LS.addEventListener('pointerdown', e => {
  e.preventDefault(); springAnim = false;
  const y = svgY(e), hy = LZ - leverVal * LR / 100;
  drag = { id: e.pointerId, o: Math.abs(y - hy) < 26 ? hy - y : 0 };
  try { LS.setPointerCapture(e.pointerId); } catch (er) { }
  if (!drag.o) setLever((LZ - y) * 100 / LR);
});
LS.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) setLever((LZ - (svgY(e) + drag.o)) * 100 / LR); });
const endDrag = e => { if (drag && e.pointerId === drag.id) { drag = null; if (spring) springAnim = true; } };
LS.addEventListener('pointerup', endDrag); LS.addEventListener('pointercancel', endDrag);
lever.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

const keys = {};
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = true;
  else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.dn = true;
  else if (k === ' ' || k === '0') { setLever(0); keys.wait = false; }
  else return;
  e.preventDefault();
});
addEventListener('keyup', e => {
  const k = e.key;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = false; keys.wait = false; }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.dn = false; keys.wait = false; }
  if (spring && !keys.up && !keys.dn) springAnim = true;
});

// ---------------------------------------------------------------- Oberfläche
let toastT = 0;
function toast(html, ms) { toastEl.innerHTML = html; toastEl.classList.add('on'); toastT = now + (ms || 1800) / 1000; }
const fmt = t => { t = Math.max(0, Math.floor(t)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };

function cardHTML() {
  if (mode === 'free') {
    return `<div class="ch"><span class="pill">🚂 Freie Fahrt</span><button class="ib" id="cMenu" title="Menü">☰</button></div>
<p class="ct">Halte eine <b>leere Schale</b> an einer Zutat, um sie zu beladen. Halte dann eine <b>volle Schale</b> an einem Teller, um abzuliefern.</p>
<div class="cs"><span>🍽️ Lieferungen: <b id="cDel">${deliveries}</b></span></div>
<div class="cb"><button class="sb" id="cNew">🎲 Neuer Tisch</button></div><div class="warn" id="cWarn">⚠️ Zu schnell in der Kurve!</div>`;
  }
  if (mode === 'license' && task) {
    const dots = Array.from({ length: TASKS }, (_, i) => `<i class="${i < taskIdx ? 'd' : i === taskIdx ? 'c' : ''}"></i>`).join('');
    const steps = task.steps().map(s => `<li class="${s.done ? 'ok' : ''}">${s.done ? '✅' : '⬜'} ${s.t}</li>`).join('');
    return `<div class="ch"><span class="pill">🎓 Aufgabe ${taskIdx + 1}/${TASKS}</span><span class="dots">${dots}</span><button class="ib" id="cMenu" title="Menü">☰</button></div>
<h3>${task.title}</h3><p class="ct">${task.text}</p><ul class="cl">${steps}</ul>
<div class="cs"><span>${task.limit ? '⏳ Noch' : '⏱️'} <b id="cTime">${fmt(task.limit ? task.limit - (lic.time - task.start) : lic.time)}</b></span><span>💧 Gekleckert: <b id="cSp">${lic.spills}</b></span></div>
<div class="warn" id="cWarn">⚠️ Zu schnell in der Kurve!</div>`;
  }
  return '';
}
function updateCard() {
  card.innerHTML = cardHTML(); card.hidden = !card.innerHTML;
  const m = $('cMenu'); if (m) m.onclick = openMenu;
  const n = $('cNew'); if (n) n.onclick = () => { newWorld(); deliveries = 0; updateCard(); toast('🎲 Neuer Tisch gedeckt!'); };
}

// ---------------------------------------------------------------- Führerschein-Aufgaben
function behind(from, to) { return world.T.wrap(from - to); }     // Strecke rückwärts von from nach to
function ahead(from, to) { return world.T.wrap(to - from); }
function job(cont, seat) { return { cont, seat, ing: cont.ing, state: 'load', bowl: -1 }; }
function jobSteps(j) {
  const I = ING[j.ing];
  return [{ t: `${I.e} <b>${I.n}</b> laden`, done: j.state !== 'load' }, { t: `zu ${j.seat.e} <b>${j.seat.name}</b> bringen`, done: j.state === 'done' }];
}
function buildTask(i) {
  const W = world, used = lic.usedCont, solids = shuffle(W.conts.filter(c => !ING[c.ing].liquid)), sauce = W.conts.find(c => ING[c.ing].liquid);
  const freshSolid = () => { const c = solids.find(x => !used.includes(x)) || solids[0]; used.push(c); return c; };
  const seatsS = shuffle(W.seats);
  if (i === 0) {
    const sig = W.T.wrap(train.s + 70 + Math.random() * 40);
    return { kind: 'signal', title: 'Anfahren & anhalten', text: 'Schieb den Hebel nach oben und halte die Lok genau am <b>grünen Signal</b> an.', sig, done: false,
      steps() { return [{ t: '🚦 Lokspitze am Signal anhalten', done: this.done }]; } };
  }
  if (i === 1) {
    const j = job(freshSolid(), seatsS[0]);
    return { kind: 'jobs', jobs: [j], title: 'Die erste Lieferung', text: `${j.seat.name} hat Hunger! Halte eine leere Schale an der Zutat und bring sie zum Teller.`, steps() { return jobSteps(j); } };
  }
  if (i === 2) {
    const rear = train.s - BOWLS[BOWLS.length - 1];
    const cands = solids.filter(c => !used.includes(c)).concat(solids);
    let best = cands[0], bd = 1e9;
    for (const c of cands) { const d = behind(rear, c.s); if (d > 12 && d < bd) { bd = d; best = c; } }
    used.push(best);
    let seat = seatsS[0], sd = 1e9; for (const s of W.seats) { const d = behind(best.s, s.s); if (d > 15 && d < sd) { sd = d; seat = s; } }
    const j = job(best, seat);
    return { kind: 'jobs', jobs: [j], noForward: true, title: 'Rückwärts rangieren', text: 'Diesmal geht es nur <b>rückwärts</b>. Der Hebel lässt sich nicht nach vorne schieben.', steps() { return jobSteps(j); } };
  }
  if (i === 3) {
    const a = job(freshSolid(), seatsS[0]); let c2 = freshSolid(); if (c2 === a.cont) c2 = solids.find(x => x !== a.cont) || c2;
    const b = job(c2, seatsS[1] || seatsS[0]);
    return { kind: 'jobs', jobs: [a, b], title: 'Doppelt hält besser', text: 'Zwei Bestellungen auf einmal: Belade zwei Schalen und liefere beide aus. Die Reihenfolge ist egal.', steps() { return jobSteps(a).concat(jobSteps(b)); } };
  }
  const j = job(sauce, seatsS[0]);
  return { kind: 'jobs', jobs: [j], sauce: true, limit: 75, start: lic.time, title: 'Randvoll mit Gefühl', text: `Die ${ING[sauce.ing].n} schwappt leicht über: Fahr in den Kurven <b>langsam</b> und liefere sie in 75 Sekunden aus.`,
    steps() { return jobSteps(j); } };
}
function startLicense() {
  mode = 'license'; resetBowls(); particles = []; crumbs = []; hold = null; train.v = 0; setLever(0);
  lic = { time: 0, spills: 0, usedCont: [], late: false };
  taskIdx = 0; task = buildTask(0); leverLock = false; drawLever(); updateCard(); hideMenu();
  toast('🎓 Prüfung startet! Aufgabe 1 von 5');
}
function taskDone() {
  if (navigator.vibrate) try { navigator.vibrate([20, 40, 20]); } catch (e) { }
  taskIdx++;
  if (taskIdx >= TASKS) { finishLicense(); return; }
  toast(`✅ Geschafft! Weiter mit Aufgabe ${taskIdx + 1}`, 2000);
  task = buildTask(taskIdx); leverLock = !!task.noForward; if (leverLock && leverVal > 0) setLever(0); drawLever(); updateCard();
}

// ---------------------------------------------------------------- Beladen / Abliefern
function bowlXY(i) { return world.T.pos(train.s - BOWLS[i]); }
function stationActive(st, bi) {
  const b = train.bowls[bi], empty = !b.ing && !b.pending;
  if (mode === 'free') return st.type === 'cont' ? empty : (!!b.ing && !b.pending);
  if (mode !== 'license' || !task || task.kind !== 'jobs') return false;
  for (const j of task.jobs) {
    if (st.type === 'cont' && j.cont === st && j.state === 'load' && empty) return true;
    if (st.type === 'seat' && j.seat === st && j.state === 'carry' && j.bowl === bi) return true;
  }
  return false;
}
function load(st, bi) {
  const b = train.bowls[bi], I = ING[st.ing], o = st.obj;
  b.ing = st.ing; b.pending = 1;
  if (I.liquid) {
    b.liqColor = I.liquid;
    for (let k = 0; k < 7; k++) particles.push({ t: I.liquid, sd: 0, fx: o.x, fy: o.y, bi, delay: k * 0.07, dur: 0.45, age: 0, h: 5, liq: true, last: k === 6 });
  } else {
    for (let k = 0; k < I.k; k++) particles.push({ t: st.ing, sd: Math.random(), rot: Math.random() * TAU, fx: o.x + (Math.random() - 0.5) * 6, fy: o.y + (Math.random() - 0.5) * 6, bi, delay: k * (0.6 / I.k), dur: 0.5, age: 0, h: 6, last: k === I.k - 1 });
  }
  if (mode === 'license') for (const j of task.jobs) if (j.cont === st && j.state === 'load') { j.state = 'carry'; j.bowl = bi; break; }
  toast(`${I.e} ${I.n} geladen!`, 1200);
  updateCard();
}
function deliver(st, bi) {
  const b = train.bowls[bi], p = bowlXY(bi), o = st.obj, I = ING[b.ing];
  if (b.liquid > 0.01) {
    for (let k = 0; k < 6; k++) particles.push({ t: b.liqColor, sd: 0, fx: p.x, fy: p.y, tx: o.x + (Math.random() - 0.5) * 6, ty: o.y + (Math.random() - 0.5) * 6, delay: k * 0.06, dur: 0.45, age: 0, h: 5, liq: true, plate: o });
  } else {
    b.items.forEach((it, k) => { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 6; particles.push({ t: it.t, sd: it.sd, rot: it.rot, fx: p.x + it.x, fy: p.y + it.y, tx: o.x + Math.cos(a) * d, ty: o.y + Math.sin(a) * d, delay: k * 0.05, dur: 0.5, age: 0, h: 6, plate: o }); });
  }
  b.items = []; b.liquid = 0; b.liqTarget = 0; b.ing = null;
  deliveries++;
  if (mode === 'license') for (const j of task.jobs) if (j.seat === st && j.bowl === bi && j.state === 'carry') { j.state = 'done'; break; }
  toast(`😋 ${I.e} ${I.n} für ${st.e} ${st.name}. Guten Appetit!`, 1500);
  updateCard();
  if (mode === 'license' && task.jobs.every(j => j.state === 'done')) setTimeout(() => { if (mode === 'license') taskDone(); }, 700);
}

function spill(bi, p, kap) {
  const b = train.bowls[bi], T = world.T, a = T.ang(train.s - BOWLS[bi]), sg = kap > 0 ? 1 : -1;
  const nx = Math.sin(a) * sg, ny = -Math.cos(a) * sg; // nach außen
  const d = 8 + Math.random() * 7, tx = p.x + nx * d + Math.cos(a) * (Math.random() * 6 - 3), ty = p.y + ny * d + Math.sin(a) * (Math.random() * 6 - 3);
  if (b.liquid > 0.01) {
    b.liquid = Math.max(0, b.liquid - 0.14); b.liqTarget = b.liquid;
    particles.push({ t: b.liqColor, liq: true, fx: p.x, fy: p.y, tx, ty, delay: 0, dur: 0.4, age: 0, h: 3, crumb: true });
    if (b.liquid < 0.2) lostAll(bi);
  } else if (b.items.length) {
    const it = b.items.splice(Math.floor(Math.random() * b.items.length), 1)[0];
    particles.push({ t: it.t, sd: it.sd, rot: it.rot, fx: p.x + it.x, fy: p.y + it.y, tx, ty, delay: 0, dur: 0.4, age: 0, h: 3, crumb: true });
    if (!b.items.length) lostAll(bi);
  } else return;
  if (mode === 'license') { lic.spills++; const e = $('cSp'); if (e) e.textContent = lic.spills; }
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { }
}
function lostAll(bi) {
  const b = train.bowls[bi]; b.items = []; b.liquid = 0; b.liqTarget = 0; b.ing = null;
  if (mode === 'license' && task && task.jobs) for (const j of task.jobs) if (j.bowl === bi && j.state === 'carry') { j.state = 'load'; j.bowl = -1; }
  toast('😬 Alles verschüttet! Hol Nachschub.', 1800); updateCard();
}

// ---------------------------------------------------------------- Update
function update(dt) {
  now += dt;
  const T = world.T;
  // Hebel per Tastatur
  if (mode !== 'menu') {
    if (keys.up && !keys.wait) { const n = leverVal + 90 * dt; if (leverVal < 0 && n >= 0) { setLever(0); keys.wait = true; } else setLever(n, false); }
    if (keys.dn && !keys.wait) { const n = leverVal - 90 * dt; if (leverVal > 0 && n <= 0) { setLever(0); keys.wait = true; } else setLever(n, false); }
    if (springAnim && !drag) { const n = leverVal * Math.exp(-dt * 9); if (Math.abs(n) < 2) { setLever(0); springAnim = false; } else setLever(n, false); }
  }
  const target = mode === 'menu' ? 13 : (mode === 'result' ? 0 : leverVal / 100 * VMAX);
  const dv = clamp(target - train.v, -ACC * dt, ACC * dt);
  train.v += dv;
  if (Math.abs(train.v) < 0.05 && target === 0) train.v = 0;
  train.s = T.wrap(train.s + train.v * dt);

  // Schwappen & Kleckern
  let warn = false;
  train.bowls.forEach((b, i) => {
    if (b.liqTarget > b.liquid) b.liquid = Math.min(b.liqTarget, b.liquid + dt * 1.5);
    const full = b.items.length || b.liquid > 0.05;
    if (!full || mode === 'menu') { b.slosh = 0; b.wob = 0; b.warn = 0; return; }
    const kap = T.kap(train.s - BOWLS[i]), a = train.v * train.v * Math.abs(kap);
    let thr = A_SPILL; if (b.liquid > 0.05) thr *= 0.72; if (task && task.sauce && b.liquid > 0.05) thr *= 0.85;
    const r = a / thr;
    b.wob = clamp((r - 0.6) / 0.4, 0, 1); b.warn = clamp((r - 0.75) / 0.25, 0, 1);
    if (r > 0.8) warn = true;
    if (r > 1) { b.slosh += dt * (r - 1) * 9 + dt * 1.2; if (b.slosh >= 1) { b.slosh = 0; spill(i, bowlXY(i), kap); } }
    else b.slosh = Math.max(0, b.slosh - dt);
  });
  const we = $('cWarn'); if (we) we.classList.toggle('on', warn);

  // Halten an Stationen
  const stopped = Math.abs(train.v) < 0.3 && Math.abs(leverVal) < 1 && mode !== 'menu';
  let cand = null;
  if (mode === 'free' || (mode === 'license' && task && task.kind === 'jobs')) {
    for (const st of world.stations) for (let i = 0; i < BOWLS.length; i++) {
      const d = T.wd(train.s - BOWLS[i], st.s);
      if (Math.abs(d) < TOL && stationActive(st, i)) { cand = { st, i }; break; }
    }
  }
  if (mode === 'license' && task && task.kind === 'signal') {
    if (Math.abs(T.wd(train.s, task.sig)) < TOL + 0.5 && stopped) cand = { sig: true };
  }
  if (cand && stopped) {
    if (hold && hold.st === cand.st && hold.i === cand.i && hold.sig === cand.sig) hold.t += dt; else hold = Object.assign({ t: 0 }, cand);
    if (hold.t >= HOLD) {
      if (hold.sig) { task.done = true; updateCard(); hold = null; taskDone(); }
      else { const { st, i } = hold; hold = null; st.type === 'cont' ? load(st, i) : deliver(st, i); }
    }
  } else hold = null;

  // Partikel
  for (const p of particles) {
    p.age += dt;
    if (p.age >= p.delay + p.dur && !p.dead) {
      p.dead = true;
      if (p.bi != null) {
        const b = train.bowls[p.bi];
        if (p.liq) { b.liqTarget = 1; if (p.last) b.pending = 0; }
        else { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 3.8; b.items.push({ t: p.t, sd: p.sd, rot: p.rot, x: Math.cos(a) * d, y: Math.sin(a) * d }); if (p.last) b.pending = 0; }
      } else if (p.plate) {
        const o = p.plate; o.items.push(p.liq ? { liq: p.t, x: p.tx - o.x, y: p.ty - o.y, r: 1.4 + Math.random() } : { t: p.t, sd: p.sd, rot: p.rot, x: p.tx - o.x, y: p.ty - o.y });
        if (o.items.length > 40) o.items.splice(0, o.items.length - 40);
        staticDirty = true;
      } else if (p.crumb) { crumbs.push(p); if (crumbs.length > 90) crumbs.shift(); }
    }
  }
  particles = particles.filter(p => !p.dead);

  // Prüfung
  if (mode === 'license' && lic) {
    lic.time += dt;
    const te = $('cTime'); if (te) te.textContent = fmt(task && task.limit ? task.limit - (lic.time - task.start) : lic.time);
    if (task && task.limit && !lic.late && lic.time - task.start > task.limit) { lic.late = true; lic.spills += 2; toast('⏰ Zeit überschritten: 2 Strafpunkte', 2000); updateCard(); }
  }
  if (toastT && now > toastT) { toastEl.classList.remove('on'); toastT = 0; }
}

// ---------------------------------------------------------------- Render
function render() {
  if (staticDirty) renderStatic();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(staticCv, 0, 0);
  setWorld(ctx);
  const T = world.T, t = now;
  for (const c of crumbs) c.liq ? drawItem(ctx, c.t, c.tx, c.ty, 0, 0, 1.1) : drawItem(ctx, c.t, c.tx, c.ty, c.rot, c.sd);
  // aktive Stationen markieren
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  const marks = [];
  if (mode === 'license' && task) {
    if (task.kind === 'signal') marks.push({ s: task.sig, sig: true });
    else for (const j of task.jobs) { if (j.state === 'load') marks.push({ st: j.cont }); if (j.state === 'carry') marks.push({ st: j.seat }); }
  }
  for (const m of marks) {
    const s = m.sig ? m.s : m.st.s, p = T.pos(s), a = T.ang(s), nx = -Math.sin(a), ny = Math.cos(a);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    ctx.fillStyle = `rgba(74,222,128,${0.35 + 0.25 * pulse})`; rr(ctx, -TOL, -6, TOL * 2, 12, 2); ctx.fill();
    ctx.strokeStyle = '#2fbf6b'; ctx.lineWidth = 0.4; ctx.setLineDash([1, 0.8]); rr(ctx, -TOL, -6, TOL * 2, 12, 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    if (m.sig) {
      const side = T.inside(p.x + nx * 9, p.y + ny * 9) ? -1 : 1, sx = p.x + nx * 9 * side, sy = p.y + ny * 9 * side;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; circ(ctx, sx + 0.4, sy + 0.6, 2.2); ctx.fill();
      rr(ctx, sx - 1.8, sy - 2.2, 3.6, 4.4, 1); fillC(ctx, '#2b2f3a');
      circ(ctx, sx, sy - 0.9, 0.9); fillC(ctx, `rgba(74,222,128,${0.7 + 0.3 * pulse})`); circ(ctx, sx, sy + 1, 0.9); fillC(ctx, '#5a2020');
      const gr = ctx.createRadialGradient(sx, sy - 0.9, 0, sx, sy - 0.9, 4); gr.addColorStop(0, 'rgba(74,222,128,.5)'); gr.addColorStop(1, 'rgba(74,222,128,0)'); ctx.fillStyle = gr; circ(ctx, sx, sy - 0.9, 4); ctx.fill();
    } else {
      const o = m.st.obj; circ(ctx, o.x, o.y, o.r + 2 + pulse * 1.2); strokeC(ctx, `rgba(74,222,128,${0.5 + 0.4 * pulse})`, 0.7);
    }
  }
  drawTrain(ctx, T, train, t);
  // fliegende Zutaten
  for (const p of particles) {
    const k = (p.age - p.delay) / p.dur; if (k < 0) continue;
    let tx = p.tx, ty = p.ty; if (p.bi != null) { const b = bowlXY(p.bi); tx = b.x; ty = b.y; }
    const e = k < 0 ? 0 : k > 1 ? 1 : k, x = p.fx + (tx - p.fx) * e, y = p.fy + (ty - p.fy) * e, hgt = Math.sin(e * Math.PI) * p.h;
    ctx.fillStyle = 'rgba(0,0,0,.18)'; circ(ctx, x + 0.3, y + 0.5, 0.9); ctx.fill();
    drawItem(ctx, p.t, x - hgt * 0.15, y - hgt * 0.5, (p.rot || 0) + e * 3, p.sd, 1 + hgt * 0.06);
  }
  // Fortschrittsring beim Halten
  if (hold && !hold.sig) {
    const p = bowlXY(hold.i); ctx.beginPath(); ctx.arc(p.x, p.y, 8.4, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, hold.t / HOLD)); strokeC(ctx, '#4ade80', 1);
  }
  // Wunsch-Sprechblasen der Plätze (aufrecht)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'license' && task && task.jobs) {
    for (const j of task.jobs) {
      if (j.state === 'done') continue;
      const st = j.state === 'load' ? j.cont : j.seat, o = st.obj, p = w2s(o.x, o.y), d = view.dpr;
      const txt = j.state === 'load' ? `${ING[j.ing].e} hier laden` : `${ING[j.ing].e} hierher`;
      ctx.font = `700 ${12 * d}px Nunito, system-ui, sans-serif`;
      const w = ctx.measureText(txt).width + 16 * d, h = 22 * d, x = p.x * d, y = (p.y - (o.r + 2) * view.sc) * d - 16 * d - pulse * 3 * d;
      ctx.fillStyle = '#1b2238'; rr(ctx, x - w / 2, y - h / 2, w, h, 8 * d); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 5 * d, y + h / 2 - 1); ctx.lineTo(x, y + h / 2 + 6 * d); ctx.lineTo(x + 5 * d, y + h / 2 - 1); ctx.fill();
      ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2 * d; rr(ctx, x - w / 2, y - h / 2, w, h, 8 * d); ctx.stroke();
      ctx.fillStyle = '#f6ecd4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + d);
    }
  }
}

let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts;
  if (world) { update(dt); render(); }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- Menü
const menu = $('menu'), result = $('result');
function openMenu() { mode = 'menu'; leverLock = false; setLever(0); task = null; menu.hidden = false; result.hidden = true; updateCard(); }
function hideMenu() { menu.hidden = true; }
document.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => {
  themeChoice = b.dataset.theme; document.querySelectorAll('[data-theme]').forEach(x => x.classList.toggle('on', x === b)); newWorld();
}));
$('mFree').onclick = () => { mode = 'free'; deliveries = 0; resetBowls(); setLever(0); train.v = 0; hideMenu(); updateCard(); toast('🚂 Freie Fahrt: Viel Spaß!'); };
$('mLic').onclick = () => startLicense();
$('mNew').onclick = () => newWorld();
$('mSpring').checked = spring;
$('mSpring').onchange = e => { spring = e.target.checked; localStorage.setItem('st_spring', spring ? '1' : '0'); };

// ---------------------------------------------------------------- Ergebnis & Führerschein
function grade() { const s = lic.spills; return s === 0 ? 3 : s <= 3 ? 2 : 1; }
const GRADE_TXT = ['', 'Bestanden', 'Gut gefahren', 'Mit Auszeichnung'];
function finishLicense() {
  mode = 'result'; setLever(0); leverLock = false; drawLever(); task = null; updateCard();
  const g = grade();
  $('rStars').innerHTML = '★★★'.split('').map((s, i) => `<span class="${i < g ? 'on' : ''}">★</span>`).join('');
  $('rGrade').textContent = GRADE_TXT[g];
  $('rTime').textContent = fmt(lic.time); $('rSpill').textContent = lic.spills;
  $('rClass').textContent = `Klasse ${THEMES[theme].cls} · ${THEMES[theme].clsName}`;
  result.hidden = false; preview();
}
let prevT = 0;
function preview() { clearTimeout(prevT); prevT = setTimeout(() => { const c = drawCertificate(); $('rPrev').src = c.toDataURL('image/jpeg', 0.8); }, 150); }
$('rName').addEventListener('input', preview);
$('rPdf').onclick = async () => {
  const c = drawCertificate(), blob = await makePdf(c), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'SnackTrain-Fuehrerschein.pdf'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
$('rAgain').onclick = () => { result.hidden = true; newWorld(); startLicense(); };
$('rFree').onclick = () => { result.hidden = true; mode = 'free'; deliveries = 0; resetBowls(); updateCard(); };
$('rMenu').onclick = () => { result.hidden = true; openMenu(); };

function licName() { return ($('rName').value || '').trim().slice(0, 28) || 'Snack-Profi'; }
function serial() { let h = 7; const s = licName() + Math.round(lic.time) + theme; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'ST-' + new Date().getFullYear() + '-' + String(h % 100000).padStart(5, '0'); }

function star(g, x, y, r, fill) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr0 = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr0, y + Math.sin(a) * rr0); } g.closePath(); g.fillStyle = fill; g.fill(); }
function drawTrainSide(g, x, y, s, th) {
  g.save(); g.translate(x, y); g.scale(s, s);
  rr(g, -6, 30, 420, 12, 4); fillC(g, '#e2bd88'); g.fillStyle = '#c9a06a'; g.fillRect(-6, 38, 420, 4);
  for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(140,100,60,.35)'; g.fillRect(i * 60 + 20, 30, 1.5, 12); }
  const cab = (x0, flip) => {
    g.save(); g.translate(x0, 0); if (flip) { g.translate(70, 0); g.scale(-1, 1); }
    g.beginPath(); g.moveTo(0, 2); g.lineTo(38, 2); g.bezierCurveTo(56, 2, 68, 12, 70, 26); g.lineTo(0, 26); g.closePath(); fillC(g, '#f6f6f3'); strokeC(g, '#c8c8c2', 1.2);
    g.fillStyle = '#d62839'; g.beginPath(); g.moveTo(0, 18); g.lineTo(66, 18); g.lineTo(69, 24); g.lineTo(0, 24); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(42, 5); g.bezierCurveTo(52, 6, 58, 10, 61, 15); g.lineTo(42, 15); g.closePath(); fillC(g, '#23272f');
    for (const wx of [14, 46]) { circ(g, wx, 28, 6); fillC(g, '#1c1c1c'); circ(g, wx, 28, 2); fillC(g, '#777'); }
    g.restore();
  };
  cab(0, true); rr(g, 72, 0, 52, 26, 4); fillC(g, '#f2f2ee'); strokeC(g, '#c8c8c2', 1.2); cab(126, false);
  const heap = THEMES[th].solids;
  for (let i = 0; i < 3; i++) {
    const bx = 232 + i * 62;
    rr(g, bx - 4, 18, 56, 8, 3); fillC(g, '#f6f6f3'); strokeC(g, '#cfcfca', 1);
    g.beginPath(); g.moveTo(bx, 2); g.lineTo(bx + 48, 2); g.lineTo(bx + 42, 18); g.lineTo(bx + 6, 18); g.closePath();
    const gr = g.createLinearGradient(bx, 0, bx + 48, 0); gr.addColorStop(0, '#8c929a'); gr.addColorStop(0.35, '#eef0f3'); gr.addColorStop(0.7, '#a9afb7'); gr.addColorStop(1, '#d5d9de'); fillC(g, gr);
    const it = heap[(i * 3) % heap.length], r0 = mulberry32(i + 5);
    for (let k = 0; k < 9; k++) drawItem(g, it, bx + 8 + r0() * 32, 1 - r0() * 6 + Math.abs(k - 4) * 0.6, r0() * TAU, r0(), 3.2);
    circ(g, bx - 5, 22, 2.6); fillC(g, '#dfe2e6');
  }
  g.restore();
}
function drawCertificate() {
  const c = document.createElement('canvas'); c.width = 1240; c.height = 1754;
  const g = c.getContext('2d'), th = THEMES[theme], name = licName(), gr0 = grade(), date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const F = (w, s, f) => `${w} ${s}px ${f === 'n' ? 'Nunito' : 'Fredoka'}, system-ui, sans-serif`;
  g.fillStyle = '#fffdf7'; g.fillRect(0, 0, 1240, 1754);
  // Wellenlinien-Muster oben
  g.save(); g.beginPath(); g.rect(40, 40, 1160, 1140); g.clip(); g.strokeStyle = 'rgba(233,185,73,.16)'; g.lineWidth = 1.4;
  for (let k = 0; k < 46; k++) { g.beginPath(); for (let x = 40; x <= 1200; x += 8) g.lineTo(x, 60 + k * 24 + Math.sin(x / 70 + k * 0.5) * 12 + Math.sin(x / 23) * 3); g.stroke(); }
  g.restore();
  // Rahmen
  rr(g, 40, 40, 1160, 1140, 36); strokeC(g, '#1b2238', 10); rr(g, 60, 60, 1120, 1100, 24); strokeC(g, '#e9b949', 3);
  for (const [x, y] of [[84, 84], [1156, 84], [84, 1136], [1156, 1136]]) { circ(g, x, y, 7); fillC(g, '#e9b949'); }
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  // Kopf
  g.font = F(600, 24); const pw = g.measureText('PRÜFUNGSBESCHEINIGUNG').width + 50;
  rr(g, 620 - pw / 2, 104, pw, 44, 22); fillC(g, '#1b2238'); g.fillStyle = '#e9b949'; g.fillText('PRÜFUNGSBESCHEINIGUNG', 620, 135);
  g.font = F(700, 96); g.fillStyle = '#1d2433';
  const t1 = 'Snack', t2 = 'Train', wa = g.measureText(t1).width, wb = g.measureText(t2).width, x0 = 620 - (wa + wb) / 2;
  g.textAlign = 'left'; g.fillText(t1, x0, 250); g.fillStyle = '#d62839'; g.fillText(t2, x0 + wa, 250); g.textAlign = 'center';
  g.font = F(600, 58); g.fillStyle = '#1d2433'; g.fillText('Lokführerschein', 620, 320);
  rr(g, 170, 346, 900, 12, 6); fillC(g, '#d62839'); rr(g, 170, 364, 900, 5, 2.5); fillC(g, '#1d2433');
  drawTrainSide(g, 300, 395, 1.55, theme);
  g.font = F(400, 30, 'n'); g.fillStyle = '#5d6478'; g.fillText('Hiermit wird bestätigt, dass', 620, 535);
  let fs = 76; g.font = F(700, fs); while (g.measureText(name).width > 900 && fs > 40) { fs -= 4; g.font = F(700, fs); }
  g.fillStyle = '#1d2433'; g.fillText(name, 620, 625);
  g.strokeStyle = '#e9b949'; g.lineWidth = 3; g.beginPath(); g.moveTo(260, 650); g.lineTo(980, 650); g.stroke();
  g.font = F(400, 28, 'n'); g.fillStyle = '#1d2433';
  g.fillText('die praktische Prüfung auf dem gedeckten Tisch bestanden hat', 620, 705);
  g.fillText(`und ab sofort ${th.cargo} sicher über Holzschienen befördern darf.`, 620, 745);
  // Ergebnisse
  const boxes = [['Prüfungszeit', fmt(lic.time)], ['Gekleckert', String(lic.spills)], ['Bewertung', '']];
  boxes.forEach(([l, v], i) => {
    const bx = 160 + i * 320, by = 795;
    rr(g, bx, by, 280, 130, 22); fillC(g, '#ffffff'); strokeC(g, '#e7e2d8', 3);
    g.font = F(600, 22); g.fillStyle = '#5d6478'; g.fillText(l.toUpperCase(), bx + 140, by + 40);
    if (i < 2) { g.font = F(700, 54); g.fillStyle = '#1d2433'; g.fillText(v, bx + 140, by + 102); }
    else { for (let k = 0; k < 3; k++) star(g, bx + 90 + k * 50, by + 70, 19, k < gr0 ? '#e9b949' : '#e3ded3'); g.font = F(600, 20); g.fillStyle = '#1d2433'; g.fillText(GRADE_TXT[gr0], bx + 140, by + 114); }
  });
  // Klasse
  circ(g, 245, 1035, 62); fillC(g, '#1b2238'); circ(g, 245, 1035, 54); strokeC(g, '#e9b949', 3);
  g.font = F(700, 64); g.fillStyle = '#e9b949'; g.fillText(th.cls, 245, 1058);
  g.textAlign = 'left'; g.font = F(600, 30); g.fillStyle = '#1d2433'; g.fillText(`Klasse ${th.cls}: ${th.clsName}`, 330, 1025);
  g.font = F(400, 24, 'n'); g.fillStyle = '#5d6478'; g.fillText(`Ausgestellt am ${date} · Nr. ${serial()}`, 330, 1062);
  g.textAlign = 'center';
  // Unterschrift & Stempel
  g.strokeStyle = '#2d3a6b'; g.lineWidth = 3; g.beginPath(); g.moveTo(800, 1080);
  g.bezierCurveTo(830, 1030, 850, 1100, 880, 1060); g.bezierCurveTo(900, 1030, 920, 1095, 950, 1065); g.bezierCurveTo(970, 1045, 990, 1080, 1040, 1060); g.stroke();
  g.strokeStyle = '#9aa3bd'; g.lineWidth = 2; g.beginPath(); g.moveTo(780, 1100); g.lineTo(1080, 1100); g.stroke();
  g.font = F(400, 20, 'n'); g.fillStyle = '#5d6478'; g.fillText('Fahrdienstleitung Esstisch', 930, 1128);
  g.save(); g.translate(1010, 990); g.rotate(-0.22); g.globalAlpha = 0.82;
  circ(g, 0, 0, 92); strokeC(g, '#d62839', 6); circ(g, 0, 0, 66); strokeC(g, '#d62839', 3);
  g.fillStyle = '#d62839'; g.font = F(700, 19); const ring = '★ SNACKTRAIN ★ FAHRDIENST ★ GEPRÜFT ';
  for (let i = 0; i < ring.length; i++) { g.save(); g.rotate(i / ring.length * TAU); g.fillText(ring[i], 0, -72); g.restore(); }
  g.font = F(700, 23); g.fillText('BESTANDEN', 0, 6); g.font = F(600, 17); g.fillText(date, 0, 32);
  g.restore();
  // Ausschneide-Karte (Vorder- und Rückseite, 85,6 × 54 mm)
  const CW = 506, CH = 319, cx = 620 - CW, cy = 1300;
  g.font = F(600, 22); g.fillStyle = '#5d6478'; g.fillText('✂  Ausschneiden, in der Mitte falten und immer dabeihaben', 620, 1262);
  g.setLineDash([10, 8]); g.strokeStyle = '#9aa3bd'; g.lineWidth = 2; g.strokeRect(cx - 14, cy - 14, CW * 2 + 28, CH + 28); g.setLineDash([4, 6]); g.beginPath(); g.moveTo(620, cy - 14); g.lineTo(620, cy + CH + 14); g.stroke(); g.setLineDash([]);
  // Vorderseite
  rr(g, cx, cy, CW, CH, 22); fillC(g, '#f3f6fb'); g.save(); rr(g, cx, cy, CW, CH, 22); g.clip();
  g.strokeStyle = 'rgba(45,108,223,.12)'; g.lineWidth = 1.2; for (let k = 0; k < 22; k++) { g.beginPath(); for (let x = cx; x <= cx + CW; x += 6) g.lineTo(x, cy + 70 + k * 12 + Math.sin(x / 30 + k) * 5); g.stroke(); }
  g.fillStyle = '#1b2238'; g.fillRect(cx, cy, CW, 58); g.fillStyle = '#d62839'; g.fillRect(cx, cy + 58, CW, 6); g.restore();
  g.textAlign = 'left'; g.font = F(700, 25); g.fillStyle = '#e9b949'; g.fillText('SNACKTRAIN · LOKFÜHRERSCHEIN', cx + 22, cy + 39);
  rr(g, cx + 22, cy + 84, 130, 166, 14); fillC(g, '#ffffff'); strokeC(g, '#c9d3e3', 2);
  g.save(); g.translate(cx + 87, cy + 167); g.rotate(-Math.PI / 2); g.scale(9, 9); drawCab(g, 1); g.restore();
  const field = (n, l, v, y) => { g.font = F(600, 15); g.fillStyle = '#7a8299'; g.fillText(n + '. ' + l, cx + 172, y); g.font = F(700, 23); g.fillStyle = '#1d2433'; let s = 23; while (g.measureText(v).width > 310 && s > 12) { s--; g.font = F(700, s); } g.fillText(v, cx + 172, y + 25); };
  field(1, 'Name', name, cy + 96); field(2, 'Klasse', `${th.cls} · ${th.clsName}`, cy + 150); field(3, 'Ausgestellt', date, cy + 204);
  g.font = F(600, 15); g.fillStyle = '#7a8299'; g.fillText('4. Nr. ' + serial(), cx + 172, cy + 270);
  for (let k = 0; k < 3; k++) star(g, cx + 410 + k * 26, cy + 266, 11, k < gr0 ? '#e9b949' : '#d7dbe4');
  g.font = F(600, 15); g.fillStyle = '#7a8299'; g.fillText('Gilt auf allen Holzschienen', cx + 22, cy + 292);
  // Rückseite
  const bx = 620;
  rr(g, bx, cy, CW, CH, 22); fillC(g, '#fffaf0'); strokeC(g, '#eadfca', 2);
  g.font = F(700, 24); g.fillStyle = '#1d2433'; g.fillText('Erlaubte Fracht', bx + 26, cy + 48);
  const it = th.solids.concat([th.sauce]);
  g.textAlign = 'center';
  it.slice(0, 8).forEach((k, i) => { const x = bx + 66 + (i % 4) * 124, y = cy + 92 + Math.floor(i / 4) * 76; circ(g, x, y, 22); fillC(g, '#fff'); strokeC(g, '#eadfca', 2); if (ING[k].liquid) { circ(g, x, y, 12); fillC(g, ING[k].liquid); } else drawItem(g, k, x, y, 0.3, 0.3, 8.5); g.font = F(600, 13, 'n'); g.fillStyle = '#5d6478'; g.fillText(ING[k].n, x, y + 38); });
  g.textAlign = 'left';
  g.font = F(600, 16); g.fillStyle = '#1d2433';
  ['✓ Nur bei Hunger gültig', '✓ Kurven mit Gefühl fahren', '✓ Naschen während der Fahrt verboten'].forEach((l, i) => g.fillText(l, bx + 26, cy + 246 + i * 23));
  g.textAlign = 'center';
  g.font = F(500, 18, 'n'); g.fillStyle = '#9aa3bd'; g.fillText('Ein Spaß-Führerschein aus dem SnackTrain-Spiel. Kein amtliches Dokument.', 620, 1700);
  return c;
}
async function makePdf(canvas) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
  const img = new Uint8Array(await blob.arrayBuffer()), W = 595.28, H = 841.89, enc = new TextEncoder();
  const parts = [], offs = []; let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, f) => { offs[n] = len; push(n + ' 0 obj\n'); f(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\u00e2\u00e3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`));
  const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  obj(4, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
  obj(5, () => { push(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`); push(img); push('\nendstream'); });
  obj(6, () => push('<< /Title (SnackTrain Lokfuehrerschein) /Producer (SnackTrain) >>'));
  const xref = len;
  push('xref\n0 7\n0000000000 65535 f \n'); for (let n = 1; n <= 6; n++) push(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// ---------------------------------------------------------------- Start
addEventListener('resize', () => { layout(); });
addEventListener('orientationchange', () => setTimeout(layout, 200));
layout(); newWorld(); drawLever(); updateCard();
(document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 20px Fredoka'), document.fonts.load('600 20px Fredoka'), document.fonts.load('400 20px Nunito'), document.fonts.load('700 20px Nunito')]) : Promise.resolve()).catch(() => { }).then(() => { staticDirty = true; });
requestAnimationFrame(frame);
window.__st = { get world() { return world; }, train, get mode() { return mode; }, setLever, startLicense, finishLicense, get lic() { return lic; }, get task() { return task; }, get taskIdx() { return taskIdx; }, BOWLS, drawCertificate, makePdf };
})();
