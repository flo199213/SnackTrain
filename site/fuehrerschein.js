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
      // Spielzeug-Gast hinter dem Teller, notfalls etwas seitlich davon
      let guest = null;
      for (const da of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) for (const dist of [18, 16, 20]) {
        if (guest) break;
        const a = Math.atan2(ow.y, ow.x) + da, gx = p.x + Math.cos(a) * dist, gy = p.y + Math.sin(a) * dist;
        if (inTable(gx, gy, 6) && free(gx, gy, 6.5, 0.5) && T.near(gx, gy).d > OVER + 7) guest = { x: gx, y: gy };
      }
      if (guest) objs.push({ k: sd.toy, x: guest.x, y: guest.y, r: 7, rot: Math.atan2(p.y - guest.y, p.x - guest.x) + Math.PI / 2 });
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
    const vw = DW(rot), vh = DH(rot);
    for (const dmin of [104, 318]) { const sc = Math.min((W - dmin) / vw, (H - top - 8) / vh), dock = clamp(W - vw * sc - 12, 96, 420); opts.push({ rot, d: 'r', sc, fits: dock - 96 >= 190 }); }
    { const sc = Math.min((W - 8) / vw, (H - top - 156) / vh); opts.push({ rot, d: 'b', sc, fits: W - 100 >= 190 }); }
  }
  opts.forEach(o => o.score = o.sc * (o.fits ? 1 : 0.88));
  opts.sort((a, b) => b.score - a.score);
  const o = opts[0], vw = DW(o.rot), vh = DH(o.rot), tw = vw * o.sc, th = vh * o.sc;
  view.sc = o.sc; view.rot = o.rot; view.W = W; view.H = H; view.tw = tw; view.th = th;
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
  toastEl.style.top = Math.max(view.oy - th / 2 + 10, mini ? 8 : 60) + 'px';
  Object.assign(lever.style, { left: levBox.x + 'px', top: levBox.y + 'px', width: levBox.w + 'px', height: levBox.h + 'px' });
  Object.assign(card.style, { left: cardBox.x + 'px', top: cardBox.y + 'px', width: cardBox.w + 'px', maxHeight: cardBox.hMax ? cardBox.hMax + 'px' : '' });
  card.classList.toggle('compact', !!cardBox.compact); card.classList.toggle('narrow', cardBox.w < 400); card.classList.toggle('tiny', cardBox.w < 280);
  view.dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cv.width = Math.round(W * view.dpr); cv.height = Math.round(H * view.dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  staticCv.width = cv.width; staticCv.height = cv.height;
  staticDirty = true;
  if (use3D) G3.resize();
}
// Größe der Tischansicht: 2D in cm, 3D in normierten Bildkoordinaten der Kamera
function DW(rot) { return use3D ? G3.bb[rot].w : (rot ? VH : VW); }
function DH(rot) { return use3D ? G3.bb[rot].h : (rot ? VW : VH); }

function tag(g, x, y, text, col) {
  g.font = `700 ${11 * view.dpr}px Nunito, system-ui, sans-serif`;
  const w = g.measureText(text).width + 12 * view.dpr, h = 17 * view.dpr;
  g.fillStyle = 'rgba(255,253,247,.92)'; rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fill();
  g.strokeStyle = col || 'rgba(0,0,0,.15)'; g.lineWidth = 1.5 * view.dpr; g.stroke();
  g.fillStyle = '#1d2433'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5 * view.dpr);
}

// Bildschirm-Rechtecke (CSS-Pixel) der aktiven Führerschein-Markierungen: Haltezonen, Ringe, Sprechblasen
function taskZones(proj) {
  const out = []; if (mode !== 'license' || !task) return out;
  const T = world.T;
  const rect = (q, pad) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of q) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad }; };
  const zone = (s, h) => { const p = T.pos(s), a = T.ang(s), tx = Math.cos(a), ty = Math.sin(a), nx = -ty, ny = tx, q = [];
    for (const u of [-TOL - 3, TOL + 3]) for (const v of [-10, 10]) for (const z of [0, h]) q.push(proj(p.x + tx * u + nx * v, p.y + ty * u + ny * v, z)); return rect(q, 6); };
  if (task.kind === 'signal') out.push(zone(task.sig, 15));
  else for (const j of task.jobs || []) {
    if (j.state === 'done') continue;
    const st = j.state === 'load' ? j.cont : j.seat, o = st.obj, q = [];
    out.push(zone(st.s, 3));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; q.push(proj(o.x + Math.cos(a) * (o.r + 4), o.y + Math.sin(a) * (o.r + 4), 0)); }
    const top = proj(o.x, o.y, (o.h3 || 4) + 2); q.push({ x: top.x - 60, y: top.y - 48 }, { x: top.x + 60, y: top.y - 48 });
    out.push(rect(q, 4));
  }
  return out;
}
// Namensschild so setzen, dass es keine Aufgaben-Markierung verdeckt (sonst weglassen)
// trainHit(r): liegt das Schild über dem Zug? Dann weich fast durchsichtig (nur 3D-Ansicht)
const tagFade = {};
function placeTag(g, zones, cands, text, col, trainHit) {
  const d = view.dpr; g.font = `700 ${11 * d}px Nunito, system-ui, sans-serif`;
  const w = g.measureText(text).width / d + 12, h = 17;
  for (const c of cands) {
    const r = { x0: c.x - w / 2, x1: c.x + w / 2, y0: c.y - h / 2, y1: c.y + h / 2 };
    if (zones.some(z => r.x0 < z.x1 && r.x1 > z.x0 && r.y0 < z.y1 && r.y1 > z.y0)) continue;
    let a = 1;
    if (trainHit) { const t = trainHit(r) ? 0.15 : 1, f = tagFade[text] == null ? t : tagFade[text]; a = tagFade[text] = f + (t - f) * 0.15; }
    g.globalAlpha = a; tag(g, c.x * d, c.y * d, text, col); g.globalAlpha = 1; return true;
  }
  return false;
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
  const zones = taskZones((x, y) => w2s(x, y));
  for (const st of W.stations) {
    const o = st.obj, p = w2s(o.x, o.y), off = (o.r + 2.5) * view.sc + 8;
    const below = { x: p.x, y: p.y + off }, above = { x: p.x, y: p.y - off }, wx = off + 30;
    const c = p.y + off > view.oy + (view.rot ? VW : VH) * view.sc / 2 - 6 ? [above, below] : [below, above];
    if (!small) placeTag(g, zones, c.concat([{ x: p.x + wx, y: p.y }, { x: p.x - wx, y: p.y }]), st.name, st.type === 'seat' ? st.def.c : null);
  }
  staticDirty = false;
}

// ---------------------------------------------------------------- Spielzustand
const train = { s: 0, v: 0, bowls: [] };
let mode = 'menu', leverVal = 0, leverLock = false, spring = true;   // Hebel federt immer auf 0 zurück (wie Sicherheitsmodus der App)
let armed = false, particles = [], crumbs = [], hold = null, task = null, taskIdx = 0, lic = null, deliveries = 0, now = 0;
function resetBowls() { train.bowls = BOWLS.map(() => ({ items: [], liquid: 0, liqTarget: 0, liqColor: '', ing: null, slosh: 0, wob: 0, warn: 0, pending: 0 })); }

function newWorld() {
  theme = themeChoice === 'random' ? (Math.random() < 0.5 ? 'raclette' : 'suess') : themeChoice;
  R = mulberry32((Math.random() * 2 ** 31) | 0);
  world = genWorld(theme);
  R = Math.random;
  resetBowls(); particles = []; crumbs = []; hold = null;
  train.s = world.T.L * 0.3; train.v = 0;
  staticDirty = true;
  if (use3D) { G3.build(); layout(); }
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

const cardBtns = () => `<button class="ib${sound.on ? ' on' : ''}" id="cSnd" title="Fahrgeräusch: ${sound.on ? 'an' : 'aus'}">${sound.on ? '🔊' : '🔇'}</button><button class="ib" id="cMenu" title="Menü">☰</button>`;
function cardHTML() {
  if (mode === 'free') {
    return `<div class="ch"><span class="pill">🚂 <span class="pt">Freie </span>Fahrt</span>${cardBtns()}</div>
<p class="ct">Halte eine <b>leere Schale</b> an einer Zutat, um sie zu beladen. Halte dann eine <b>volle Schale</b> an einem Teller, um abzuliefern.</p>
<div class="cs"><span>🍽️ Lieferungen: <b id="cDel">${deliveries}</b></span></div>
<div class="cb"><button class="sb" id="cNew">🎲 Neuer Tisch</button></div><div class="warn" id="cWarn">⚠️ Zu schnell in der Kurve!</div>`;
  }
  if (mode === 'license' && task) {
    const dots = Array.from({ length: TASKS }, (_, i) => `<i class="${i < taskIdx ? 'd' : i === taskIdx ? 'c' : ''}"></i>`).join('');
    const steps = task.steps().map(s => `<li class="${s.done ? 'ok' : ''}">${s.done ? '✅' : '⬜'} ${s.t}</li>`).join('');
    return `<div class="ch"><span class="pill">🎓 <span class="pt">Aufgabe </span>${taskIdx + 1}/${TASKS}</span><span class="dots">${dots}</span>${cardBtns()}</div>
<h3>${task.title}</h3><p class="ct">${task.text}</p><ul class="cl">${steps}</ul>
<div class="cs"><span>${task.limit ? '⏳ Noch' : '⏱️'} <b id="cTime">${fmt(task.limit ? task.limit - (lic.time - task.start) : lic.time)}</b></span><span>💧 Gekleckert: <b id="cSp">${lic.spills}</b></span></div>
<div class="warn" id="cWarn">⚠️ Zu schnell in der Kurve!</div>`;
  }
  return '';
}
function updateCard() {
  card.innerHTML = cardHTML(); card.hidden = !card.innerHTML;
  const m = $('cMenu'); if (m) m.onclick = openMenu;
  const sn = $('cSnd'); if (sn) sn.onclick = () => { sound.toggle(); updateCard(); toast(sound.on ? '🔊 Fahrgeräusch an' : '🔇 Fahrgeräusch aus'); };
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
  taskIdx = 0; task = buildTask(0); staticDirty = true; leverLock = false; drawLever(); updateCard(); hideMenu();
  toast('🎓 Prüfung startet! Aufgabe 1 von 5');
}
function taskDone() {
  if (navigator.vibrate) try { navigator.vibrate([20, 40, 20]); } catch (e) { }
  taskIdx++;
  if (taskIdx >= TASKS) { finishLicense(); return; }
  toast(`✅ Geschafft! Weiter mit Aufgabe ${taskIdx + 1}`, 2000);
  task = buildTask(taskIdx); staticDirty = true; leverLock = !!task.noForward; if (leverLock && leverVal > 0) setLever(0); drawLever(); updateCard();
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
// Schalen werden immer gut voll gemacht (gehäuft)
const fullN = ing => Math.min(64, Math.max(14, Math.round(ING[ing].k * 2.6)));
const fillOf = b => b.items.length ? Math.min(1, b.items.length / (b.full || fullN(b.ing))) : Math.min(1, b.liquid);
function load(st, bi) {
  const b = train.bowls[bi], I = ING[st.ing], o = st.obj;
  b.ing = st.ing; b.pending = 1;
  if (I.liquid) {
    b.liqColor = I.liquid;
    for (let k = 0; k < 7; k++) particles.push({ t: I.liquid, sd: 0, fx: o.x, fy: o.y, bi, delay: k * 0.07, dur: 0.45, age: 0, h: 5, liq: true, last: k === 6 });
  } else {
    const n = fullN(st.ing); b.full = n;
    for (let k = 0; k < n; k++) particles.push({ t: st.ing, sd: Math.random(), rot: Math.random() * TAU, fx: o.x + (Math.random() - 0.5) * 6, fy: o.y + (Math.random() - 0.5) * 6, bi, delay: k * (0.75 / n), dur: 0.5, age: 0, h: 6, last: k === n - 1 });
  }
  if (mode === 'license') for (const j of task.jobs) if (j.cont === st && j.state === 'load') { j.state = 'carry'; j.bowl = bi; staticDirty = true; break; }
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
  if (mode === 'license') for (const j of task.jobs) if (j.seat === st && j.bowl === bi && j.state === 'carry') { j.state = 'done'; staticDirty = true; break; }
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

// ---------------------------------------------------------------- Fahrgeräusch (Web Audio, synthetisch)
// Leises ICE-Singen der Fahrmotoren (Tonhöhe folgt der Geschwindigkeit) und Rollgeräusch.
// Beladene Schalen klingen schwerer und dumpfer.
const sound = (() => {
  const S = { on: localStorage.getItem('st_snd') !== '0', ac: null };
  let n = null, idle = 0, trac = 0, lastV = 0;
  function init() {
    if (S.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = S.ac = new AC();
    const master = ac.createGain(); master.gain.value = 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ac.destination);
    const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = noiseBuf.getChannelData(0);
    let b0 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; d[i] = w * 0.35 + b0 * 2.2; }
    // Ende weich in den Anfang überblenden, damit die Schleife nicht knackt
    const X = Math.floor(ac.sampleRate * 0.25), L = d.length - X;
    for (let i = 0; i < X; i++) { const k = i / X; d[i] = d[i] * Math.sqrt(k) + d[L + i] * Math.sqrt(1 - k); }
    const loopBuf = ac.createBuffer(1, L, ac.sampleRate); loopBuf.getChannelData(0).set(d.subarray(0, L));
    const noise = ac.createBufferSource(); noise.buffer = loopBuf; noise.loop = true;
    // Motor: zwei leicht verstimmte Sägezähne + Oberton, durch einen Bandpass
    const mf = ac.createBiquadFilter(); mf.type = 'bandpass'; mf.Q.value = 1.6;
    const mg = ac.createGain(); mg.gain.value = 0; mf.connect(mg); mg.connect(master);
    const osc = [['sawtooth', 1, 0.5], ['sawtooth', 1.498, 0.32], ['sine', 3.01, 0.22]].map(([t, k, g]) => { const o = ac.createOscillator(); o.type = t; const gg = ac.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(mf); o.start(); return { o, k }; });
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5.3; lg.gain.value = 0; lfo.connect(lg); lg.connect(mg.gain); lfo.start();
    // Rollen und Rumpeln
    const rf = ac.createBiquadFilter(); rf.type = 'lowpass'; rf.Q.value = 0.7;
    const rg = ac.createGain(); rg.gain.value = 0; noise.connect(rf); rf.connect(rg); rg.connect(master);
    const uf = ac.createBiquadFilter(); uf.type = 'lowpass'; uf.frequency.value = 140;
    const ug = ac.createGain(); ug.gain.value = 0; noise.connect(uf); uf.connect(ug); ug.connect(master);
    noise.start();
    n = { master, mf, mg, osc, lg, rf, rg, ug };
  }
  const bowlLoad = fillOf;
  S._n = () => n;
  S.unlock = () => { if (!S.on) return; init(); if (S.ac && S.ac.state === 'suspended') S.ac.resume(); };
  S.toggle = () => { S.on = !S.on; localStorage.setItem('st_snd', S.on ? '1' : '0'); if (S.on) S.unlock(); else if (S.ac) { n.master.gain.setTargetAtTime(0, S.ac.currentTime, 0.05); setTimeout(() => S.ac.state === 'running' && !S.on && S.ac.suspend(), 300); } };
  S.update = dt => {
    if (!world) return;
    const T = world.T, v = Math.abs(train.v), sp = v / VMAX;
    const acc = dt > 0 ? Math.abs(train.v - lastV) / dt : 0; lastV = train.v;
    trac += ((acc > 3 ? Math.min(1, acc / ACC) : 0) - trac) * Math.min(1, dt * 6);
    if (!S.on || !S.ac || mode === 'menu' || document.hidden) { if (S.ac && n && S.ac.state === 'running') { n.master.gain.setTargetAtTime(0, S.ac.currentTime, 0.08); if (!S.on || document.hidden || mode === 'menu') { idle += dt; if (idle > 1) S.ac.suspend(); } } return; }
    if (v > 0.05) { idle = 0; if (S.ac.state === 'suspended') S.ac.resume(); } else idle += dt;
    if (S.ac.state !== 'running') return;
    const loads = train.bowls.map(bowlLoad), load = loads.reduce((a, b) => a + b, 0) / loads.length;
    const t = S.ac.currentTime, tc = 0.06, mv = Math.min(1, v * 0.6);
    n.master.gain.setTargetAtTime(v > 0.05 ? 1.6 : 0, t, v > 0.05 ? 0.05 : 0.25);
    const f = (105 + 720 * Math.pow(sp, 0.9)) * (1 - 0.1 * load);
    for (const o of n.osc) o.o.frequency.setTargetAtTime(f * o.k, t, tc);
    n.mf.frequency.setTargetAtTime(Math.min(4000, f * 2.2 + 300) * (1 - 0.25 * load), t, tc);
    n.mg.gain.setTargetAtTime(mv * 0.045 * (0.35 + 0.65 * Math.min(1, trac * (1 + 0.6 * load))), t, tc);
    n.lg.gain.setTargetAtTime(mv * 0.006, t, tc);
    n.rf.frequency.setTargetAtTime((260 + 1500 * sp) * (1 - 0.35 * load), t, tc);
    n.rg.gain.setTargetAtTime(0.075 * Math.pow(sp, 0.8) * (0.75 + 0.5 * load), t, tc);
    n.ug.gain.setTargetAtTime(0.12 * Math.pow(sp, 0.7) * (0.2 + 0.8 * load), t, tc);
  };
  addEventListener('pointerdown', S.unlock, true); addEventListener('keydown', S.unlock, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.ac && S.ac.state === 'running') S.ac.suspend(); });
  return S;
})();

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
    const kap = T.kap(train.s - BOWLS[i]), fl = fillOf(b);
    const a = train.v * train.v * Math.abs(kap) + 0.25 * Math.abs(dv / Math.max(dt, 1e-3)) * fl + 0.011 * train.v * train.v * fl;
    let thr = A_SPILL * (1 - 0.2 * fl); if (b.liquid > 0.05) thr *= 0.8; if (task && task.sauce && b.liquid > 0.05) thr *= 0.85;
    const r = a / thr;
    b.wob = clamp((r - 0.6) / 0.4, 0, 1); b.warn = clamp((r - 0.75) / 0.25, 0, 1);
    if (r > 0.8) warn = true;
    if (r > 1) { b.slosh += dt * (r - 1) * 9 + dt * 1.2; if (b.slosh >= 1) { b.slosh = 0; spill(i, bowlXY(i), kap); } }
    else b.slosh = Math.max(0, b.slosh - dt);
  });
  const we = $('cWarn'); if (we) we.classList.toggle('on', warn);

  // Halten an Stationen
  if (mode === 'menu') armed = false; else if (Math.abs(train.v) > 2) armed = true;
  const stopped = armed && Math.abs(train.v) < 0.3 && Math.abs(leverVal) < 1 && mode !== 'menu';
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
      else { const { st, i } = hold; hold = null; armed = false; st.type === 'cont' ? load(st, i) : deliver(st, i); }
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
        else { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 4.9; b.items.push({ t: p.t, sd: p.sd, rot: p.rot, x: Math.cos(a) * d, y: Math.sin(a) * d }); if (p.last) b.pending = 0; }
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
  if (world) { update(dt); sound.update(dt); use3D ? G3.render() : render(); }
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
// Vor der Prüfung den Namen abfragen (wird gemerkt und steht später auf dem Führerschein)
function askName() {
  const n = $('nName'); try { n.value = $('rName').value || localStorage.getItem('st_name') || ''; } catch (e) {}
  $('nameOv').hidden = false; menu.hidden = true; setTimeout(() => n.focus(), 50);
}
function nameGo() {
  const n = $('nName'), v = n.value.trim().slice(0, 28);
  if (!v) { n.focus(); n.style.borderColor = '#d62839'; return; }
  n.style.borderColor = ''; $('rName').value = v; try { localStorage.setItem('st_name', v); } catch (e) {}
  $('nameOv').hidden = true; startLicense();
}
$('nGo').onclick = nameGo;
$('nName').addEventListener('keydown', e => { if (e.key === 'Enter') nameGo(); });
$('nBack').onclick = () => { $('nameOv').hidden = true; openMenu(); };
try { $('rName').value = localStorage.getItem('st_name') || ''; } catch (e) {}
$('mLic').onclick = askName;
$('mNew').onclick = () => newWorld();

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
$('rName').addEventListener('input', () => { preview(); try { localStorage.setItem('st_name', $('rName').value.trim()); } catch (e) {} });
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

// ================================================================ 3D-Ansicht (WebGL, ohne Bibliotheken)
// Kamera schräg von oben, leicht seitlich. Weltkoordinaten wie oben (cm), z zeigt nach oben, Tischplatte bei z = 0.
let use3D = false, G3 = null;
const TRACK_H = 1.2, FLOOR_Z = -74;
// Schale (lokal: z = 0 Schienenoberkante): Kugelradius außen/innen, Mittelpunkt = Randhöhe, kleiner flacher Boden
const BOWL_RO = 7.3, BOWL_RI = 7.15, BOWL_ZC = 7.3, BOWL_ZB = BOWL_ZC - Math.sqrt(7.3 * 7.3 - 1.8 * 1.8), BOWL_ZBI = BOWL_ZB + 0.15;
// Wagen: offener Ring (Schale sitzt darin), zwei Arme mit Ösen; je zwei Ösen liegen auf einem Gleitklotz
const RING_RI = 5.0, RING_RO = 5.7, RING_Z0 = 0.8, RING_Z1 = 2.0, LUG = 7.9;
const hex = c => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); const n = parseInt(c, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const M4 = {
  I: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  trs(x, y, z, rz, sx, sy, sz) { const c = Math.cos(rz || 0), s = Math.sin(rz || 0); sx = sx || 1; sy = sy || sx; sz = sz || sx; return [c * sx, s * sx, 0, 0, -s * sy, c * sy, 0, 0, 0, 0, sz, 0, x, y, z, 1]; },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  look(e, t, u) {
    let f = [t[0] - e[0], t[1] - e[1], t[2] - e[2]]; const fl = Math.hypot(...f); f = f.map(v => v / fl);
    let s = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; const sl = Math.hypot(...s); s = s.map(v => v / sl);
    const w = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return [s[0], w[0], -f[0], 0, s[1], w[1], -f[1], 0, s[2], w[2], -f[2], 0, -d(s, e), -d(w, e), d(f, e), 1];
  },
  ortho(l, r, b, t, n, f) { return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]; },
  pt(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]]; },
  dir(m, x, y, z) { const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; },
  nm(m) { return [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]; },
};
const WHITE = [1, 1, 1];

// Meshbaukasten: Position, Normale, Farbe, Texturkoordinate
class MB {
  constructor() { this.v = []; this.i = []; this.m = M4.I(); }
  at(m) { this.m = m; return this; }
  get n() { return this.v.length / 11; }
  vert(x, y, z, nx, ny, nz, c, u, v) { const p = M4.pt(this.m, x, y, z), d = M4.dir(this.m, nx, ny, nz); this.v.push(p[0], p[1], p[2], d[0], d[1], d[2], c[0], c[1], c[2], u || 0, v || 0); return this.n - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
}
// Drehkörper aus Profil [[r,z],...]; 'h' markiert eine Kante
function lathe(mb, prof, segs, col, colFn, rot0) {
  const P = [];
  for (const q of prof) { if (q === 'h') P.push(Object.assign({}, P[P.length - 1], { hard: true })); else P.push({ r: q[0], z: q[1] }); }
  for (let j = 0; j < P.length; j++) {
    const a = P[j - 1], b = P[j + 1]; let dr = 0, dz = 0;
    if (a && !P[j].hard) { dr += P[j].r - a.r; dz += P[j].z - a.z; }
    if (b && !b.hard) { dr += b.r - P[j].r; dz += b.z - P[j].z; }
    const l = Math.hypot(dr, dz) || 1; P[j].nr = dz / l; P[j].nz = -dr / l;
  }
  const base = mb.n;
  for (let j = 0; j < P.length; j++) for (let i = 0; i <= segs; i++) {
    const a = i / segs * TAU + (rot0 || 0), c = Math.cos(a), s = Math.sin(a), p = P[j];
    mb.vert(p.r * c, p.r * s, p.z, p.nr * c, p.nr * s, p.nz, colFn ? colFn(p.r, p.z, a, j) : col);
  }
  for (let j = 0; j < P.length - 1; j++) {
    if (P[j].r === P[j + 1].r && P[j].z === P[j + 1].z) continue;
    for (let i = 0; i < segs; i++) { const a = base + j * (segs + 1) + i, b = a + segs + 1; mb.quad(a, a + 1, b + 1, b); }
  }
}
const cyl = (mb, r, z0, z1, col, segs) => lathe(mb, [[0, z0], [r, z0], 'h', [r, z1], 'h', [0, z1]], segs || 20, col);
function box(mb, x0, y0, z0, x1, y1, z1, col) {
  const F = [[[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]], [[-1, 0, 0], [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]],
    [[0, 1, 0], [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]]]];
  for (const [n, q] of F) { const k = q.map(p => mb.vert(p[0], p[1], p[2], n[0], n[1], n[2], col)); mb.quad(k[0], k[1], k[2], k[3]); }
}
function ellip(mb, cx, cy, cz, rx, ry, rz, col, colFn, su, sv) {
  su = su || 18; sv = sv || 12; const base = mb.n;
  for (let j = 0; j <= sv; j++) { const v = j / sv * Math.PI, z = Math.cos(v), sr = Math.sin(v);
    for (let i = 0; i <= su; i++) { const u = i / su * TAU, x = sr * Math.cos(u), y = sr * Math.sin(u); let nx = x / rx, ny = y / ry, nz = z / rz; const l = Math.hypot(nx, ny, nz) || 1;
      mb.vert(cx + x * rx, cy + y * ry, cz + z * rz, nx / l, ny / l, nz / l, colFn ? colFn(u, v) : col); } }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const a = base + j * (su + 1) + i; mb.quad(a, a + su + 1, a + su + 2, a + 1); }
}
function prism(mb, poly, z0, z1, col) {
  let cx = 0, cy = 0; poly.forEach(p => { cx += p[0] / poly.length; cy += p[1] / poly.length; });
  for (const [z, nz] of [[z1, 1], [z0, -1]]) { const c = mb.vert(cx, cy, z, 0, 0, nz, col); const k = poly.map(p => mb.vert(p[0], p[1], z, 0, 0, nz, col)); for (let i = 0; i < k.length; i++) mb.tri(c, k[i], k[(i + 1) % k.length]); }
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length]; let nx = q[1] - p[1], ny = -(q[0] - p[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (nx * ((p[0] + q[0]) / 2 - cx) + ny * ((p[1] + q[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    mb.quad(mb.vert(p[0], p[1], z0, nx, ny, 0, col), mb.vert(q[0], q[1], z0, nx, ny, 0, col), mb.vert(q[0], q[1], z1, nx, ny, 0, col), mb.vert(p[0], p[1], z1, nx, ny, 0, col));
  }
}
function disc(mb, R, z, segs, col) { col = col || WHITE; const c = mb.vert(0, 0, z, 0, 0, 1, col, 0.5, 0.5), b = mb.n; for (let i = 0; i <= segs; i++) { const a = i / segs * TAU; mb.vert(R * Math.cos(a), R * Math.sin(a), z, 0, 0, 1, col, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2); } for (let i = 0; i < segs; i++) mb.tri(c, b + i, b + i + 1); }
function rectTex(mb, x0, y0, x1, y1, z) { mb.quad(mb.vert(x0, y0, z, 0, 0, 1, WHITE, 0, 0), mb.vert(x1, y0, z, 0, 0, 1, WHITE, 1, 0), mb.vert(x1, y1, z, 0, 0, 1, WHITE, 1, 1), mb.vert(x0, y1, z, 0, 0, 1, WHITE, 0, 1)); }
// Rumpf als Folge von Querschnitten (Lok)
function loft(mb, S, K, sec, colFn) {
  const P = [];
  for (let i = 0; i <= S; i++) { const row = []; for (let k = 0; k < K; k++) row.push(sec(i / S, k / K * TAU)); P.push(row); }
  const base = mb.n, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (let i = 0; i <= S; i++) {
    let cx = 0, cy = 0, cz = 0; P[i].forEach(p => { cx += p[0] / K; cy += p[1] / K; cz += p[2] / K; });
    for (let k = 0; k <= K; k++) {
      const kk = k % K, p = P[i][kk], dk = sub(P[i][(kk + 1) % K], P[i][(kk + K - 1) % K]), ds = sub(P[Math.min(S, i + 1)][kk], P[Math.max(0, i - 1)][kk]);
      let n = [dk[1] * ds[2] - dk[2] * ds[1], dk[2] * ds[0] - dk[0] * ds[2], dk[0] * ds[1] - dk[1] * ds[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
      if (n[1] * (p[1] - cy) + n[2] * (p[2] - cz) < 0) n = n.map(v => -v);
      mb.vert(p[0], p[1], p[2], n[0], n[1], n[2], colFn(p, n, i / S));
    }
  }
  for (let i = 0; i < S; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k, b = a + K + 1; mb.quad(a, b, b + 1, a + 1); }
  for (const [i, nx] of [[0, -1], [S, 1]]) { let cx = 0, cy = 0, cz = 0; P[i].forEach(p => { cx += p[0] / K; cy += p[1] / K; cz += p[2] / K; }); const c = mb.vert(cx, cy, cz, nx, 0, 0, colFn([cx, cy, cz], [nx, 0, 0], i / S)); const k0 = P[i].map(p => mb.vert(p[0], p[1], p[2], nx, 0, 0, colFn(p, [nx, 0, 0], i / S))); for (let k = 0; k < K; k++) mb.tri(c, k0[k], k0[(k + 1) % K]); }
}
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// ---------------------------------------------------------------- Zutaten als einzelne 3D-Stücke
// Jedes Stück liegt um den Ursprung; die Schalen werden daraus randvoll aufgehäuft.
const PIECE = {
  kaese: { v: [['#f7cf52']], f(m, c) { box(m, -1.5, -1.0, -0.45, 1.5, 1.0, 0.45, hex(c[0])); box(m, -1.5, -1.0, 0.3, 1.5, -0.7, 0.46, hex('#e3a83a')); } },
  kartoffel: { v: [['#d9b26a'], ['#e2bf7a'], ['#cfa45c']], f(m, c) { ellip(m, 0, 0, 0, 1.35, 1.0, 0.85, hex(c[0]), null, 10, 6); } },
  pilz: { v: [['#efe4d0']], f(m, c) { ellip(m, 0, 0, 0.25, 1.05, 1.05, 0.55, hex(c[0]), null, 10, 5); m.at(M4.mul(m.m, M4.I())); cyl(m, 0.42, -0.65, 0.2, hex('#f7f1e6'), 8); } },
  gurke: { v: [['#86ad4a']], f(m, c) { lathe(m, [[0, -0.18], [0.9, -0.18], 'h', [0.9, -0.18], [0.9, 0.18], 'h', [0.9, 0.18], [0.62, 0.18], 'h', [0.62, 0.18], [0, 0.18]], 12, null, (r, z) => r > 0.7 ? hex('#4f7a26') : hex(c[0])); } },
  paprika: { v: [['#e23b2f'], ['#f2c12e'], ['#4c9a3a']], f(m, c) { box(m, -1.2, -0.32, -0.18, 1.2, 0.32, 0.18, hex(c[0])); } },
  mais: { v: [['#f4c430'], ['#f7d04a']], f(m, c) { ellip(m, 0, 0, 0, 0.55, 0.42, 0.36, hex(c[0]), null, 7, 4); } },
  zwiebel: { v: [['#f3eee2'], ['#ece4d4']], f(m, c) { ellip(m, 0, 0, 0, 0.72, 0.72, 0.66, hex(c[0]), null, 9, 6); } },
  tomate: { v: [['#e0392f'], ['#d32f27']], f(m, c) { ellip(m, 0, 0, 0, 1.0, 1.0, 0.85, hex(c[0]), null, 10, 6); ellip(m, 0, 0, 0.8, 0.28, 0.28, 0.12, hex('#3f7f2a'), null, 6, 3); } },
  gummi: { v: [['#e63946'], ['#f4a300'], ['#f9d423'], ['#2f9e5b'], ['#f1f1f1']], f(m, c) { const k = hex(c[0]); ellip(m, 0, 0.25, 0, 0.62, 0.72, 0.42, k, null, 8, 5); ellip(m, 0, -0.62, 0.05, 0.46, 0.42, 0.38, k, null, 8, 5); for (const x of [-0.32, 0.32]) ellip(m, x, -0.92, 0.25, 0.16, 0.14, 0.14, k, null, 5, 3); } },
  schoko: { v: [['#5a3420'], ['#4a2a18']], f(m, c) { box(m, -0.85, -0.85, -0.3, 0.85, 0.85, 0.3, hex(c[0])); box(m, -0.7, -0.7, 0.3, 0.7, 0.7, 0.4, hex('#6a3e26')); } },
  marsh: { v: [['#fbf7f2'], ['#f9d3df']], f(m, c) { lathe(m, [[0, -0.55], [0.8, -0.55], [0.86, -0.45], 'h', [0.86, -0.45], [0.86, 0.45], [0.8, 0.55], 'h', [0.8, 0.55], [0, 0.55]], 12, hex(c[0])); } },
  erdbeere: { v: [['#e3263a'], ['#d81f33']], f(m, c) { lathe(m, [[0, -0.95], [0.45, -0.7], [0.85, -0.05], [0.8, 0.45], 'h', [0.8, 0.45], [0, 0.6]], 10, hex(c[0])); ellip(m, 0, 0, 0.62, 0.55, 0.55, 0.12, hex('#3f8f2a'), null, 7, 3); } },
  streusel: { v: [['#e63946'], ['#f9d423'], ['#2d6cdf'], ['#2f9e5b'], ['#ffffff'], ['#f472b6']], f(m, c) { m.at(M4.mul(m.m, M4.rotY(Math.PI / 2))); cyl(m, 0.22, -0.65, 0.65, hex(c[0]), 6); } },
  keks: { v: [['#d49a52'], ['#cc9049']], f(m, c) { lathe(m, [[0, -0.22], [1.35, -0.22], [1.45, -0.1], 'h', [1.45, -0.1], [1.45, 0.1], [1.35, 0.22], 'h', [1.35, 0.22], [0, 0.22]], 14, hex(c[0])); for (const [x, y] of [[-0.5, 0.3], [0.45, -0.4], [0.2, 0.6], [-0.3, -0.6]]) ellip(m, x, y, 0.22, 0.18, 0.18, 0.09, hex('#4a2a18'), null, 5, 3); } },
  popcorn: { v: [['#fbf3dc'], ['#f7ead0']], f(m, c) { const k = hex(c[0]); ellip(m, 0, 0, 0, 0.6, 0.55, 0.5, k, null, 7, 4); ellip(m, 0.45, 0.2, 0.15, 0.42, 0.4, 0.38, k, null, 6, 4); ellip(m, -0.3, 0.4, 0.2, 0.4, 0.38, 0.36, k, null, 6, 4); ellip(m, 0.05, -0.45, 0.18, 0.38, 0.36, 0.34, hex('#f0d9a8'), null, 6, 4); } },
  banane: { v: [['#f6e7a6']], f(m, c) { lathe(m, [[0, -0.2], [0.95, -0.2], 'h', [0.95, -0.2], [0.95, 0.2], 'h', [0.95, 0.2], [0, 0.2]], 12, null, (r, z) => r > 0.85 ? hex('#efd27a') : hex(c[0])); } },
};
const pieceCache = {};
function pieceMesh(ing, vi) {
  const key = ing + vi; if (pieceCache[key]) return pieceCache[key];
  const P = PIECE[ing] || PIECE.kartoffel, m = new MB(); P.f(m, P.v[vi % P.v.length]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < m.v.length; i += 11) { x0 = Math.min(x0, m.v[i]); x1 = Math.max(x1, m.v[i]); y0 = Math.min(y0, m.v[i + 1]); y1 = Math.max(y1, m.v[i + 1]); z0 = Math.min(z0, m.v[i + 2]); z1 = Math.max(z1, m.v[i + 2]); }
  return pieceCache[key] = { m, w: x1 - x0, d: y1 - y0, h: z1 - z0 };
}
function appendT(dst, src, M) {
  const b = dst.n;
  for (let i = 0; i < src.v.length; i += 11) {
    const v = src.v, p = M4.pt(M, v[i], v[i + 1], v[i + 2]), d = M4.dir(M, v[i + 3], v[i + 4], v[i + 5]);
    dst.v.push(p[0], p[1], p[2], d[0], d[1], d[2], v[i + 6], v[i + 7], v[i + 8], 0, 0);
  }
  for (const k of src.i) dst.i.push(b + k);
}
// Haufen aus Stücken: rad(z) = Innenradius der Schale, zb = Boden, zTop = Füllhöhe am Rand, heap = Kuppe
function pileMB(dst, base, ing, rad, zb, zTop, heap, seed) {
  const rnd = mulberry32(seed | 0), P = PIECE[ing] || PIECE.kartoffel, nv = P.v.length;
  const s0 = pieceMesh(ing, 0), foot = Math.max(0.5, Math.sqrt(s0.w * s0.d) * 0.78), th = Math.max(0.35, Math.min(s0.h, s0.w, s0.d));
  const R0 = rad(zTop), surf = r => zTop + heap * (1 - Math.min(1, (r / R0) ** 2));
  let count = 0;
  for (let L = 0; L < 3 && count < 700; L++) {
    const dz = L * th * 0.85;
    for (let gx = -R0; gx <= R0; gx += foot) for (let gy = -R0; gy <= R0; gy += foot * 0.87) {
      const x = gx + (rnd() - 0.5) * foot * 0.9 + (L % 2) * foot * 0.5, y = gy + (rnd() - 0.5) * foot * 0.9, r = Math.hypot(x, y);
      const z = surf(r) - dz - th * 0.25 + (rnd() - 0.5) * th * 0.3;
      if (z < zb + th * 0.4) continue;
      const lim = rad(Math.min(z, zTop)) - foot * 0.45; if (r > lim) continue;
      const M = M4.mul(base, M4.mul(M4.trs(x, y, z, rnd() * TAU), M4.mul(M4.rotX((rnd() - 0.5) * 0.9), M4.rotY((rnd() - 0.5) * 0.9))));
      const pm = pieceMesh(ing, Math.floor(rnd() * nv)).m; if (dst.n + pm.n > 65000) return count;
      appendT(dst, pm, M); count++;
    }
  }
  return count;
}

function initGL() {
  const c3 = $('cv3');
  let gl = null;
  try { gl = c3.getContext('webgl', { antialias: true, alpha: false }) || c3.getContext('experimental-webgl', { antialias: true, alpha: false }); } catch (e) { gl = null; }
  if (!gl) return null;
  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;attribute vec2 aT;
uniform mat4 uM;uniform mat4 uVP;uniform mat4 uL;uniform mat3 uNM;
varying vec3 vN;varying vec3 vC;varying vec3 vW;varying vec2 vT;varying vec4 vL;
void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=uNM*aN;vC=aC;vT=aT;vL=uL*w;gl_Position=uVP*w;}`;
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;uniform sampler2D uSh;
uniform float uUseTex,uSpec,uShine,uAlpha,uEmis,uShOn,uTexel;uniform vec3 uTint,uLd,uEye;
varying vec3 vN;varying vec3 vC;varying vec3 vW;varying vec2 vT;varying vec4 vL;
float up(vec4 c){return dot(c,vec4(1.0,1.0/255.0,1.0/65025.0,1.0/16581375.0));}
float tap(vec2 uv,float z){return up(texture2D(uSh,uv))<z?0.0:1.0;}
void main(){
vec4 b=vec4(vC*uTint,1.0);
if(uUseTex>0.5){vec4 t=texture2D(uTex,vT);b=vec4(t.rgb*uTint*vC,t.a);}
if(b.a<0.04)discard;
vec3 n=normalize(vN);float nl=dot(n,uLd);float sh=1.0;
if(uShOn>0.5){vec3 p=vL.xyz/vL.w*0.5+0.5;
 if(p.x>0.0&&p.x<1.0&&p.y>0.0&&p.y<1.0){float z=p.z-(0.0006+0.0016*(1.0-clamp(nl,0.0,1.0)));float o=uTexel*1.25;
 sh=(tap(p.xy+vec2(-o,-o),z)+tap(p.xy+vec2(o,-o),z)+tap(p.xy+vec2(-o,o),z)+tap(p.xy+vec2(o,o),z)+tap(p.xy,z)*2.0)/6.0;}}
float d=max(nl,0.0)*sh;vec3 v=normalize(uEye-vW);vec3 h=normalize(uLd+v);
float s=pow(max(dot(n,h),0.0),uShine)*uSpec*(0.25+0.75*sh);
float sky=0.5+0.5*n.z;
vec3 col=b.rgb*(0.34+0.16*sky+0.58*d)+vec3(s);
col=mix(col,b.rgb,uEmis);
gl_FragColor=vec4(col,b.a*uAlpha);}`;
  const DVS = `attribute vec3 aP;uniform mat4 uM;uniform mat4 uL;varying float vZ;void main(){vec4 p=uL*uM*vec4(aP,1.0);vZ=p.z*0.5+0.5;gl_Position=p;}`;
  const DFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying float vZ;void main(){vec4 e=fract(vec4(1.0,255.0,65025.0,16581375.0)*vZ);e-=e.yzww*vec4(1.0/255.0,1.0/255.0,1.0/255.0,0.0);gl_FragColor=e;}`;
  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    ['aP', 'aN', 'aC', 'aT'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  let P, D;
  try { P = prog(VS, FS); D = prog(DVS, DFS); } catch (e) { console.warn('WebGL-Shader:', e); return null; }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);

  function upload(mb) {
    if (!mb.i.length) return null;
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb.v), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mb.i), gl.STATIC_DRAW);
    return { vb, ib, n: mb.i.length };
  }
  function freeMesh(m) { if (m) { gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } }
  // Mehrere Objekte in einen Puffer, automatisch geteilt unter 65 536 Ecken
  class Batch { constructor() { this.list = []; this.cur = new MB(); } get() { if (this.cur.n > 52000) { this.list.push(this.cur); this.cur = new MB(); } return this.cur; } done() { this.list.push(this.cur); return this.list.map(upload).filter(Boolean); } }

  function tex(canvas, t, repeat) {
    t = t || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  // Textur aus einer 2D-Zeichnung: size Pixel decken [-R,R]² in cm ab
  function drawTex(size, R, fn, t) { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.setTransform(size / (2 * R), 0, 0, size / (2 * R), size / 2, size / 2); SPX = 0; fn(g); return tex(c, t); }

  // Schattenkarte
  const smSize = Math.min(maxTex, innerWidth * innerHeight > 900000 ? 2048 : 1536);
  const smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, smSize, smSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const smFb = gl.createFramebuffer(), smRb = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, smRb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, smSize, smSize);
  gl.bindFramebuffer(gl.FRAMEBUFFER, smFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, smTex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, smRb);
  const smOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const LD = (() => { const v = [-0.5, 0.42, 1.0], l = Math.hypot(...v); return v.map(x => x / l); })();
  const LVP = M4.mul(M4.ortho(-185, 185, -185, 185, 100, 1100), M4.look(LD.map(x => x * 600), [0, 0, -20], [0, 1, 0]));

  // ---------------- Kamera
  const CAM = { pitch: 0.98, yaw: 0.3, dist: 340, target: [0, 4, 0] };
  function camFor(rot) {
    const th = rot ? CAM.yaw + Math.PI / 2 : CAM.yaw, cp = Math.cos(CAM.pitch);
    const t = rot ? [CAM.target[1] * 0, 0, CAM.target[2]] : CAM.target;
    const e = [t[0] + Math.sin(th) * cp * CAM.dist, t[1] + Math.cos(th) * cp * CAM.dist, t[2] + Math.sin(CAM.pitch) * CAM.dist];
    return { e, V: M4.look(e, t, [0, 0, 1]) };
  }
  // Bildausschnitt: alles, was auf dem Tisch steht (plus etwas Rand); Tischkante und Beine dürfen angeschnitten sein
  const bb = [{ w: 1, h: 1, cx: 0, cy: 0 }, { w: 1, h: 1, cx: 0, cy: 0 }];
  function computeBB() {
    const pts = [], M = 7;
    if (world) {
      for (const o of world.objs) if (o.r) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; pts.push([o.x + Math.cos(a) * (o.r + M), o.y + Math.sin(a) * (o.r + M), 0]); pts.push([o.x, o.y, (o.h3 || 4) + 2]); }
      const T = world.T; for (let i = 0; i < T.N; i += 6) for (const d of [-OVER - M, OVER + M]) pts.push([T.X[i] - Math.sin(T.A[i]) * d, T.Y[i] + Math.cos(T.A[i]) * d, 0]);
    } else for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push([sx * TW / 2, sy * TH / 2, 0]);
    for (const rot of [0, 1]) {
      const { V } = camFor(rot); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, y, z] of pts) {
        const cx = clamp(x, -TW / 2, TW / 2), cy = clamp(y, -TH / 2, TH / 2), p = M4.pt(V, cx, cy, z), Z = -p[2], nx = p[0] / Z, ny = -p[1] / Z;
        x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
      }
      bb[rot] = { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    }
  }
  computeBB();
  let V = null, VP = null, EYE = null, Pm = null;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c3.width = Math.round(view.W * dpr); c3.height = Math.round(view.H * dpr);
    c3.style.width = view.W + 'px'; c3.style.height = view.H + 'px';
    const c = camFor(view.rot), b = bb[view.rot], k = view.sc, W = view.W, H = view.H, n = 40, f = 1600;
    V = c.V; EYE = c.e;
    Pm = [2 * k / W, 0, 0, 0, 0, 2 * k / H, 0, 0,
      -(2 * view.ox / W - 2 * k * b.cx / W - 1), -(1 - 2 * view.oy / H + 2 * k * b.cy / H), (f + n) / (n - f), -1,
      0, 0, 2 * f * n / (n - f), 0];
    VP = M4.mul(Pm, V);
    view.pxcm = k / CAM.dist;
  }
  function project(x, y, z) { const p = M4.pt(VP, x, y, z); return { x: (p[0] / p[3] * 0.5 + 0.5) * view.W, y: (0.5 - p[1] / p[3] * 0.5) * view.H }; }

  // ---------------- Zeichnen
  function bindMesh(m, depthOnly) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
    if (!depthOnly) { gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 44, 24); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 44, 36); }
  }
  const I4 = M4.I(), I3 = M4.nm(I4);
  let pass = 'main';
  function draw(m, o) {
    if (!m) return; o = o || {};
    if (pass === 'depth') { if (o.cast === false) return; gl.uniformMatrix4fv(D.u.uM, false, o.M || I4); bindMesh(m, true); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); return; }
    if (pass === 'opaque' && o.alpha != null && o.alpha < 1) return;
    if (pass === 'blend' && !(o.alpha != null && o.alpha < 1)) return;
    const u = P.u, M = o.M || I4;
    gl.uniformMatrix4fv(u.uM, false, M); gl.uniformMatrix3fv(u.uNM, false, o.M ? M4.nm(M) : I3);
    gl.uniform1f(u.uSpec, o.spec != null ? o.spec : 0.08); gl.uniform1f(u.uShine, o.shine || 10);
    gl.uniform1f(u.uAlpha, o.alpha != null ? o.alpha : 1); gl.uniform1f(u.uEmis, o.emis || 0);
    gl.uniform3fv(u.uTint, o.tint || WHITE); gl.uniform1f(u.uShOn, o.noShadow ? 0 : (smOk ? 1 : 0));
    if (o.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.uniform1f(u.uUseTex, 1); } else gl.uniform1f(u.uUseTex, 0);
    bindMesh(m); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  }

  // ---------------- gemeinsame Bauteile
  const unit = {};
  { const q = new MB(); q.quad(q.vert(-0.5, -0.5, 0, 0, 0, 1, WHITE), q.vert(0.5, -0.5, 0, 0, 0, 1, WHITE), q.vert(0.5, 0.5, 0, 0, 0, 1, WHITE), q.vert(-0.5, 0.5, 0, 0, 0, 1, WHITE)); unit.quad = upload(q); }
  { const q = new MB(); for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, b = (i + 1) / 48 * TAU; const k = [[0.86, a], [1, a], [1, b], [0.86, b]].map(([r, t]) => q.vert(r * Math.cos(t), r * Math.sin(t), 0, 0, 0, 1, WHITE)); q.quad(...k); } unit.ring = upload(q); }
  { const q = new MB(); box(q, -0.5, -0.5, 0, 0.5, 0.5, 1, WHITE); unit.box = upload(q); }
  { const q = new MB(); ellip(q, 0, 0, 0, 1, 1, 1, WHITE, null, 12, 8); unit.ball = upload(q); }
  { const q = new MB(); disc(q, 1, 0, 32); unit.disc = upload(q); }

  // Lok-Teile (lokal: x nach vorne, z nach oben, z = 0 Schienenoberkante)
  const train3 = {};
  {
    const WHITEB = hex('#f4f4f1'), RED = hex('#d62839'), DARK = hex('#23272f'), UNDER = hex('#3a3d44');
    const cab = new MB();
    const zb = 0.7;
    const roof = x => x < 0.8 ? 4.5 : 0.7 + 3.8 * (1 - 0.78 * Math.pow((x - 0.8) / 4.8, 1.7));
    const half = x => x < 1.0 ? 2.3 : 2.3 * Math.sqrt(Math.max(0.004, 1 - Math.pow((x - 1.0) / 4.62, 2.4)));
    loft(cab, 26, 24, (t, a) => { const x = -5.5 + t * 11.1, w = half(x), zt = roof(x), zm = (zt + zb) / 2, hh = (zt - zb) / 2; return [x, w * sp(Math.cos(a), 0.45), zm + hh * sp(Math.sin(a), a > Math.PI ? 0.3 : 0.55)]; },
      (p, n) => { const x = p[0], z = p[2], zt = roof(x); if (n[2] < -0.5) return UNDER; if (x > 1.9 && x < 5.0 && z > zb + (zt - zb) * 0.5 && (n[0] > 0.12 || n[2] > 0.5)) return DARK; if (z > zb + 0.25 && z < zb + 0.95 && Math.abs(n[1]) > 0.45) return RED; return WHITEB; });
    const blk = hex('#1c1c1c');
    for (const wx of [-3.6, -0.6]) for (const wy of [-2.05, 2.05]) { cab.at(M4.mul(M4.trs(wx, wy, 0.85), M4.rotX(Math.PI / 2))); cyl(cab, 0.85, -0.3, 0.3, blk, 14); }
    cab.at(M4.I()); box(cab, -5.4, -1.6, 0.2, 2.6, 1.6, 0.75, UNDER);
    train3.cab = upload(cab);
    const mid = new MB();
    loft(mid, 6, 24, (t, a) => { const x = -4.5 + t * 9; return [x, 2.4 * sp(Math.cos(a), 0.3), 2.6 + 1.9 * sp(Math.sin(a), 0.3)]; }, (p, n) => n[2] < -0.5 ? UNDER : hex('#efefeb'));
    box(mid, 0.4, 2.35, 2.2, 1.6, 2.45, 2.7, hex('#555'));
    train3.mid = upload(mid);
    const lamp = new MB(); for (const y of [-0.75, 0.75]) ellip(lamp, 0, y, 0, 0.32, 0.32, 0.32, WHITE, null, 10, 6); train3.lamp = upload(lamp);
    // Schalen-Wagen (nach Foto): offener Ring + zwei Arme mit runden Ösen
    const base = new MB(), W = hex('#f5f5f2');
    lathe(base, [[RING_RI, RING_Z0], [RING_RO - 0.1, RING_Z0], [RING_RO, RING_Z0 + 0.1], 'h', [RING_RO, RING_Z0 + 0.1], [RING_RO, RING_Z1 - 0.1], [RING_RO - 0.1, RING_Z1], 'h', [RING_RO - 0.1, RING_Z1], [RING_RI + 0.1, RING_Z1], [RING_RI, RING_Z1 - 0.15], 'h', [RING_RI, RING_Z1 - 0.15], [RING_RI, RING_Z0]], 56, W);
    for (const sg of [-1, 1]) {
      // Arm: verjüngt sich vom Ring zur Öse
      prism(base, [[sg * (RING_RO - 0.4), -1.7], [sg * (LUG - 0.2), -1.05], [sg * (LUG - 0.2), 1.05], [sg * (RING_RO - 0.4), 1.7]], 1.35, 2.25, W);
      base.at(M4.trs(sg * LUG, 0, 0)); cyl(base, 1.1, 1.35, 2.25, W, 18); base.at(M4.I());
    }
    train3.base = upload(base);
    const nut = new MB(), SIL = hex('#d5d9de');
    for (const x of [-LUG, LUG]) { nut.at(M4.trs(x, 0, 2.25)); lathe(nut, [[0, 0], [0.75, 0], 'h', [0.75, 0], [0.75, 0.08], 'h', [0.75, 0.08], [0, 0.08]], 14, SIL); lathe(nut, [[0, 0.08], [0.55, 0.08], 'h', [0.55, 0.08], [0.55, 0.45], 'h', [0.55, 0.45], [0, 0.45]], 6, SIL); lathe(nut, [[0.45, 0.45], [0.44, 0.7], [0.3, 0.92], [0, 1.0]], 12, SIL); }
    train3.nut = upload(nut);
    // Gleitklotz auf der Schiene (trägt zwei Ösen)
    const gb = new MB(); prism(gb, (() => { const q = []; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + k / 8 * Math.PI; q.push([2.1 + Math.cos(a) * 1.3, Math.sin(a) * 1.3]); } for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 + k / 8 * Math.PI; q.push([-2.1 + Math.cos(a) * 1.3, Math.sin(a) * 1.3]); } return q; })(), 0, 1.35, W);
    train3.block = upload(gb);
    // Kupplung Lok–Wagen (nach Foto): schwarze Magnetkupplung der Lok, weißes Kupplungsklötzchen mit Schraube
    const ax = (mb, x0, x1, r, col, seg) => { mb.at(M4.mul(M4.trs(x0, 0, 0), M4.rotY(Math.PI / 2))); cyl(mb, r, 0, x1 - x0, col, seg || 14); mb.at(M4.I()); };
    const mag = new MB(), BLK = hex('#1c1c1f');
    mag.at(M4.trs(0, 0, 0.9)); ax(mag, -0.55, 0, 0.22, BLK, 8); mag.at(M4.I());
    ellip(mag, -0.65, 0, 0.9, 0.32, 0.32, 0.32, hex('#b9bec5'), null, 10, 6);
    { const m0 = M4.trs(0, 0, 0.9); mag.at(M4.mul(m0, M4.mul(M4.trs(-1.5, 0, 0), M4.rotY(Math.PI / 2)))); cyl(mag, 0.6, 0, 0.6, BLK, 18); mag.at(M4.I()); }
    train3.mag = upload(mag);
    const cpl = new MB();
    box(cpl, -0.6, -0.55, 0.35, 0.6, -0.12, 1.45, W); box(cpl, -0.6, 0.12, 0.35, 0.6, 0.55, 1.45, W); box(cpl, -0.6, -0.12, 0.35, -0.1, 0.12, 1.45, W);
    { mag.at(M4.I()); const m = M4.mul(M4.trs(-1.05, 0, 0.9), M4.rotY(Math.PI / 2)); cpl.at(m); cyl(cpl, 0.14, 0, 0.45, hex('#c9ced6'), 8); cpl.at(M4.I()); }
    train3.cpl = upload(cpl);
    const bowl = new MB();
    // Halbkugel mit kleinem flachem Boden, Rand mit Wulst
    { const P = [[0, BOWL_ZB], [1.8, BOWL_ZB], 'h'];
      const a0 = Math.acos((BOWL_ZC - BOWL_ZB) / BOWL_RO);
      for (let i = 0; i <= 12; i++) { const a = a0 + (Math.PI / 2 - a0) * i / 12; P.push([BOWL_RO * Math.sin(a), BOWL_ZC - BOWL_RO * Math.cos(a)]); }
      P.push('h', [BOWL_RO + 0.2, BOWL_ZC + 0.1], [BOWL_RO + 0.12, BOWL_ZC + 0.26], [BOWL_RI, BOWL_ZC + 0.12], 'h');
      const a1 = Math.acos((BOWL_ZC - BOWL_ZBI) / BOWL_RI);
      for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 - (Math.PI / 2 - a1) * i / 12; P.push([BOWL_RI * Math.sin(a), BOWL_ZC - BOWL_RI * Math.cos(a)]); }
      P.push('h', [0, BOWL_ZBI]);
      lathe(bowl, P, 44, hex('#c3c8ce')); }
    train3.bowl = upload(bowl);
    const cDisc = new MB(); disc(cDisc, 1, 0, 32); train3.cdisc = upload(cDisc);
  }
  const bowlInner = z => Math.sqrt(Math.max(0.5, BOWL_RI * BOWL_RI - (BOWL_ZC - Math.min(BOWL_ZC, z)) ** 2));

  // Fußboden-Textur (kachelbar)
  const floorTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), s = 512 / 104, r = mulberry32(42);
    g.setTransform(s, 0, 0, s, 0, 0);
    for (let row = 0; row < 8; row++) { let x = -r() * 60; while (x < 104) { const l = 40 + r() * 50, h = r(); for (const dx of [0, 104, -104]) { g.fillStyle = `hsl(${30 + h * 6},${40 + h * 10}%,${50 + h * 9}%)`; g.fillRect(x + dx, row * 13, l - 0.4, 12.6); g.fillStyle = 'rgba(90,50,20,.08)'; g.fillRect(x + dx, row * 13 + 3 + h * 6, l - 0.4, 0.3); } x += l; } }
    return tex(c, null, true);
  })();

  // ---------------- Szene pro Tisch
  let S = null;
  function freeScene() {
    if (!S) return;
    S.bowlTex.forEach(b => freeMesh(b.pile));
    S.meshes.forEach(d => freeMesh(d.m));
    S.textures.forEach(t => gl.deleteTexture(t));
    S = null;
  }
  function build() {
    freeScene();
    const Wd = world, T = Wd.T, meshes = [], textures = [], dyn = { plates: [], conts: [] };
    const add = (mb, o) => { const m = upload(mb); if (m) meshes.push(Object.assign({ m }, o)); return m; };
    const T2 = (size, R, fn) => { const t = drawTex(size, R, fn); textures.push(t); return t; };
    // Boden, Tisch
    { const f = new MB(); f.quad(f.vert(-700, -700, FLOOR_Z, 0, 0, 1, WHITE, -700 / 104, -700 / 104), f.vert(700, -700, FLOOR_Z, 0, 0, 1, WHITE, 700 / 104, -700 / 104), f.vert(700, 700, FLOOR_Z, 0, 0, 1, WHITE, 700 / 104, 700 / 104), f.vert(-700, 700, FLOOR_Z, 0, 0, 1, WHITE, -700 / 104, 700 / 104)); add(f, { tex: floorTex, spec: 0.12, shine: 20 }); }
    const gsz = Math.min(2048, maxTex), gc = document.createElement('canvas'); gc.width = gc.height = gsz;
    { const g = gc.getContext('2d'); g.setTransform(gsz / TW, 0, 0, gsz / TH, gsz / 2, gsz / 2); SPX = 0;
      g.fillStyle = '#f5f3ee'; g.fillRect(-TW, -TH, 2 * TW, 2 * TH); drawTable(g, Wd);
      for (const o of Wd.objs) if (o.k === 'napkin') drawObj(g, o);
      if (Wd.cable) drawCable(g, Wd.cable);
      drawTrack(g, T); }
    const gtex = tex(gc); textures.push(gtex);
    const guv = (x, y) => [x / TW + 0.5, y / TH + 0.5];
    { const t = new MB(); const q = [[-TW / 2, -TH / 2], [TW / 2, -TH / 2], [TW / 2, TH / 2], [-TW / 2, TH / 2]].map(([x, y]) => t.vert(x, y, 0, 0, 0, 1, WHITE, ...guv(x, y))); t.quad(...q); add(t, { tex: gtex, spec: 0.1, shine: 16 }); }
    // Schienen: Oberseite mit Tischtextur, Seiten in Buchenholz
    { const top = new MB(), side = new MB(), WOOD = hex('#c79a62');
      for (let i = 0; i <= T.N; i++) { const k = i % T.N, a = T.A[k], nx = -Math.sin(a), ny = Math.cos(a), x = T.X[k], y = T.Y[k];
        for (const o of [-2.2, 2.2]) top.vert(x + nx * o, y + ny * o, TRACK_H, 0, 0, 1, WHITE, ...guv(x + nx * o, y + ny * o));
        for (const o of [-2.2, 2.2]) { const sg = Math.sign(o); side.vert(x + nx * o, y + ny * o, 0, nx * sg, ny * sg, 0, WOOD); side.vert(x + nx * o, y + ny * o, TRACK_H, nx * sg, ny * sg, 0.3, WOOD); } }
      for (let i = 0; i < T.N; i++) { const a = i * 2; top.quad(a, a + 2, a + 3, a + 1); const b = i * 4; side.quad(b, b + 4, b + 5, b + 1); side.quad(b + 2, b + 6, b + 7, b + 3); }
      add(top, { tex: gtex, spec: 0.15, shine: 16 }); add(side, { spec: 0.1 }); }
    // Tischkante und Beine
    { const b = new MB(), TC = hex('#ebe8e1'); box(b, -TW / 2, -TH / 2, -3.5, TW / 2, TH / 2, -0.02, TC);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) box(b, sx * (TW / 2 - 4) - 3, sy * (TH / 2 - 4) - 3, FLOOR_Z, sx * (TW / 2 - 4) + 3, sy * (TH / 2 - 4) + 3, -3.5, hex('#dedad2'));
      add(b, { spec: 0.15, shine: 20 }); }
    // Objekte
    const mats = { matte: new Batch(), satin: new Batch(), metal: new Batch(), glass: new Batch(), water: new Batch() };
    for (const o of Wd.objs) buildObj(o, mats, add, T2, dyn);
    const mo = { matte: { spec: 0.06, shine: 8 }, satin: { spec: 0.35, shine: 28 }, metal: { spec: 0.9, shine: 60 }, glass: { spec: 1.0, shine: 90, alpha: 0.28, cast: false }, water: { spec: 0.6, shine: 60, alpha: 0.3, cast: false } };
    for (const k in mats) mats[k].done().forEach(m => meshes.push(Object.assign({ m }, mo[k])));
    // Inhalte der Schalen des Zugs
    const bowlTex = train.bowls.map(() => ({ t: null, key: '', pile: null, pkey: '' }));
    S = { meshes, textures, dyn, bowlTex };
    computeBB();
  }
  function contentTex(slot, size, R, key, fn) { if (slot.key === key && slot.t) return slot.t; slot.t = drawTex(size, R, fn, slot.t); slot.key = key; return slot.t; }

  function buildObj(o, mats, add, T2, dyn) {
    const at = (mb, x, y, z, r) => mb.at(M4.trs(o.x + (x || 0), o.y + (y || 0), z || 0, (o.rot || 0) + (r || 0)));
    const atw = (mb, x, y, z, r) => mb.at(M4.mul(M4.trs(o.x, o.y, 0, o.rot || 0), M4.trs(x || 0, y || 0, z || 0, r || 0)));
    const C = hex;
    switch (o.k) {
      case 'raclette': {
        let m = at(mats.matte.get()); lathe(m, [[0, 0], [16.5, 0], 'h', [16.5, 0], [17.3, 0.8], [17.3, 3.6], 'h', [17.3, 3.6], [0, 3.6]], 40, C('#1b1b1e'));
        m = at(mats.metal.get()); lathe(m, [[0, 3.6], [21.2, 3.6], 'h', [21.2, 3.6], [21.4, 4.1], 'h', [21.4, 4.1], [0, 4.1]], 48, C('#b9bcc2'));
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; m = mats.matte.get(); m.at(M4.mul(M4.trs(o.x, o.y, 0, (o.rot || 0) + a), M4.I())); prism(m, [[9, -2.6], [21.5, -3.9], [22.6, 0], [21.5, 3.9], [9, 2.6]], 4.1, 5.0, C('#26262a')); box(m, 21.5, -1, 4.5, 23.4, 1, 5.1, C('#141416')); }
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.6; m = at(mats.metal.get(), Math.cos(a + o.rot) * 14, Math.sin(a + o.rot) * 14); cyl(m, 0.6, 4.1, 8.8, C('#8b8f96'), 10); }
        m = at(mats.satin.get()); lathe(m, [[0, 8.8], [18.6, 8.8], 'h', [18.6, 8.8], [19.2, 9.4], [19.2, 10.5], 'h', [19.2, 10.5], [18.5, 10.8], 'h', [18.5, 10.8], [0, 10.8]], 48, C('#2a2a2e'));
        const t = T2(512, 18.5, g => { const gr = g.createRadialGradient(-6, -6, 2, 0, 0, 19); gr.addColorStop(0, '#4a4a50'); gr.addColorStop(1, '#232327'); circ(g, 0, 0, 18.5); fillC(g, gr);
          g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.55; g.lineCap = 'round';
          for (let i = 0; i < 26; i++) { g.save(); g.rotate(i / 26 * TAU); g.beginPath(); g.moveTo(5.6, 0); for (let r = 5.6; r < 17.4; r += 0.5) g.lineTo(r, Math.sin(r * 0.55) * 1.1); g.stroke(); g.restore(); }
          g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 0.25; for (let i = 0; i < 26; i++) { g.save(); g.rotate(i / 26 * TAU + 0.03); g.beginPath(); g.moveTo(5.6, 0.3); for (let r = 5.6; r < 17.4; r += 0.5) g.lineTo(r, Math.sin(r * 0.55) * 1.1 + 0.3); g.stroke(); g.restore(); }
          circ(g, 0, 0, 5); fillC(g, '#2f2f34'); });
        const d = new MB(); at(d); disc(d, 18.5, 10.81, 48); add(d, { tex: t, spec: 0.35, shine: 30 });
        o.h3 = 11; break;
      }
      case 'castle': {
        const cols = ['#e63946', '#2d6cdf', '#f4a300', '#2f9e5b', '#9b5de5'].map(C);
        let m = at(mats.satin.get()); box(m, -17, -17, 0, 17, 17, 1.4, C('#e9cf9e'));
        m = at(mats.satin.get());
        box(m, -12, -17, 1.4, 12, -13, 8, cols[4]); box(m, -12, 13, 1.4, 12, 17, 8, cols[0]); box(m, -17, -12, 1.4, -13, 12, 8, cols[1]); box(m, 13, -12, 1.4, 17, 12, 8, cols[2]);
        for (const [x, y, c] of [[-12, -14.9, 0], [-4, -14.9, 2], [4, -14.9, 3], [12, -14.9, 1]]) box(m, x - 1.5, y - 2, 8, x + 1.5, y + 2, 10, cols[c]);
        for (const [x, y, c, r] of [[-13.5, -13.5, 3, 0], [13.5, -13.5, 0, 1], [-13.5, 13.5, 4, 2], [13.5, 13.5, 2, 3]]) { at(m, Math.cos(o.rot) * x - Math.sin(o.rot) * y, Math.sin(o.rot) * x + Math.cos(o.rot) * y); cyl(m, 4, 1.4, 13, cols[c], 20); lathe(m, [[0, 13], [4.8, 13], 'h', [4.8, 13], [0, 19.5]], 20, cols[(c + 2) % 5]); }
        at(m); box(m, -5.5, -5.5, 1.4, 5.5, 5.5, 11, C('#f4a300')); lathe(m, [[0, 11], [7.6, 11], 'h', [7.6, 11], [0, 17]], 4, C('#e63946'), null, Math.PI / 4);
        cyl(m, 0.35, 17, 23, C('#6b4a2b'), 8); box(m, 0.3, -0.1, 20.5, 4, 0.1, 22.8, C('#e63946'));
        o.h3 = 20; break;
      }
      case 'plate': {
        const m = at(mats.satin.get()); lathe(m, [[0, 0], [6.5, 0], 'h', [6.5, 0], [7.2, 0.3], [7.6, 0.9], [10, 1.5], [11, 2.0], 'h', [11, 2.0], [10.7, 2.25], [9.6, 1.85], [7.7, 1.12], 'h', [7.7, 1.12], [0, 1.12]], 44, C('#efe9dc'));
        const d = new MB(); at(d); disc(d, 7.7, 1.13, 40);
        const slot = { t: null, key: '' }; const md = upload(d);
        dyn.plates.push({ o, m: md, slot }); o.h3 = 2; break;
      }
      case 'pan': {
        let m = at(mats.matte.get()); box(m, -8, -6, 0, 4, 6, 0.4, C('#b8895a'));
        m = at(mats.satin.get()); prism(m, [[-7, -4.6], [-7, 4.6], [1.5, 3.2], [2.8, 0], [1.5, -3.2]], 0.4, 1.5, C('#26262a')); box(m, 2.4, -0.9, 0.9, 8.9, 0.9, 1.5, C('#141416'));
        m = atw(mats.matte.get(), 0, 0, 0, 0.25); box(m, -5, -1, 1.5, 1, 1.2, 1.8, C('#d9b07c')); box(m, 0.6, -0.45, 1.55, 7, 0.45, 1.85, C('#cfa36e'));
        o.h3 = 2; break;
      }
      case 'glass': {
        const g = at(mats.glass.get()); lathe(g, [[0, 0], [4.0, 0], 'h', [4.0, 0], [4.25, 11], 'h', [4.25, 11], [3.9, 11], 'h', [3.9, 11], [3.7, 0.9], 'h', [3.7, 0.9], [0, 0.9]], 8, C('#e8f2f8'));
        const w = at(mats.water.get()); lathe(w, [[0, 0.9], [3.66, 0.9], 'h', [3.66, 0.9], [3.82, 7.6], 'h', [3.82, 7.6], [0, 7.6]], 16, C('#bfe0f0'));
        o.h3 = 11; break;
      }
      case 'carafe': {
        const g = at(mats.glass.get()); lathe(g, [[0, 0], [5.6, 0], 'h', [5.6, 0], [5.8, 8], [4.5, 13], [2.4, 16], [2.6, 19], 'h', [2.6, 19], [2.2, 19], 'h', [2.2, 19], [2.0, 16], [4.1, 13], [5.3, 8], [5.1, 0.6], 'h', [5.1, 0.6], [0, 0.6]], 24, C('#e8f2f8'));
        const w = at(mats.water.get()); lathe(w, [[0, 0.6], [5.05, 0.6], [5.25, 8], [4.6, 10], 'h', [4.6, 10], [0, 10]], 24, C('#bfe0f0'));
        o.h3 = 19; break;
      }
      case 'mill': {
        for (const [x, c] of [[-1.6, '#f4f2ee'], [1.6, '#2c2c30']]) { const m = atw(mats.satin.get(), x, 0, 0); lathe(m, [[0, 0], [1.4, 0], 'h', [1.4, 0], [1.45, 4.5], [1.2, 5.5], [0.5, 5.9], [0, 5.95]], 18, C(c)); }
        o.h3 = 6; break;
      }
      case 'board': {
        const m = at(mats.matte.get()); box(m, -8.5, -5.2, 0, 8.5, 5.2, 1.5, C('#c08a50'));
        const t = T2(256, 8.5, g => { const oo = Object.assign({}, o, { x: 0, y: 0, rot: 0 }); drawObj(g, oo); });
        const d = new MB(); at(d); rectTex(d, -8.5, -8.5, 8.5, 8.5, 1.51); add(d, { tex: t, spec: 0.1, alphaTest: true, cast: false });
        o.h3 = 2; break;
      }
      case 'cbowl': {
        const m = at(mats.satin.get()); lathe(m, [[0, 0], [3.2, 0], 'h', [3.2, 0], [3.4, 0.5], [5.6, 2.3], [o.r, 4.3], 'h', [o.r, 4.3], [o.r - 0.3, 4.5], 'h', [o.r - 0.4, 4.4], [5.3, 2.6], [3.0, 0.8], 'h', [3.0, 0.8], [0, 0.8]], 36, C(o.col));
        // randvoll mit einzelnen Stücken, leicht gehäuft
        const rad = z => z <= 0.8 ? 3.0 : z <= 2.6 ? 3.0 + 2.3 * (z - 0.8) / 1.8 : 5.3 + 0.8 * Math.min(1, (z - 2.6) / 1.8);
        const pm = new MB(); pileMB(pm, M4.trs(o.x, o.y, 0, o.rot || 0), o.ing, rad, 0.8, 4.3, 1.6, Math.round(o.x * 7 + o.y * 13)); add(pm, { spec: 0.18, shine: 18 });
        o.h3 = 5.6; break;
      }
      case 'pot': {
        const m = at(mats.satin.get()); lathe(m, [[0, 0], [4, 0], 'h', [4, 0], [4.3, 0.6], [6.6, 3], [o.r, 5], 'h', [o.r, 5], [o.r - 0.35, 5.2], 'h', [o.r - 0.5, 5.1], [6.2, 3.2], [3.8, 0.8], 'h', [3.8, 0.8], [0, 0.8]], 36, C('#f4f1ea'));
        const lc = at(mats.satin.get()); disc(lc, 6.42, 4.75, 40, C(ING[o.ing].liquid));
        const h = atw(mats.metal.get(), 0, 0, 0); box(h, 1.5, -0.45, 5.0, 10.5, 0.45, 5.4, C('#cfd3da')); ellip(h, 1.2, 0, 4.6, 2, 2, 0.6, C('#cfd3da'));
        o.h3 = 5; break;
      }
      case 'cup': {
        const m = at(mats.satin.get()); lathe(m, [[0, 0], [2.8, 0], 'h', [2.8, 0], [3.5, 7], 'h', [3.5, 7], [3.1, 7], 'h', [3.1, 7], [2.5, 0.6], 'h', [2.5, 0.6], [0, 0.6]], 24, C(o.c));
        box(m, 3.1, -0.4, 2, 4.8, 0.4, 5.5, C(o.c));
        const j = at(mats.satin.get()); cyl(j, 3.0, 0.6, 5.2, C('#ffe9a8'), 20);
        o.h3 = 7; break;
      }
      case 'ball': {
        const m = at(mats.satin.get()); const cols = ['#e63946', '#ffffff', '#2d6cdf', '#ffffff', '#f4a300', '#ffffff'].map(C);
        ellip(m, 0, 0, 4.4, 4.4, 4.4, 4.4, null, u => cols[Math.floor(u / TAU * 6) % 6], 24, 16); o.h3 = 8.8; break;
      }
      case 'top': {
        const m = at(mats.satin.get()); const cols = ['#9b5de5', '#f4a300', '#2f9e5b', '#e63946'].map(C);
        lathe(m, [[0, 0], [0.4, 0.3], [4.5, 2.7], 'h', [4.5, 2.7], [4.3, 3.7], [0.8, 4.5], 'h', [0.8, 4.5], [0.6, 8], [0, 8.1]], 28, null, (r, z) => z > 4.4 ? C('#6b4a2b') : cols[Math.floor(r * 0.9) % 4]);
        o.h3 = 8; break;
      }
      case 'car': {
        const m = at(mats.satin.get()), c = C(o.c); box(m, -5, -2.4, 1, 5, 2.4, 3, c); box(m, -1.8, -1.9, 3, 2.2, 1.9, 4.9, C('#cfe6f5')); box(m, -1.5, -1.6, 4.9, 1.9, 1.6, 5.1, c);
        for (const [x, y] of [[-3, -2.6], [3, -2.6], [-3, 2.6], [3, 2.6]]) { m.at(M4.mul(M4.trs(o.x, o.y, 0, o.rot), M4.mul(M4.trs(x, y, 1.1), M4.rotX(Math.PI / 2)))); cyl(m, 1.1, -0.45, 0.45, C('#222'), 14); }
        o.h3 = 5; break;
      }
      case 'blocks': {
        const m = at(mats.satin.get()); box(m, -5.5, -4.5, 0, -1.5, -0.5, 4, C('#e63946')); box(m, -3, 0, 0, 1, 4, 4, C('#f4a300'));
        at(m, Math.cos(o.rot) * 1 - Math.sin(o.rot) * -3, Math.sin(o.rot) * 1 + Math.cos(o.rot) * -3); cyl(m, 2, 0, 4, C('#2d6cdf'), 20);
        at(m, Math.cos(o.rot) * 3.4 - Math.sin(o.rot) * 2.4, Math.sin(o.rot) * 3.4 + Math.cos(o.rot) * 2.4); lathe(m, [[0, 0], [2.6, 0], 'h', [2.6, 0], [0, 4]], 3, C('#2f9e5b'));
        o.h3 = 4; break;
      }
      case 'rings': {
        const m = at(mats.satin.get()); const cols = ['#e63946', '#f4a300', '#2f9e5b', '#2d6cdf', '#9b5de5'].map(C);
        cyl(m, 5, 0, 0.8, C('#d9b07c'), 24); cyl(m, 0.55, 0.8, 11, C('#d9b07c'), 10);
        let z = 0.8; for (let i = 0; i < 5; i++) { const r = 4.6 - i * 0.65, h = 1.7; lathe(m, [[0.6, z], [r - 0.6, z], [r, z + h / 2], [r - 0.6, z + h], [0.6, z + h]], 24, cols[i]); z += h; }
        ellip(m, 0, 0, 11.3, 1, 1, 0.8, C('#e63946')); o.h3 = 12; break;
      }
      case 'duckling': case 'ente': {
        const k = o.k === 'ente' ? 1.9 : 1, m = mats.satin.get(); m.at(M4.mul(M4.trs(o.x, o.y, 0, o.rot), M4.trs(0, 0, 0, 0, k)));
        ellip(m, 0, 0.5, 1.9, 2.4, 3.1, 1.9, C('#f9d423')); ellip(m, 0, -1.9, 4.0, 1.6, 1.6, 1.6, C('#fbe04a'));
        ellip(m, 0, -3.5, 3.8, 0.75, 0.9, 0.35, C('#f77f00')); ellip(m, -0.8, -3.0, 4.5, 0.25, 0.25, 0.25, C('#222')); ellip(m, 0.8, -3.0, 4.5, 0.25, 0.25, 0.25, C('#222'));
        ellip(m, 0, 3.4, 2.8, 0.9, 0.8, 0.9, C('#f9d423')); ellip(m, -2.0, 0.8, 2.3, 0.7, 1.8, 1.0, C('#efc21c')); ellip(m, 2.0, 0.8, 2.3, 0.7, 1.8, 1.0, C('#efc21c'));
        o.h3 = 5.6 * k; break;
      }
      case 'teddy': case 'hase': {
        const m = at(mats.matte.get()), te = o.k === 'teddy', B = C(te ? '#a8703f' : '#f2ede8'), L = C(te ? '#d9a66f' : '#fde3ec'), D2 = C(te ? '#9a6536' : '#ece5de');
        ellip(m, 0, 0.6, 4.4, 4.0, 3.6, 4.6, B); ellip(m, 0, -1.8, 4.4, 2.4, 1.8, 3.0, L);
        ellip(m, -2.4, -3.0, 1.5, 1.5, 2.4, 1.4, D2); ellip(m, 2.4, -3.0, 1.5, 1.5, 2.4, 1.4, D2);
        ellip(m, -4.1, -0.8, 5.2, 1.3, 1.3, 2.4, D2); ellip(m, 4.1, -0.8, 5.2, 1.3, 1.3, 2.4, D2);
        ellip(m, 0, 0.3, 10.6, 3.4, 3.2, 3.2, B); ellip(m, 0, -2.6, 9.9, 1.5, 1.1, 1.1, L); ellip(m, 0, -3.6, 10.3, 0.5, 0.35, 0.4, C(te ? '#2a1a10' : '#f28aa8'));
        ellip(m, -1.2, -2.7, 11.4, 0.35, 0.3, 0.35, C('#111')); ellip(m, 1.2, -2.7, 11.4, 0.35, 0.3, 0.35, C('#111'));
        if (te) { ellip(m, -2.7, 0.6, 13.2, 1.3, 0.8, 1.3, D2); ellip(m, 2.7, 0.6, 13.2, 1.3, 0.8, 1.3, D2); ellip(m, 0, -1.6, 7.6, 1.6, 0.6, 0.6, C('#d62839')); }
        else { ellip(m, -1.3, 0.6, 16, 0.9, 0.6, 3.4, B); ellip(m, 1.3, 0.6, 16, 0.9, 0.6, 3.4, B); ellip(m, -1.3, 0.1, 16, 0.5, 0.2, 2.6, C('#f6b7cc')); ellip(m, 1.3, 0.1, 16, 0.5, 0.2, 2.6, C('#f6b7cc')); }
        o.h3 = te ? 14.5 : 19; break;
      }
      case 'dino': {
        const m = at(mats.satin.get()), G1 = C('#5cb85c'), G2 = C('#4aa64a');
        ellip(m, 0, 1, 3.6, 3.4, 5, 3.4, G1); ellip(m, 0, -3.8, 6.4, 1.6, 2.4, 2.4, G1); ellip(m, 0, -5.4, 8.8, 2.2, 2.8, 2.0, C('#6cc86c'));
        ellip(m, 0, 6.8, 2.2, 1.3, 4.2, 1.2, G2);
        for (const [x, y] of [[-2.6, -2], [2.6, -2], [-2.6, 3.4], [2.6, 3.4]]) ellip(m, x, y, 1.2, 1.3, 1.5, 1.4, G2);
        ellip(m, -1.0, -7.3, 9.6, 0.35, 0.3, 0.35, C('#111')); ellip(m, 1.0, -7.3, 9.6, 0.35, 0.3, 0.35, C('#111'));
        for (let i = 0; i < 5; i++) { at(m, Math.cos(o.rot) * 0 - Math.sin(o.rot) * (-2.6 + i * 1.9), Math.sin(o.rot) * 0 + Math.cos(o.rot) * (-2.6 + i * 1.9)); lathe(m, [[0, 6.4 - Math.abs(i - 1.5) * 0.35], [0.9, 6.4 - Math.abs(i - 1.5) * 0.35], 'h', [0.9, 6.4 - Math.abs(i - 1.5) * 0.35], [0, 8 - Math.abs(i - 1.5) * 0.4]], 4, C('#f4a300')); }
        o.h3 = 11; break;
      }
    }
  }

  // ---------------- Bild zeichnen
  let partBuf = gl.createBuffer(), partIdx = gl.createBuffer(), atlas = null;
  const ATL = {}; // Sprite-Atlas: Zutaten und Tropfen
  function buildAtlas() {
    const keys = Object.keys(ING), cell = 64, c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'); let n = 0; SPX = 0;
    for (const k of keys) for (let v = 0; v < 3; v++) {
      const cx = (n % 8) * cell + 32, cy = Math.floor(n / 8) * cell + 32; g.setTransform(cell / 6, 0, 0, cell / 6, cx, cy);
      if (ING[k].liquid) drawItem(g, ING[k].liquid, 0, 0, 0, 0, 2.2); else drawItem(g, k, 0, 0, 0, v / 3 + 0.1);
      ATL[k + v] = [(n % 8) / 8, Math.floor(n / 8) / 8]; n++;
    }
    for (const col of ['#efe6cc', '#5b3119']) { const cx = (n % 8) * cell + 32, cy = Math.floor(n / 8) * cell + 32; g.setTransform(cell / 6, 0, 0, cell / 6, cx, cy); drawItem(g, col, 0, 0, 0, 0, 2.2); ATL[col] = [(n % 8) / 8, Math.floor(n / 8) / 8]; n++; }
    atlas = tex(c);
  }
  buildAtlas();
  function sprites(list) {
    if (!list.length) return null;
    const v = [], idx = [];
    for (const s of list) {
      const a = ATL[s.key] || ATL[Object.keys(ATL)[0]], h = s.size / 2, c = Math.cos(s.rot), sn = Math.sin(s.rot), b = v.length / 11;
      for (const [dx, dy, u, w] of [[-h, -h, 0, 0], [h, -h, 1, 0], [h, h, 1, 1], [-h, h, 0, 1]])
        v.push(s.x + dx * c - dy * sn, s.y + dx * sn + dy * c, s.z, 0, 0, 1, 1, 1, 1, a[0] + (u * 0.96 + 0.02) / 8, a[1] + (w * 0.96 + 0.02) / 8);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, partIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.DYNAMIC_DRAW);
    return { vb: partBuf, ib: partIdx, n: idx.length };
  }
  const itemKey = (t, sd) => ING[t] ? t + Math.min(2, Math.floor((sd || 0) * 3)) : t;

  function sceneDraws(t) {
    const T = world.T, s = train.s, list = [];
    for (const d of S.meshes) list.push(d);
    // Teller mit gelieferten Zutaten
    for (const p of S.dyn.plates) {
      const o = p.o, key = o.items.length + ':' + o.items.length;
      const tx = contentTex(p.slot, 256, 7.7, key, g => { const gr = g.createRadialGradient(-2, -2, 1, 0, 0, 7.7); gr.addColorStop(0, '#f8f4ea'); gr.addColorStop(1, '#e9e2d3'); circ(g, 0, 0, 7.7); fillC(g, gr);
        for (const it of o.items) { const x = it.x * Math.cos(-o.rot) - it.y * Math.sin(-o.rot), y = it.x * Math.sin(-o.rot) + it.y * Math.cos(-o.rot);
          if (it.liq) { circ(g, x, y, it.r); fillC(g, it.liq); circ(g, x - it.r * 0.3, y - it.r * 0.3, it.r * 0.3); fillC(g, 'rgba(255,255,255,.3)'); } else drawItem(g, it.t, x, y, it.rot - o.rot, it.sd); } });
      list.push({ m: p.m, tex: tx, spec: 0.3, shine: 24, cast: false });
    }
    // Zug
    const poses = BOWLS.map(o => bowlPose(T, s - o)), loco = LOCO.map(([a, b]) => segPose(T, s - a, s - b));
    const fwd = train.v > 0.3, rev = train.v < -0.3, breath = 0.5 - 0.5 * Math.cos(t * TAU / 3.2), br = Math.max(0, (breath - 0.35) / 0.65);
    const litF = fwd ? 1 : br, litR = rev ? 1 : br;
    loco.forEach((p, i) => {
      const M = M4.trs(p.x, p.y, TRACK_H, p.a + (i === 2 ? Math.PI : 0));
      list.push({ m: i === 1 ? train3.mid : train3.cab, M, spec: 0.45, shine: 40 });
      if (i !== 1) { const lit = i === 0 ? litF : litR; list.push({ m: train3.lamp, M: M4.mul(M, M4.trs(5.25, 0, 1.55)), tint: lit > 0.05 ? [1, 0.93, 0.66] : [0.85, 0.85, 0.82], emis: lit > 0.05 ? 0.4 + lit * 0.6 : 0, cast: false }); }
    });
    const lug = (p, d) => [p.x + Math.cos(p.a) * d, p.y + Math.sin(p.a) * d];
    const block = (a, b) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; list.push({ m: train3.block, M: M4.trs(mx, my, TRACK_H, Math.atan2(b[1] - a[1], b[0] - a[0])), spec: 0.2, shine: 16 }); };
    for (let i = 0; i < poses.length - 1; i++) block(lug(poses[i], -LUG), lug(poses[i + 1], LUG));
    // Lok–Wagen (nach Foto): Magnetkupplung der Lok, weißes Klötzchen mit Schraube, Gleitklotz unter der Öse des ersten Wagens
    { const at = (d, m, o) => { const q = T.pos(s - d); list.push(Object.assign({ m, M: M4.trs(q.x, q.y, TRACK_H, T.ang(s - d)) }, o)); };
      at(32.6, train3.mag, { spec: 0.5, shine: 40 });
      at(34.75, train3.cpl, { spec: 0.25, shine: 20 });
      const sb = s - (BOWLS[0] - LUG) - 0.9, qb = T.pos(sb);
      list.push({ m: train3.block, M: M4.trs(qb.x, qb.y, TRACK_H, T.ang(sb), 0.45, 1, 1), spec: 0.2, shine: 16 }); }
    poses.forEach((p, i) => {
      const b = train.bowls[i], jx = b.wob ? Math.sin(t * 38 + i) * 0.25 * b.wob : 0;
      const M = M4.trs(p.x, p.y, TRACK_H, p.a);
      list.push({ m: train3.base, M, spec: 0.25, shine: 24 });
      list.push({ m: train3.nut, M, spec: 1, shine: 50, cast: false });
      const Mb = M4.mul(M, M4.trs(jx, 0, 0));
      list.push({ m: train3.bowl, M: Mb, spec: 1.1, shine: 70, tint: b.warn > 0.01 ? [1, 1 - 0.35 * b.warn, 1 - 0.55 * b.warn] : WHITE });
      if (b.liquid > 0.01 || b.items.length) {
        const liq = b.liquid > 0.01, fl = fillOf(b), z = liq ? BOWL_ZBI + 0.4 + Math.min(1, b.liquid) * (BOWL_ZC - 0.45 - BOWL_ZBI - 0.4) : BOWL_ZBI + 0.8 + (BOWL_ZC - 0.25 - BOWL_ZBI - 0.8) * fl, R = bowlInner(z) - 0.04;
        const slot = S.bowlTex[i];
        const tx = liq ? contentTex(slot, 128, 6, 'L' + b.liqColor, g => { circ(g, 0, 0, 6); fillC(g, b.liqColor); circ(g, -2, -2, 2.2); fillC(g, 'rgba(255,255,255,.22)'); }) : null;
        if (!liq) { const fk = Math.max(1, Math.round(fl * 10)), pk = b.ing + fk;
          if (slot.pkey !== pk) { freeMesh(slot.pile); const mb = new MB(), f = fk / 10;
            pileMB(mb, M4.I(), b.ing, bowlInner, BOWL_ZBI, BOWL_ZBI + 0.9 + (BOWL_ZC - 0.1 - BOWL_ZBI - 0.9) * f, 0.4 + 2.2 * f, i * 977 + fk); slot.pile = upload(mb); slot.pkey = pk; } }
        // Wackeln: Inhalt kippt und hüpft leicht, wenn es zu schnell wird
        const w = b.wob || 0, tilt = w * 0.09 * Math.sin(t * 23 + i * 1.7), hop = w * 0.35 * Math.abs(Math.sin(t * 31 + i));
        const wob = M4.mul(M4.rotX(tilt), M4.rotY(w * 0.07 * Math.cos(t * 19 + i)));
        if (liq) list.push({ m: train3.cdisc, M: M4.mul(Mb, M4.mul(M4.trs(0, 0, z + hop, 0), M4.mul(wob, M4.trs(0, 0, 0, 0, R)))), tex: tx, spec: 0.8, shine: 60, cast: false });
        else list.push({ m: slot.pile, M: M4.mul(Mb, M4.mul(M4.trs(0, 0, hop + BOWL_ZBI, 0), M4.mul(wob, M4.trs(0, 0, -BOWL_ZBI, 0)))), spec: 0.18, shine: 18 });
      }
    });
    return list;
  }

  function overlayDraws(t, pulse) {
    const T = world.T, list = [];
    const marks = [];
    if (mode === 'license' && task) {
      if (task.kind === 'signal') marks.push({ s: task.sig, sig: true });
      else for (const j of task.jobs) { if (j.state === 'load') marks.push({ st: j.cont }); if (j.state === 'carry') marks.push({ st: j.seat }); }
    }
    const green = [0.29, 0.87, 0.5];
    for (const m of marks) {
      const s = m.sig ? m.s : m.st.s, p = T.pos(s), a = T.ang(s);
      list.push({ m: unit.quad, M: M4.trs(p.x, p.y, TRACK_H + 0.06, a, TOL * 2, 12, 1), tint: green, emis: 1, alpha: 0.4 + 0.25 * pulse, cast: false, noShadow: true });
      if (m.sig) {
        const nx = -Math.sin(a), ny = Math.cos(a), side = T.inside(p.x + nx * 9, p.y + ny * 9) ? -1 : 1, sx = p.x + nx * 9 * side, sy = p.y + ny * 9 * side;
        list.push({ m: unit.box, M: M4.trs(sx, sy, 0, a, 0.8, 0.8, 9), tint: hex('#3a3f4a'), spec: 0.3 });
        list.push({ m: unit.box, M: M4.trs(sx, sy, 9, a, 1.8, 1.8, 4.4), tint: hex('#2b2f3a'), spec: 0.3 });
        list.push({ m: unit.ball, M: M4.mul(M4.trs(sx, sy, 12, a), M4.trs(0, 0, 0, 0, 0.75)), tint: green, emis: 0.6 + 0.4 * pulse, cast: false });
        list.push({ m: unit.ball, M: M4.mul(M4.trs(sx, sy, 10, a), M4.trs(0, 0, 0, 0, 0.75)), tint: [0.35, 0.12, 0.12], spec: 0.5, cast: false });
      } else {
        const o = m.st.obj; list.push({ m: unit.ring, M: M4.trs(o.x, o.y, 0.08, 0, o.r + 2.4 + pulse * 1.2), tint: green, emis: 1, alpha: 0.55 + 0.35 * pulse, cast: false, noShadow: true });
      }
    }
    // Zutaten: fliegend, gekleckert
    const sp = [];
    for (const c of crumbs) sp.push({ key: c.liq ? c.t : itemKey(c.t, c.sd), x: c.tx, y: c.ty, z: c.z3 || 0.06, rot: c.rot || 0, size: c.liq ? 3.4 : 3.6 });
    for (const p of particles) {
      const k = (p.age - p.delay) / p.dur; if (k < 0) continue;
      let tx = p.tx, ty = p.ty, tz = 1; if (p.bi != null) { const b = bowlXY(p.bi); tx = b.x; ty = b.y; tz = TRACK_H + BOWL_ZC; } else if (p.plate) tz = 1.3; else if (p.crumb) tz = 0.1;
      const e = Math.min(1, k), z0 = p.bi != null ? 4 : TRACK_H + BOWL_ZC;
      sp.push({ key: p.liq ? p.t : itemKey(p.t, p.sd), x: p.fx + (tx - p.fx) * e, y: p.fy + (ty - p.fy) * e, z: z0 + (tz - z0) * e + Math.sin(e * Math.PI) * p.h * 1.4, rot: (p.rot || 0) + e * 3, size: p.liq ? 3 : 3.6 });
    }
    const spm = sprites(sp);
    return { list, spm };
  }

  function render3() {
    const t = now, pulse = 0.5 + 0.5 * Math.sin(t * 5);
    for (const c of crumbs) if (c.z3 == null) c.z3 = world.T.near(c.tx, c.ty).d < 2.6 ? TRACK_H + 0.08 : 0.06;
    const list = sceneDraws(t), ov = overlayDraws(t, pulse);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    // Schatten
    if (smOk) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, smFb); gl.viewport(0, 0, smSize, smSize);
      gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(D.p); gl.uniformMatrix4fv(D.u.uL, false, LVP);
      gl.enableVertexAttribArray(0); for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
      pass = 'depth'; for (const d of list) if (!(d.alpha < 1)) draw(d.m, d); for (const d of ov.list) draw(d.m, d);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, $('cv3').width, $('cv3').height);
    gl.clearColor(0.16, 0.11, 0.07, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P.p);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    const u = P.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uL, false, LVP); gl.uniform3fv(u.uLd, LD); gl.uniform3fv(u.uEye, EYE);
    gl.uniform1f(u.uTexel, 1 / smSize); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uSh, 1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND);
    pass = 'opaque'; for (const d of list) draw(d.m, d); for (const d of ov.list) draw(d.m, d);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (ov.spm) { pass = 'opaque'; gl.depthMask(true); draw(ov.spm, { tex: atlas, spec: 0.15, cast: false }); }
    pass = 'blend'; gl.depthMask(false);
    for (const d of ov.list) draw(d.m, d);
    for (const d of list) draw(d.m, d);
    gl.depthMask(true); gl.disable(gl.BLEND);
    overlay2D(t, pulse, litGlow(t));
  }
  function litGlow(t) {
    const T = world.T, s = train.s, fwd = train.v > 0.3, rev = train.v < -0.3, breath = 0.5 - 0.5 * Math.cos(t * TAU / 3.2), br = Math.max(0, (breath - 0.35) / 0.65);
    const a = segPose(T, s - LOCO[0][0], s - LOCO[0][1]), b = segPose(T, s - LOCO[2][0], s - LOCO[2][1]);
    return [[a, a.a, fwd ? 1 : br], [b, b.a + Math.PI, rev ? 1 : br]];
  }
  // 2D-Ebene über der 3D-Ansicht: Lichtschein, Schilder, Sprechblasen, Haltering
  function overlay2D(t, pulse, glows) {
    const g = ctx, d = view.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = 'lighter';
    for (const [p, a, k] of glows) {
      if (k < 0.05) continue;
      const q = project(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8, TRACK_H + 1.5), r = Math.max(14, view.pxcm * 10) * d;
      const gr = g.createRadialGradient(q.x * d, q.y * d, 0, q.x * d, q.y * d, r); gr.addColorStop(0, `rgba(255,220,130,${0.45 * k})`); gr.addColorStop(1, 'rgba(255,220,130,0)');
      g.fillStyle = gr; g.fillRect(q.x * d - r, q.y * d - r, 2 * r, 2 * r);
    }
    g.globalCompositeOperation = 'source-over';
    // Bildschirmkreise von Lok und Wagen (für durchsichtige Schilder über dem Zug)
    const tc = [], T = world.T;
    for (let k = 0; k <= 34; k += 3) { const q = T.pos(train.s - k), c = project(q.x, q.y, TRACK_H + 3), e = project(q.x + 3.5, q.y, TRACK_H + 3); tc.push({ x: c.x, y: c.y, r: Math.hypot(e.x - c.x, e.y - c.y) }); }
    for (const o of BOWLS) { const q = T.pos(train.s - o), c = project(q.x, q.y, TRACK_H + BOWL_ZC), e = project(q.x + BOWL_RO + 0.5, q.y, TRACK_H + BOWL_ZC); tc.push({ x: c.x, y: c.y, r: Math.hypot(e.x - c.x, e.y - c.y) }); }
    const trainHit = r => tc.some(c => { const nx = Math.max(r.x0, Math.min(c.x, r.x1)), ny = Math.max(r.y0, Math.min(c.y, r.y1)); return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r; });
    if (view.pxcm > 1.3) { const zones = taskZones(project); for (const st of world.stations) {
      const o = st.obj; let maxY = -1e9, minY = 1e9, minX = 1e9, maxX = -1e9, cx = 0, cy = 0;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = project(o.x + Math.cos(a) * o.r, o.y + Math.sin(a) * o.r, 0); maxY = Math.max(maxY, q.y); minY = Math.min(minY, q.y); minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); cx += q.x / 8; cy += q.y / 8; }
      const top = project(o.x, o.y, o.h3 || 4).y;
      placeTag(g, zones, [{ x: cx, y: maxY + 11 }, { x: cx, y: Math.min(minY, top) - 11 }, { x: maxX + 40, y: cy }, { x: minX - 40, y: cy }], st.name, st.type === 'seat' ? st.def.c : null, trainHit);
    } }
    if (hold && !hold.sig) {
      const p = bowlXY(hold.i), q = project(p.x, p.y, TRACK_H + BOWL_ZC), q2 = project(p.x + 8.5, p.y, TRACK_H + BOWL_ZC), r = Math.max(10, Math.hypot(q2.x - q.x, q2.y - q.y)) * d;
      g.beginPath(); g.arc(q.x * d, q.y * d, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, hold.t / HOLD)); g.strokeStyle = '#4ade80'; g.lineWidth = 4 * d; g.lineCap = 'round'; g.stroke(); g.lineCap = 'butt';
    }
    if (mode === 'license' && task && task.jobs) for (const j of task.jobs) {
      if (j.state === 'done') continue;
      const st = j.state === 'load' ? j.cont : j.seat, o = st.obj, q = project(o.x, o.y, (o.h3 || 4) + 2);
      const txt = j.state === 'load' ? `${ING[j.ing].e} hier laden` : `${ING[j.ing].e} hierher`;
      g.font = `700 ${12 * d}px Nunito, system-ui, sans-serif`;
      const w = g.measureText(txt).width + 16 * d, h = 22 * d, x = q.x * d, y = q.y * d - 18 * d - pulse * 3 * d;
      g.fillStyle = '#1b2238'; rr(g, x - w / 2, y - h / 2, w, h, 8 * d); g.fill();
      g.beginPath(); g.moveTo(x - 5 * d, y + h / 2 - 1); g.lineTo(x, y + h / 2 + 6 * d); g.lineTo(x + 5 * d, y + h / 2 - 1); g.fill();
      g.strokeStyle = '#4ade80'; g.lineWidth = 2 * d; rr(g, x - w / 2, y - h / 2, w, h, 8 * d); g.stroke();
      g.fillStyle = '#f6ecd4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + d);
    }
  }
  c3.addEventListener('webglcontextlost', e => { e.preventDefault(); use3D = false; c3.style.display = 'none'; layout(); }, false);
  return { bb, resize, build, render: render3, project };
}
try { G3 = initGL(); use3D = !!G3; } catch (e) { console.warn('3D nicht verfügbar:', e); use3D = false; }
if (!use3D) $('cv3').style.display = 'none';

// ---------------------------------------------------------------- Start
addEventListener('resize', () => { layout(); });
addEventListener('orientationchange', () => setTimeout(layout, 200));
layout(); newWorld(); drawLever(); updateCard();
(document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 20px Fredoka'), document.fonts.load('600 20px Fredoka'), document.fonts.load('400 20px Nunito'), document.fonts.load('700 20px Nunito')]) : Promise.resolve()).catch(() => { }).then(() => { staticDirty = true; });
requestAnimationFrame(frame);
window.__st = { G3: () => G3, view, tagFade, sound, dbgLoad: load, goTask: i => { taskIdx = i; task = buildTask(i); staticDirty = true; leverLock = !!task.noForward; drawLever(); updateCard(); }, get world() { return world; }, train, get mode() { return mode; }, setLever, startLicense, finishLicense, get lic() { return lic; }, get task() { return task; }, get taskIdx() { return taskIdx; }, BOWLS, drawCertificate, makePdf };
})();
