// Gelées — règles du mini-jeu (sans DOM, testable avec node). V45.
// Genre « puyo » : des paires de gelées tombent dans un puits de 6 × 12. Quatre gelées (ou plus) de la même couleur qui
// se touchent (haut, bas, gauche, droite) éclatent ; celles du dessus retombent et peuvent en faire éclater d'autres :
// c'est une chaîne. On perd quand la case d'arrivée (3e colonne, en haut) est occupée.
// Barème des points repris du genre : 10 × gelées éclatées × (puissance de chaîne + bonus de couleurs + bonus de groupe).
// Grille : g.b[y][x], y = 0 en haut. La ligne 0 est cachée (au-dessus du puits) : ses gelées ne comptent pas pour les groupes.

export const COLS = 6, ROWS = 13;           // 12 lignes visibles + 1 cachée
export const SPAWN_X = 2;                   // 3e colonne
export const NCOL = 4;                      // couleurs en jeu
export const CHAIN_POW = [0, 8, 16, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 480, 512];
export const COLOR_BONUS = [0, 3, 6, 12, 24];
export const groupBonus = (n) => (n <= 4 ? 0 : n >= 11 ? 10 : n - 3);
export const ALL_CLEAR_PTS = 2100;
// Brundles : 1 par groupe éclaté, un bonus selon la longueur de la chaîne, 10 pour un puits vidé
export const CHAIN_BR = [0, 0, 2, 5, 10, 18, 28, 40, 55, 75, 100, 125, 150];
export const chainBr = (n) => CHAIN_BR[Math.min(n, CHAIN_BR.length - 1)];
export const ALL_CLEAR_BR = 10;
export const LOCK_MS = 450, POP_MS = 420, ROW_MS = 45, MOVE_RESETS = 10;
export const PAIRS_PER_LV = 24;
// vitesse de chute (lignes par seconde) selon le niveau
export const fallSpeed = (lv) => Math.min(14, 0.9 + (lv - 1) * 0.45);

const OFF = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // position de la gelée satellite : haut, droite, bas, gauche

export function newGame(rnd = Math.random) {
  const g = {
    b: Array.from({ length: ROWS }, () => Array(COLS).fill(0)),
    rnd, queue: [], cur: null, phase: 'fall', t: 0, t0: 1,
    score: 0, br: 0, chain: 0, bestChain: 0, groups: 0, popped: 0, allClears: 0, pairs: 0, lv: 1, ms: 0,
    over: false, falling: [], popping: [], ev: [], soft: false, paid: null,
  };
  g.paid = { br: 0, score: 0, groups: 0, popped: 0, pairs: 0, allClears: 0, ms: 0 };
  for (let i = 0; i < 3; i++) g.queue.push(newPair(g));
  spawn(g);
  return g;
}
function newPair(g) { return [1 + Math.floor(g.rnd() * NCOL), 1 + Math.floor(g.rnd() * NCOL)]; } // [pivot, satellite]

export const childPos = (p) => [p.x + OFF[p.r][0], Math.round(p.y) + OFF[p.r][1]];
const inside = (x, y) => x >= 0 && x < COLS && y < ROWS;
const free = (g, x, y) => inside(x, y) && (y < 0 || !g.b[y][x]);
// la paire tient-elle en (x, y, r) ? y peut être fractionnaire pendant la chute : on teste les deux lignes touchées
function fits(g, x, y, r) {
  for (const yy of new Set([Math.floor(y), Math.ceil(y)])) {
    if (!free(g, x, yy) || !free(g, x + OFF[r][0], yy + OFF[r][1])) return false;
  }
  return true;
}
// ligne la plus basse que peut atteindre le pivot (le puits n'a jamais de surplomb : il suffit de regarder le dessus des colonnes)
function topOf(g, x) { for (let y = 0; y < ROWS; y++) if (g.b[y][x]) return y; return ROWS; }
export function landingY(g, p = g.cur) {
  const [dx, dy] = OFF[p.r];
  if (dx === 0) return topOf(g, p.x) - 1 - (dy > 0 ? 1 : 0);
  return Math.min(topOf(g, p.x), topOf(g, p.x + dx)) - 1;
}

function spawn(g) {
  const [a, b] = g.queue.shift();
  g.queue.push(newPair(g));
  g.cur = { x: SPAWN_X, y: 1, r: 0, a, b, lock: 0, resets: 0 };
  g.phase = 'fall'; g.chain = 0;
  if (g.b[1][SPAWN_X]) { g.over = true; g.ev.push({ k: 'over' }); }
}

export function move(g, dx) {
  const p = g.cur; if (g.phase !== 'fall' || g.over || !p) return false;
  if (!fits(g, p.x + dx, p.y, p.r)) return false;
  p.x += dx; touchLock(g); return true;
}
// rotation (dir = 1 horaire, -1 antihoraire), avec poussée contre les murs et demi-tour dans un couloir étroit
export function rotate(g, dir) {
  const p = g.cur; if (g.phase !== 'fall' || g.over || !p) return false;
  const r = (p.r + dir + 4) % 4, [dx, dy] = OFF[r];
  const tries = [[0, 0], [-dx, -dy]];
  if (dy > 0) tries.push([0, -1]);
  for (const [kx, ky] of tries) {
    if (fits(g, p.x + kx, p.y + ky, r)) { p.x += kx; p.y += ky; p.r = r; touchLock(g); return true; }
  }
  // couloir trop étroit pour tourner d'un quart : demi-tour
  const r2 = (p.r + 2) % 4, [ex, ey] = OFF[r2];
  for (const [kx, ky] of [[0, 0], [-ex, -ey]]) {
    if (fits(g, p.x + kx, p.y + ky, r2)) { p.x += kx; p.y += ky; p.r = r2; touchLock(g); return true; }
  }
  return false;
}
function touchLock(g) { const p = g.cur; if (p.lock > 0 && p.resets < MOVE_RESETS) { p.lock = 0; p.resets++; } }
// chute directe
export function hardDrop(g) {
  const p = g.cur; if (g.phase !== 'fall' || g.over || !p) return;
  const ly = landingY(g);
  if (ly > p.y) { g.score += Math.round(ly - p.y) * 2; p.y = ly; }
  lockPair(g);
}

export function step(g, dt) {
  if (g.over) return;
  g.ms += dt;
  if (g.phase === 'fall') {
    const p = g.cur, ly = landingY(g);
    const v = g.soft ? Math.max(18, fallSpeed(g.lv)) : fallSpeed(g.lv);
    if (p.y < ly) {
      const ny = Math.min(ly, p.y + (v * dt) / 1000);
      if (g.soft) g.score += Math.floor(ny) - Math.floor(p.y); // 1 point par ligne descendue à la main
      p.y = ny; p.lock = 0;
    } else {
      p.y = ly; p.lock += g.soft ? dt * 3 : dt;
      if (p.lock >= LOCK_MS) lockPair(g);
    }
  } else {
    g.t -= dt;
    if (g.t <= 0) next(g);
  }
}

function lockPair(g) {
  const p = g.cur, [cx, cy] = childPos(p), py = Math.round(p.y);
  if (py >= 0) g.b[py][p.x] = p.a;
  if (cy >= 0) g.b[cy][cx] = p.b;
  g.cur = null; g.pairs++;
  g.lv = 1 + Math.floor(g.pairs / PAIRS_PER_LV);
  g.ev.push({ k: 'lock' });
  settle(g);
}

// fait tomber les gelées en l'air ; renvoie vrai si quelque chose a bougé
function gravity(g) {
  g.falling = [];
  let far = 0;
  for (let x = 0; x < COLS; x++) {
    let w = ROWS - 1;
    for (let y = ROWS - 1; y >= 0; y--) {
      const c = g.b[y][x]; if (!c) continue;
      if (w !== y) { g.b[w][x] = c; g.b[y][x] = 0; g.falling.push({ x, y: w, from: y, c }); far = Math.max(far, w - y); }
      w--;
    }
  }
  return far;
}
// groupes de 4 gelées ou plus (lignes visibles seulement)
export function findGroups(b) {
  const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false)), out = [];
  for (let y = 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = b[y][x]; if (!c || seen[y][x]) continue;
    const cells = [], st = [[x, y]]; seen[y][x] = true;
    while (st.length) {
      const [cx, cy] = st.pop(); cells.push([cx, cy]);
      for (const [dx, dy] of OFF) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || nx >= COLS || ny < 1 || ny >= ROWS || seen[ny][nx] || b[ny][nx] !== c) continue;
        seen[ny][nx] = true; st.push([nx, ny]);
      }
    }
    if (cells.length >= 4) out.push({ c, cells });
  }
  return out;
}

// après une pose ou un éclatement : d'abord la chute, puis les groupes
function settle(g) {
  const far = gravity(g);
  if (far) { g.phase = 'drop'; g.t = g.t0 = 80 + far * ROW_MS; return; }
  pop(g);
}
function pop(g) {
  const groups = findGroups(g.b);
  if (!groups.length) { endChain(g); return; }
  g.chain++;
  const n = groups.reduce((s, gr) => s + gr.cells.length, 0);
  const colors = new Set(groups.map((gr) => gr.c)).size;
  const bonus = CHAIN_POW[Math.min(g.chain, CHAIN_POW.length) - 1] + COLOR_BONUS[colors - 1] + groups.reduce((s, gr) => s + groupBonus(gr.cells.length), 0);
  const pts = 10 * n * Math.min(999, Math.max(1, bonus));
  g.score += pts; g.popped += n; g.groups += groups.length; g.br += groups.length;
  if (g.chain > g.bestChain) g.bestChain = g.chain;
  g.popping = groups;
  const cx = groups[0].cells.reduce((s, c) => s + c[0], 0) / groups[0].cells.length, cy = groups[0].cells.reduce((s, c) => s + c[1], 0) / groups[0].cells.length;
  g.ev.push({ k: 'pop', chain: g.chain, n, pts, groups: groups.length, x: cx, y: cy, c: groups[0].c });
  g.phase = 'pop'; g.t = g.t0 = POP_MS;
}
function endChain(g) {
  if (g.chain >= 2) { const b = chainBr(g.chain); g.br += b; g.ev.push({ k: 'chain', chain: g.chain, br: b }); }
  if (g.chain >= 1 && g.b.every((row) => row.every((c) => !c))) {
    g.score += ALL_CLEAR_PTS; g.br += ALL_CLEAR_BR; g.allClears++; g.ev.push({ k: 'allclear' });
  }
  g.popping = []; g.falling = [];
  spawn(g);
}
function next(g) {
  if (g.phase === 'drop') { g.falling = []; pop(g); return; }
  if (g.phase === 'pop') {
    for (const gr of g.popping) for (const [x, y] of gr.cells) g.b[y][x] = 0;
    g.popping = [];
    settle(g);
  }
}

// hauteur du tas sous la case d'arrivée (pour l'alerte)
export function danger(g) { const t = Math.min(topOf(g, SPAWN_X), topOf(g, SPAWN_X - 1) + 1, topOf(g, SPAWN_X + 1) + 1); return t <= 3; }
