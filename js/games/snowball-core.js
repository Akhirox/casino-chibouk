// Boule de neige — règles du jeu, sans DOM (testable avec node).
// Grille carrée : chaque case vaut null, une tuile { id, lv } ou un bloc de glace { id, ice } (ice = coups avant la fonte).
// Une tuile de niveau lv vaut 2^lv points ; deux tuiles identiques qui se rencontrent fusionnent en lv + 1.
// Les blocs de glace (mode Blizzard) ne bougent pas : les tuiles s'arrêtent contre eux.

// Progression d'hiver : nom, article (fil d'activité), couleur de la tuile, dessin SVG (viewBox 0 0 40 40, sans id).
const RND = 'stroke-linecap="round" stroke-linejoin="round"';
export const LEVELS = [
  null,
  { name: 'Flocon', art: 'un flocon', color: '#27435c', svg: `<g stroke="#fff" stroke-width="2.6" ${RND} fill="none"><path d="M20 6v28M7.9 13l24.2 14M7.9 27l24.2-14"/><path d="M16.5 8.8 20 11.5l3.5-2.7M16.5 31.2 20 28.5l3.5 2.7M8.6 18.2l4.2-1.6-.7-4.4M31.4 21.8l-4.2 1.6.7 4.4M8.6 21.8l4.2 1.6-.7 4.4M31.4 18.2l-4.2-1.6.7-4.4" stroke-width="1.8"/></g>` },
  { name: 'Boule de neige', art: 'une boule de neige', color: '#2f5878', svg: `<circle cx="20" cy="21" r="12.5" fill="#fff"/><path d="M10.5 25.5a11 11 0 0 0 18 3.5" stroke="#b9d4ea" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="15.5" cy="15.5" r="3" fill="#eef7ff"/><circle cx="24" cy="19" r="1.3" fill="#d4e6f5"/><circle cx="18" cy="24" r="1" fill="#d4e6f5"/>` },
  { name: 'Bonhomme de neige', art: 'un bonhomme de neige', color: '#346d93', svg: `<circle cx="20" cy="28.5" r="9" fill="#fff"/><circle cx="20" cy="15.5" r="6.5" fill="#fff"/><rect x="15" y="3" width="10" height="6.5" rx="1" fill="#26292e"/><rect x="12.5" y="8.5" width="15" height="2.4" rx="1.2" fill="#26292e"/><path d="M15 9.2h10" stroke="#e0353f" stroke-width="1.4"/><circle cx="17.7" cy="14.6" r="1.1" fill="#222"/><circle cx="22.3" cy="14.6" r="1.1" fill="#222"/><path d="M20 16.2l5.5 1.3-5.5 1.1z" fill="#ff8a2b"/><circle cx="20" cy="25.5" r="1.1" fill="#222"/><circle cx="20" cy="30" r="1.1" fill="#222"/><path d="M11.5 24 5 20M28.5 24l6.5-4" stroke="#7a4a28" stroke-width="1.6" stroke-linecap="round"/>` },
  { name: 'Igloo', art: 'un igloo', color: '#2f86a8', svg: `<path d="M4 32a16 16 0 0 1 32 0z" fill="#eaf6ff"/><path d="M6.5 25.5h27M10.5 19h19M15 13.8h10M20 13.8V19M13.5 19v6.5M26.5 19v6.5M9 25.5V32M31 25.5V32" stroke="#9cc3df" stroke-width="1.3" fill="none"/><path d="M14.5 32v-4.5a5.5 5.5 0 0 1 11 0V32z" fill="#21405a"/><path d="M2 32.5h36" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` },
  { name: 'Sapin', art: 'un sapin', color: '#2a8f6a', svg: `<path d="M20 3l8 10.5h-4l7.5 9.5h-5L34 33H6l7.5-10h-5l7.5-9.5h-4z" fill="#14603a"/><path d="M13.6 13.5h12.8M10.5 23h19M7.5 33h25" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><rect x="18" y="33" width="4" height="5" rx="1" fill="#7a4a28"/><path d="M20 1.5l1.2 2.4 2.6.3-1.9 1.8.5 2.6L20 7.3l-2.4 1.3.5-2.6-1.9-1.8 2.6-.3z" fill="#f5c542"/><circle cx="16" cy="18" r="1.3" fill="#ff4d5e"/><circle cx="24" cy="27" r="1.3" fill="#f5c542"/><circle cx="14" cy="29" r="1.3" fill="#5fa8ff"/>` },
  { name: 'Traîneau', art: 'un traîneau', color: '#b8424c', svg: `<path d="M5 31.5h25a5 5 0 0 0 5-5" stroke="#e7eef5" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M10 31.5v-5M25 31.5v-5" stroke="#e7eef5" stroke-width="2"/><path d="M6 26.5h25.5l2.5-11h-8l-3 5.5H8z" fill="#7a1d26"/><path d="M8 21h15" stroke="#f5c542" stroke-width="1.4"/><rect x="11" y="9" width="10" height="10" rx="1.5" fill="#3ddc84"/><path d="M16 9v10M11 14h10" stroke="#f5c542" stroke-width="1.6"/><path d="M16 9c-2-3-5-2-3 0M16 9c2-3 5-2 3 0" stroke="#f5c542" stroke-width="1.3" fill="none"/>` },
  { name: 'Pingouin', art: 'un pingouin', color: '#36506e', svg: `<ellipse cx="20" cy="21.5" rx="10.5" ry="13.5" fill="#1a222d"/><ellipse cx="20" cy="25" rx="6.8" ry="9.5" fill="#fff"/><path d="M9.8 20c-3 3-3.5 7-2.5 9M30.2 20c3 3 3.5 7 2.5 9" stroke="#1a222d" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="16.8" cy="15" r="2" fill="#fff"/><circle cx="23.2" cy="15" r="2" fill="#fff"/><circle cx="17.2" cy="15.3" r="1" fill="#111"/><circle cx="22.8" cy="15.3" r="1" fill="#111"/><path d="M17.6 18.2h4.8L20 21z" fill="#ffa62b"/><path d="M13.5 35.5h5M21.5 35.5h5" stroke="#ffa62b" stroke-width="2.6" stroke-linecap="round"/>` },
  { name: 'Ours polaire', art: 'un ours polaire', color: '#6e8fb0', svg: `<circle cx="10.5" cy="10.5" r="5" fill="#f4f8fb"/><circle cx="29.5" cy="10.5" r="5" fill="#f4f8fb"/><circle cx="10.5" cy="10.5" r="2.4" fill="#cdd9e4"/><circle cx="29.5" cy="10.5" r="2.4" fill="#cdd9e4"/><circle cx="20" cy="21.5" r="13.5" fill="#f4f8fb"/><ellipse cx="20" cy="27" rx="6.5" ry="5" fill="#dde7ef"/><ellipse cx="20" cy="24.6" rx="2.8" ry="2" fill="#16181b"/><circle cx="14.6" cy="18.5" r="1.7" fill="#16181b"/><circle cx="25.4" cy="18.5" r="1.7" fill="#16181b"/><path d="M20 26.5v2M17.5 29.5q2.5 1.8 5 0" stroke="#16181b" stroke-width="1.2" fill="none" stroke-linecap="round"/>` },
  { name: 'Yéti', art: 'un yéti', color: '#4a63c9', svg: `<path d="M7 37V18a13 13 0 0 1 26 0v19l-3.2-3-3.3 3-3.2-3-3.3 3-3.2-3-3.3 3-3.2-3z" fill="#eaf3ff"/><path d="M12 7l-2.5-4.5L15 5.5M28 7l2.5-4.5L25 5.5" fill="#cfe0f5"/><path d="M12.5 19a7.5 7.5 0 0 1 15 0v4.5a7.5 7.5 0 0 1-15 0z" fill="#7fb2e5"/><circle cx="16.8" cy="18.2" r="1.6" fill="#0f1d2c"/><circle cx="23.2" cy="18.2" r="1.6" fill="#0f1d2c"/><path d="M15.5 23h9l-1.3 3.4h-6.4z" fill="#0f1d2c"/><path d="M16.8 23l1 1.8 1-1.8M21.2 23l1 1.8 1-1.8" fill="#fff"/><path d="M13 14.5l3 1.4M27 14.5l-3 1.4" stroke="#0f1d2c" stroke-width="1.3" stroke-linecap="round"/>` },
  { name: 'Avalanche', art: 'une avalanche', color: '#7a4fc0', svg: `<path d="M2 36l13.5-24 6.5 9.5 4.5-5.5L38 36z" fill="#51667d"/><path d="M15.5 12l-4.2 7.5 3-1.3 2.2 2 2.2-2 3.3 3.3zM26.5 16l-2.4 3 1.8.8 1.4-1.2 1.6 1.3z" fill="#fff"/><circle cx="27" cy="28" r="5.2" fill="#fff"/><circle cx="32.5" cy="31" r="4.4" fill="#fff"/><circle cx="22" cy="32" r="4.2" fill="#eef6ff"/><circle cx="35.5" cy="26" r="2.6" fill="#eef6ff"/><circle cx="17" cy="35" r="2.6" fill="#fff"/>` },
  { name: 'Aurore boréale', art: 'une aurore boréale', color: '#1fa58a', svg: `<path d="M3 19c6-9 10 1 16-7s10 1 18-5" stroke="#3ddc84" stroke-width="4.2" fill="none" stroke-linecap="round" opacity=".95"/><path d="M3 25.5c6-6.5 10 1.5 16-4.5s10 0 18-4" stroke="#b86bff" stroke-width="3.2" fill="none" stroke-linecap="round" opacity=".9"/><path d="M5 13c4-4 6 0 9-3" stroke="#9ff5d0" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/><circle cx="8" cy="6" r="1" fill="#fff"/><circle cx="30" cy="4" r=".9" fill="#fff"/><circle cx="22" cy="9" r=".7" fill="#fff"/><circle cx="35" cy="12" r=".8" fill="#fff"/><path d="M1 38l10-9 6 4 9-8 13 13z" fill="#e8f2ff"/>` },
  { name: 'Iceberg', art: 'un iceberg', color: '#2fa0d8', svg: `<path d="M9 24l5.5-15 4.5 5.5 3.5-8L31 24z" fill="#f0f9ff"/><path d="M14.5 9 17 24M22.5 6.5 24 24" stroke="#b9e3ff" stroke-width="1.3"/><path d="M7 24l5 11h17l4-11z" fill="#7cc8f5" opacity=".75"/><path d="M2 24h36" stroke="#e9f7ff" stroke-width="1.8" stroke-linecap="round"/><path d="M4 29c2 1 4-1 6 0M30 31c2 1 4-1 6 0" stroke="#bfe6ff" stroke-width="1.2" fill="none" stroke-linecap="round"/>` },
  { name: 'Singe des neiges', art: 'un singe des neiges', color: '#c46a3c', svg: `<circle cx="7" cy="22" r="4" fill="#a8927b"/><circle cx="33" cy="22" r="4" fill="#a8927b"/><circle cx="20" cy="22" r="13.5" fill="#b9a58f"/><path d="M11.5 23c0-6.5 4.5-8.5 8.5-5.3 4-3.2 8.5-1.2 8.5 5.3 0 6.5-4.2 9.5-8.5 9.5s-8.5-3-8.5-9.5z" fill="#ff8a8a"/><circle cx="16.3" cy="22" r="1.5" fill="#222"/><circle cx="23.7" cy="22" r="1.5" fill="#222"/><path d="M18.5 26.5h.01M21.5 26.5h.01" stroke="#7a2a2a" stroke-width="1.4" stroke-linecap="round"/><path d="M17.5 29q2.5 1.5 5 0" stroke="#7a2a2a" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M6.5 14.5C9 6 31 6 33.5 14.5c-4-1.5-8 .8-13.5.8s-9.5-2.3-13.5-.8z" fill="#fff"/><circle cx="20" cy="6" r="3.2" fill="#fff"/>` },
  { name: 'Comète glacée', art: 'une comète glacée', color: '#d4a017', svg: `<path d="M4 5l20 20" stroke="#bfefff" stroke-width="8" stroke-linecap="round" opacity=".3"/><path d="M8 3l17 19M3 9l19 17" stroke="#e6faff" stroke-width="2" stroke-linecap="round" opacity=".8"/><circle cx="27" cy="27" r="8.5" fill="#e3f6ff"/><path d="M23 23l3 2-1 3.5 3.5-1 2.5 3" stroke="#9fd4f5" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="7" cy="31" r="1" fill="#fff"/><circle cx="34" cy="8" r="1.1" fill="#fff"/>` },
  { name: 'Planète gelée', art: 'une planète gelée', color: '#e07a1f', svg: `<circle cx="20" cy="20" r="11" fill="#bfe6ff"/><path d="M10 16.5a11 11 0 0 1 20 0c-3 1.2-6-.6-10 .2s-7 .9-10-.2z" fill="#fff"/><path d="M13 25.5c3 1.5 5-.5 8 .5s4 1 6-.5" stroke="#8fcaf0" stroke-width="1.4" fill="none" stroke-linecap="round"/><ellipse cx="20" cy="21" rx="18" ry="5" fill="none" stroke="#fff6d8" stroke-width="2.2" transform="rotate(-16 20 21)"/><circle cx="5" cy="6" r="1" fill="#fff"/><circle cx="35" cy="34" r="1" fill="#fff"/>` },
  { name: 'Galaxie givrée', art: 'une galaxie givrée', color: '#d43f8d', svg: `<path d="M20 20m-2.2 0a2.2 2.2 0 1 1 4.4 0a5.5 5.5 0 1 1-11 0a8.8 8.8 0 1 1 17.6 0a12 12 0 1 1-24 0" stroke="#fff" fill="none" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="20" r="2.4" fill="#fff6c4"/><circle cx="6" cy="7" r="1" fill="#fff"/><circle cx="34" cy="9" r="1.2" fill="#fff"/><circle cx="33" cy="33" r=".9" fill="#fff"/><circle cx="8" cy="33" r=".8" fill="#fff"/>` },
  { name: 'Étoile polaire', art: 'l\'étoile polaire', color: '#f5c542', svg: `<path d="M20 1.5l4.3 13 13.7.4-10.9 8.3 3.9 13.1L20 28.4l-11 7.9 3.9-13.1L2 14.9l13.7-.4z" fill="#fff8d0" stroke="#fff" stroke-width="1" stroke-linejoin="round"/><circle cx="20" cy="19" r="4" fill="#fff"/>` },
  { name: 'Roi Singe de l\'hiver', art: 'le Roi Singe de l\'hiver', color: '#ffb400', svg: `<circle cx="7" cy="24" r="4" fill="#7a4a28"/><circle cx="33" cy="24" r="4" fill="#7a4a28"/><circle cx="20" cy="24" r="13" fill="#7a4a28"/><path d="M12 25c0-6 4.2-8 8-5 3.8-3 8-1 8 5 0 6-3.8 9-8 9s-8-3-8-9z" fill="#f0c597"/><circle cx="16.5" cy="24" r="1.5" fill="#1b1b1b"/><circle cx="23.5" cy="24" r="1.5" fill="#1b1b1b"/><path d="M17 29.5q3 2 6 0" stroke="#5a321a" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M9 13 11 3l5 6 4-7 4 7 5-6 2 10z" fill="#f5c542" stroke="#8a5a00" stroke-width="1" stroke-linejoin="round"/><circle cx="20" cy="9" r="1.5" fill="#5fa8ff"/>` },
];
export const MAX_NAMED = LEVELS.length - 1;

// Infos d'un niveau (au-delà du dernier dessin : on garde le dernier, avec un ×2, ×4…)
export function levelInfo(lv) {
  if (lv <= MAX_NAMED) return LEVELS[lv];
  const L = LEVELS[MAX_NAMED], k = 2 ** (lv - MAX_NAMED);
  return { ...L, name: `${L.name} ×${k}`, art: `${L.art} ×${k}` };
}
export const valueOf = (lv) => 2 ** lv;
// valeur abrégée pour la tuile : 2, 64, 1024, 16k…
export const shortValue = (lv) => { const v = valueOf(lv); return v >= 1e6 ? Math.round(v / 1048576) + 'M' : v >= 1e4 ? Math.round(v / 1024) + 'k' : String(v); };

/* ---------------- modes et barème ---------------- */
// n : taille de la grille · ice : un bloc de glace tous les `ice` coups · iceTtl : coups avant la fonte · div : points par Brundle
// shift : la grille 5 × 5 laisse monter d'un niveau de plus, son palier est donc décalé d'un cran
export const MODES = [
  { key: 'classic', n: 4, ice: 0, iceTtl: 0, div: 100, shift: 0 },
  { key: 'blizzard', n: 5, ice: 25, iceTtl: 10, div: 150, shift: 1 },
];
// Palier en Brundles selon la plus grosse tuile atteinte (non cumulatif : seul le plus haut compte)
export const PALIER = [0, 0, 0, 0, 0, 0, 5, 10, 20, 40, 80, 150, 250, 400, 600, 900, 1200];
export const palierOf = (mode, lv) => PALIER[Math.max(0, Math.min(lv - MODES[mode].shift, PALIER.length - 1))] || 0;
// Brundles d'une partie : palier de la plus grosse tuile + 1 par tranche de 100 points (150 en Blizzard)
export const rewardOf = (mode, top, score) => palierOf(mode, top) + Math.floor(score / MODES[mode].div);

/* ---------------- grille ---------------- */
export const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export const makeGrid = (n) => Array.from({ length: n }, () => new Array(n).fill(null));
export const cloneGrid = (g) => g.map((r) => r.map((c) => (c ? { ...c } : null)));
export function emptyCells(g) {
  const out = [];
  g.forEach((r, y) => r.forEach((c, x) => { if (!c) out.push([x, y]); }));
  return out;
}
export function maxLevel(g) {
  let m = 0;
  for (const r of g) for (const c of r) if (c && !c.ice && c.lv > m) m = c.lv;
  return m;
}
// Encore un coup possible ? (une case vide, ou deux tuiles identiques côte à côte)
export function canMove(g) {
  const n = g.length;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = g[y][x];
    if (!c) return true;
    if (c.ice) continue;
    const r = x + 1 < n && g[y][x + 1], d = y + 1 < n && g[y + 1][x];
    if (r && !r.ice && r.lv === c.lv) return true;
    if (d && !d.ice && d.lv === c.lv) return true;
  }
  return false;
}

// Glissement de toute la grille dans une direction. Ne modifie pas g.
// Renvoie { moved, grid, moves: [{ id, x, y, tx, ty, die }], merges: [{ id, lv, x, y, from: [id, id] }], gained }
// (die : la tuile disparaît dans une fusion une fois arrivée). Chaque tuile ne fusionne qu'une fois par coup.
export function slide(g, dir, newId) {
  const n = g.length, [dx, dy] = DIRS[dir];
  const out = makeGrid(n), moves = [], merges = [];
  let gained = 0, moved = false;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] && g[y][x].ice) out[y][x] = { ...g[y][x] };
  for (let i = 0; i < n; i++) {
    // cases de la ligne (ou colonne), en partant du bord vers lequel on pousse
    const line = [];
    for (let k = 0; k < n; k++) line.push([dx ? (dx > 0 ? n - 1 - k : k) : i, dy ? (dy > 0 ? n - 1 - k : k) : i]);
    let t = 0, last = null;
    for (let k = 0; k < n; k++) {
      const [x, y] = line[k], c = g[y][x];
      if (!c) continue;
      if (c.ice) { t = k + 1; last = null; continue; } // la glace coupe la ligne en deux
      if (last && !last.merged && last.lv === c.lv) {
        const [tx, ty] = line[last.k], lv = c.lv + 1, nt = { id: newId(), lv };
        out[ty][tx] = nt;
        last.mv.die = true;
        moves.push({ id: c.id, x, y, tx, ty, die: true });
        merges.push({ id: nt.id, lv, x: tx, y: ty, from: [last.mv.id, c.id] });
        gained += valueOf(lv); moved = true; last.merged = true;
        continue;
      }
      const [tx, ty] = line[t];
      out[ty][tx] = { ...c };
      const mv = { id: c.id, x, y, tx, ty };
      moves.push(mv);
      if (tx !== x || ty !== y) moved = true;
      last = { lv: c.lv, k: t, merged: false, mv }; t++;
    }
  }
  return { moved, grid: out, moves, merges, gained };
}

// Nouvelle petite tuile dans une case vide : 90 % niveau 1, 10 % niveau 2
export function spawnTile(g, rnd, newId) {
  const free = emptyCells(g);
  if (!free.length) return null;
  const [x, y] = free[Math.floor(rnd() * free.length)];
  const t = { id: newId(), lv: rnd() < 0.9 ? 1 : 2 };
  g[y][x] = t;
  return { ...t, x, y };
}
export function placeIce(g, rnd, newId, ttl) {
  const free = emptyCells(g);
  if (!free.length) return null;
  const [x, y] = free[Math.floor(rnd() * free.length)];
  const t = { id: newId(), ice: ttl };
  g[y][x] = t;
  return { ...t, x, y };
}
// La glace fond d'un cran à chaque coup ; renvoie les blocs fondus
export function tickIce(g) {
  const melted = [];
  g.forEach((r, y) => r.forEach((c, x) => { if (c && c.ice) { c.ice--; if (c.ice <= 0) { melted.push({ id: c.id, x, y }); r[x] = null; } } }));
  return melted;
}
function removeIce(g) {
  const out = [];
  g.forEach((r, y) => r.forEach((c, x) => { if (c && c.ice) { out.push({ id: c.id, x, y }); r[x] = null; } }));
  return out;
}

/* ---------------- partie ---------------- */
// paid : ce qui a déjà été payé (on paie en quittant la page en cours de partie, puis le reste à la fin)
export function newGame(mode, rnd = Math.random) {
  const m = MODES[mode];
  const s = { v: 1, mode, n: m.n, grid: makeGrid(m.n), score: 0, moves: 0, merges: 0, top: 0, nid: 1, ms: 0, over: false, pb: false,
    paid: { score: 0, top: 0, merges: 0, moves: 0, ms: 0 } };
  const id = () => s.nid++;
  spawnTile(s.grid, rnd, id); spawnTile(s.grid, rnd, id);
  s.top = maxLevel(s.grid);
  return s;
}

// Joue un coup. Renvoie null si rien ne bouge, sinon le détail pour l'animation :
// { moves, merges, gained, spawned, ice, melted, cracked, newTop }
export function play(s, dir, rnd = Math.random) {
  if (s.over || !DIRS[dir]) return null;
  const m = MODES[s.mode], id = () => s.nid++;
  const r = slide(s.grid, dir, id);
  if (!r.moved) return null;
  s.grid = r.grid; s.score += r.gained; s.moves++; s.merges += r.merges.length;
  const melted = tickIce(s.grid);
  const spawned = spawnTile(s.grid, rnd, id);
  const ice = m.ice && s.moves % m.ice === 0 ? placeIce(s.grid, rnd, id, m.iceTtl) : null;
  const prev = s.top;
  s.top = Math.max(s.top, maxLevel(s.grid));
  // bloqué mais de la glace sur la grille : elle craque, la partie continue
  let cracked = [];
  if (!canMove(s.grid)) {
    cracked = removeIce(s.grid);
    if (!canMove(s.grid)) s.over = true;
  }
  return { moves: r.moves, merges: r.merges, gained: r.gained, spawned, ice, melted, cracked, newTop: s.top > prev ? s.top : 0 };
}

// Vérifie qu'une partie sauvegardée est bien formée (sauvegarde du navigateur, possiblement abîmée)
export function validGame(s, mode) {
  try {
    if (!s || s.v !== 1 || s.mode !== mode || s.n !== MODES[mode].n || !Array.isArray(s.grid) || s.grid.length !== s.n) return false;
    let maxId = 0;
    for (const r of s.grid) {
      if (!Array.isArray(r) || r.length !== s.n) return false;
      for (const c of r) if (c) {
        if (!(c.id > 0)) return false;
        if (c.ice ? !(c.ice >= 1 && c.ice <= 99) : !(Number.isInteger(c.lv) && c.lv >= 1 && c.lv <= 30)) return false;
        maxId = Math.max(maxId, c.id);
      }
    }
    if (!(s.nid > maxId) || !(s.score >= 0) || !s.paid || s.over) return false;
    return true;
  } catch { return false; }
}
