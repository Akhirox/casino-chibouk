// Billes du temple — règles du mini-jeu (sans DOM, testable avec node). V45.
// Genre « zuma » : une file de billes avance sur un chemin vers le gouffre. L'idole du singe, au milieu, tire des billes :
// la bille s'insère dans la file, et 3 billes (ou plus) de la même couleur qui se touchent disparaissent.
//  · Un trou dans la file : la partie de devant s'arrête, celle de derrière continue de pousser.
//  · Si les deux billes au bord du trou sont de la même couleur, la partie de devant est aimantée vers l'arrière ;
//    en se recollant, elle peut faire disparaître un nouveau groupe : c'est une réaction en chaîne.
//  · L'idole ne tire que des couleurs encore présentes sur la file.
//  · Billes spéciales : « recul » (la file recule un moment) et « ralenti » (la file avance moins vite).
// La partie est perdue quand une bille atteint le gouffre ; un niveau est gagné quand toutes les billes ont disparu.
// Positions : chaque segment de file = { s, b: [billes de l'arrière vers l'avant] } ; la bille i est à s + D × (largeurs avant elle).

export const W = 440, H = 480, D = 26, R = D / 2;
export const SHOT_V = 950, SHOT_CD = 160, MAX_SHOTS = 3;
const PULL_V = 340, RUSH_V = 260, GROW_MS = 110, BACK_V = 140, LOST_V = 520;
export const DANGER_D = 170;                      // distance au gouffre où l'alerte se déclenche
export const SPECIAL_MS = { back: 2600, slow: 7000 };
// Brundles : 1 toutes les 6 billes, un bonus par réaction en chaîne, un bonus par niveau gagné
export const BALLS_PER_BR = 6;
export const levelBr = (lv) => Math.min(40, 4 + 3 * lv);
export const chainBr = (n) => (n >= 2 ? 2 * (n - 1) : 0);
export const rewardOf = (g) => Math.floor(g.balls / BALLS_PER_BR) + g.bonusBr;

/* ---------------- chemins ---------------- */
// Chaque chemin est échantillonné tous les 1 unité : P.x[i], P.y[i] = point à la distance i du départ.
function resample(pts) {
  const xs = [], ys = [];
  let acc = 0, i = 0;
  xs.push(pts[0][0]); ys.push(pts[0][1]);
  let want = 1;
  for (i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
    while (acc + l >= want) { const t = (want - acc) / l; xs.push(ax + (bx - ax) * t); ys.push(ay + (by - ay) * t); want++; }
    acc += l;
  }
  return { x: Float32Array.from(xs), y: Float32Array.from(ys), L: xs.length - 1 };
}
function spiral({ cx, cy, r0, r1, turns, a0, dir, sx = 1, sy = 1, sq = 0 }) {
  const pts = [], n = 2400;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + dir * t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t;
    let c = Math.cos(a), s = Math.sin(a);
    if (sq) { const k = 1 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 0.25); c *= k; s *= k; } // carré arrondi
    pts.push([cx + c * r * sx, cy + s * r * sy]);
  }
  return pts;
}
// lignes reliées par des demi-tours
function meander(rows, x0, x1, turnR, start, end) {
  const pts = [[start, rows[0]]];
  for (let k = 0; k < rows.length; k++) {
    const y = rows[k], right = k % 2 === 0, xa = right ? x0 : x1, xb = right ? x1 : x0;
    if (k > 0) pts.push([xa, y]);
    const last = k === rows.length - 1;
    pts.push([last ? end : xb, y]);
    if (!last) {
      const yn = rows[k + 1], cy = (y + yn) / 2, rr = (yn - y) / 2;
      for (let i = 1; i < 24; i++) { const a = -Math.PI / 2 + (i / 24) * Math.PI; pts.push([xb + (right ? 1 : -1) * Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    }
  }
  return pts;
}
export const PATHS = [
  { name: 'La spirale', pts: () => spiral({ cx: 234, cy: 250, r0: 205, r1: 100, turns: 1.45, a0: -Math.PI * 0.95, dir: 1 }), gun: [234, 250] },
  { name: 'Les terrasses', pts: () => meander([48, 136, 344, 432], 44, 396, 44, -30, 150), gun: [220, 240], meanderLink: true },
  { name: 'L\'œil du serpent', pts: () => spiral({ cx: 220, cy: 245, r0: 200, r1: 92, turns: 1.5, a0: Math.PI * 0.5, dir: -1, sx: 1, sy: 1.07 }), gun: [220, 245] },
  { name: 'La pyramide', pts: () => spiral({ cx: 220, cy: 250, r0: 190, r1: 90, turns: 1.45, a0: -Math.PI * 0.75, dir: 1, sq: 1 }), gun: [220, 250] },
];
// Les terrasses : on relie les rangées du haut à celles du bas par le côté gauche
PATHS[1].pts = () => {
  const top = meander([48, 136], 44, 396, 44, -30, 44); // fin de la 2e rangée à gauche
  const pts = top.slice();
  for (let i = 1; i <= 20; i++) pts.push([44 - Math.sin((i / 20) * Math.PI) * 18, 136 + (i / 20) * 208]); // descente le long du bord gauche
  const bot = meander([344, 432], 44, 396, 44, 44, 150);
  return pts.concat(bot.slice(1));
};
const pathCache = new Map();
export function pathOf(lv) {
  const k = (lv - 1) % PATHS.length;
  if (!pathCache.has(k)) { const P = resample(PATHS[k].pts()); P.gun = PATHS[k].gun; P.name = PATHS[k].name; pathCache.set(k, P); }
  return pathCache.get(k);
}
export function pointAt(P, s) {
  const i = Math.max(0, Math.min(P.L, s)), a = Math.floor(i), b = Math.min(P.L, a + 1), t = i - a;
  return [P.x[a] + (P.x[b] - P.x[a]) * t, P.y[a] + (P.y[b] - P.y[a]) * t];
}

/* ---------------- niveaux ---------------- */
export function levelSpec(lv) {
  return {
    count: Math.min(120, 30 + 7 * (lv - 1)),
    colors: lv <= 2 ? 4 : lv <= 5 ? 5 : 6,
    speed: Math.min(64, 21 + 3.5 * (lv - 1)), // unités par seconde : le niveau 1 laisse le temps de comprendre
  };
}

export function newGame(rnd = Math.random) {
  const g = { rnd, lv: 0, score: 0, balls: 0, bonusBr: 0, shots: 0, hits: 0, bestChain: 0, bestCombo: 0, levels: 0, ms: 0, over: false, ev: [] };
  g.paid = { balls: 0, bonusBr: 0, score: 0, levels: 0, shots: 0, ms: 0, chain: 0 };
  startLevel(g, 1);
  return g;
}
export function startLevel(g, lv) {
  const sp = levelSpec(lv);
  Object.assign(g, { lv, P: pathOf(lv), spec: sp, segs: [], toSpawn: sp.count, last: 0, run: 0, rush: true, flying: [], cd: 0,
    combo: 0, back: 0, slow: 0, phase: 'play', t: 0, lt: 0 });
  g.cur = pickColor(g, true); g.next = pickColor(g, true);
}

// couleur d'une nouvelle bille de la file : souvent la même que la précédente (petits groupes), jamais 3 à la suite
function spawnColor(g) {
  const n = g.spec.colors;
  let c;
  if (g.last && g.run < 2 && g.rnd() < 0.42) c = g.last;
  else { do c = 1 + Math.floor(g.rnd() * n); while (c === g.last && n > 1); }
  g.run = c === g.last ? g.run + 1 : 1; g.last = c;
  return c;
}
function colorsOnTrack(g) {
  const set = new Set();
  for (const sg of g.segs) for (const b of sg.b) set.add(b.c);
  return [...set];
}
// couleur à tirer : seulement celles qui sont sur la file
function pickColor(g, any = false) {
  const cs = colorsOnTrack(g);
  if (!cs.length || any) return 1 + Math.floor(g.rnd() * g.spec.colors);
  return cs[Math.floor(g.rnd() * cs.length)];
}
export function swap(g) { if (g.phase !== 'play') return; [g.cur, g.next] = [g.next, g.cur]; }

const segLen = (sg) => sg.b.reduce((a, b) => a + b.w, 0) * D;
// position (distance sur le chemin) de chaque bille d'un segment
export function ballPos(sg, i) { let a = 0; for (let k = 0; k < i; k++) a += sg.b[k].w; return sg.s + D * (a + (sg.b[i].w - 1) / 2); }
export function front(g) { const sg = g.segs[g.segs.length - 1]; return sg ? sg.s + segLen(sg) - D : -Infinity; }

/* ---------------- tir ---------------- */
export function canShoot(g) { return g.phase === 'play' && g.cd <= 0 && g.flying.length < MAX_SHOTS; }
export function shoot(g, ang) {
  if (!canShoot(g)) return null;
  const [gx, gy] = g.P.gun;
  const sh = { x: gx + Math.cos(ang) * 30, y: gy + Math.sin(ang) * 30, vx: Math.cos(ang) * SHOT_V, vy: Math.sin(ang) * SHOT_V, c: g.cur };
  g.flying.push(sh); g.shots++; g.cd = SHOT_CD;
  g.cur = g.next;
  g.next = pickColor(g);
  return sh;
}

/* ---------------- boucle ---------------- */
export function step(g, dt) {
  if (g.over) return;
  g.ms += dt; g.t += dt;
  if (g.phase === 'clear') { if (g.t >= 2400) { startLevel(g, g.lv + 1); g.ev.push({ k: 'level', lv: g.lv }); } return; }
  const sub = Math.max(1, Math.ceil(dt / 8)), h = dt / sub;
  for (let i = 0; i < sub && !g.over && g.phase !== 'clear'; i++) tick(g, h);
}
function tick(g, dt) {
  const s = dt / 1000;
  g.cd -= dt; if (g.back > 0) g.back -= dt; if (g.slow > 0) g.slow -= dt;
  if (g.phase === 'lost') {
    for (const sg of g.segs) sg.s += LOST_V * s;
    g.segs = g.segs.filter((sg) => sg.s < g.P.L + D);
    if (!g.segs.length) { g.over = true; g.ev.push({ k: 'over' }); }
    return;
  }
  // 1. la file avance (seul le segment de derrière est poussé)
  const fr = front(g), near = g.P.L - fr;
  if (g.rush && (fr > g.P.L * 0.22 || g.toSpawn === 0)) g.rush = false;
  let v = g.rush ? RUSH_V : g.spec.speed * (near < DANGER_D ? 0.65 : 1);
  if (g.slow > 0) v *= 0.45;
  if (g.back > 0) v = -BACK_V;
  const rear = g.segs[0];
  if (rear) {
    rear.s += v * s;
    if (rear.s < -segLen(rear) + D && g.toSpawn > 0) rear.s = -segLen(rear) + D; // la file ne recule pas plus loin que l'entrée
  }
  // 2. de nouvelles billes sortent du temple
  while (g.toSpawn > 0 && (!g.segs.length || g.segs[0].s > -D * 0.5)) {
    if (!g.segs.length || g.segs[0].s > D * 2) g.segs.unshift({ s: -D, b: [] });
    const r0 = g.segs[0];
    const sp = g.rnd() < 0.035 && g.lv >= 2 ? (g.rnd() < 0.5 ? 'back' : 'slow') : null;
    r0.b.unshift({ c: spawnColor(g), w: 1, sp }); r0.s -= D; g.toSpawn--;
  }
  // 3. les billes insérées grandissent ; une fois en place, on regarde si elles font un groupe
  for (const sg of g.segs) for (let i = 0; i < sg.b.length; i++) {
    const b = sg.b[i];
    if (b.w < 1) { b.w = Math.min(1, b.w + dt / GROW_MS); if (b.w >= 1 && b.ins) { b.ins = false; matchAt(g, sg, i, 1, true); return; } }
  }
  // 4. segments aimantés vers l'arrière
  for (let k = 1; k < g.segs.length; k++) {
    const a = g.segs[k - 1], b = g.segs[k];
    if (a.b.length && b.b.length && a.b[a.b.length - 1].c === b.b[0].c) { b.s -= PULL_V * s; b.pull = (b.pull || 1); }
    else b.pull = 0;
  }
  // 5. contacts : un segment qui en rattrape un autre le pousse ou se recolle
  for (let k = 1; k < g.segs.length; k++) {
    const a = g.segs[k - 1], b = g.segs[k], end = a.s + segLen(a);
    if (end >= b.s) {
      const j = a.b.length, chain = b.pull ? (b.chain || 1) + 1 : 1;
      a.b.push(...b.b); g.segs.splice(k, 1);
      if (matchAt(g, a, Math.min(j, a.b.length - 1), chain, false) || matchAt(g, a, j - 1, chain, false)) return;
      k--;
    }
  }
  // 6. billes tirées
  for (const sh of g.flying) moveShot(g, sh, s);
  g.flying = g.flying.filter((sh) => !sh.done);
  // 7. fin du niveau, défaite
  if (g.toSpawn === 0 && !g.segs.length) {
    g.phase = 'clear'; g.t = 0; g.levels++;
    const pts = 1000 * g.lv, br = levelBr(g.lv);
    g.score += pts; g.bonusBr += br; g.flying = [];
    g.ev.push({ k: 'clear', lv: g.lv, pts, br });
    return;
  }
  if (front(g) >= g.P.L - D * 0.2) { g.phase = 'lost'; g.flying = []; g.ev.push({ k: 'lost' }); }
}

function moveShot(g, sh, s) {
  const steps = Math.ceil((SHOT_V * s) / 6);
  for (let k = 0; k < steps; k++) {
    sh.x += (sh.vx * s) / steps; sh.y += (sh.vy * s) / steps;
    if (sh.x < -D || sh.x > W + D || sh.y < -D || sh.y > H + D) { sh.done = true; g.combo = 0; g.ev.push({ k: 'miss' }); return; }
    // contact avec une bille visible de la file
    let best = null;
    for (const sg of g.segs) for (let i = 0; i < sg.b.length; i++) {
      const p = ballPos(sg, i); if (p < 0 || p > g.P.L) continue;
      const [bx, by] = pointAt(g.P, p), d = Math.hypot(bx - sh.x, by - sh.y);
      if (d < D * 0.92 && (!best || d < best.d)) best = { d, sg, i, p, bx, by };
    }
    if (best) { insert(g, sh, best); sh.done = true; return; }
  }
}
function insert(g, sh, hit) {
  const { sg, i, p } = hit;
  // devant ou derrière la bille touchée ? on regarde de quel côté du chemin se trouve la bille tirée
  const [ax, ay] = pointAt(g.P, p - 2), [bx, by] = pointAt(g.P, p + 2);
  const ahead = (sh.x - hit.bx) * (bx - ax) + (sh.y - hit.by) * (by - ay) > 0;
  const at = ahead ? i + 1 : i;
  sg.b.splice(at, 0, { c: sh.c, w: 0.15, ins: true, shot: true });
  g.hits++;
  g.ev.push({ k: 'hit', x: sh.x, y: sh.y });
}

// cherche un groupe de 3+ autour de la bille i ; renvoie vrai si un groupe a disparu
function matchAt(g, sg, i, chain, byShot) {
  if (i < 0 || i >= sg.b.length) return false;
  const c = sg.b[i].c; let a = i, b = i;
  while (a > 0 && sg.b[a - 1].c === c && sg.b[a - 1].w >= 1) a--;
  while (b < sg.b.length - 1 && sg.b[b + 1].c === c && sg.b[b + 1].w >= 1) b++;
  const n = b - a + 1;
  if (n < 3) { if (byShot) g.combo = 0; return false; }
  // position du groupe (pour les effets)
  const mid = ballPos(sg, Math.floor((a + b) / 2)), [x, y] = pointAt(g.P, Math.max(0, Math.min(g.P.L, mid)));
  const removed = sg.b.splice(a, n);
  const k = g.segs.indexOf(sg);
  // on coupe le segment en deux : l'arrière garde sa place, l'avant s'arrête là où il est
  if (a < sg.b.length) {
    let off = 0; for (let q = 0; q < a + n; q++) off += q < a ? sg.b[q].w : removed[q - a].w;
    const tail = { s: sg.s + off * D, b: sg.b.splice(a), chain };
    g.segs.splice(k + 1, 0, tail);
  }
  if (!sg.b.length) g.segs.splice(g.segs.indexOf(sg), 1);
  // points : 10 par bille, multipliés par la réaction en chaîne ; combo de tirs réussis à la suite
  if (byShot) g.combo++;
  const combo = byShot ? g.combo : 0;
  let pts = 10 * n * chain + (combo >= 2 ? 50 * combo : 0);
  g.score += pts; g.balls += n;
  if (chain > g.bestChain) g.bestChain = chain;
  if (combo > g.bestCombo) g.bestCombo = combo;
  const br = chainBr(chain); g.bonusBr += br;
  // billes spéciales
  for (const r of removed) if (r.sp) { g[r.sp] = SPECIAL_MS[r.sp]; g.ev.push({ k: 'special', sp: r.sp, x, y }); }
  if (chain >= 2) g.back = Math.max(g.back, 250 * chain); // une réaction en chaîne fait reculer la file
  g.ev.push({ k: 'match', n, c, chain, combo, pts, br, x, y });
  // la couleur tirée doit encore exister sur la file
  const cs = colorsOnTrack(g);
  if (cs.length) { if (!cs.includes(g.cur)) g.cur = pickColor(g); if (!cs.includes(g.next)) g.next = pickColor(g); }
  return true;
}

// ratio d'avancement de la tête de file (0 = départ, 1 = gouffre), pour l'alerte
export function progress(g) { return Math.max(0, front(g) / g.P.L); }
