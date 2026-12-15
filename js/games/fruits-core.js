// Fusion de fruits — règles et physique, sans DOM (testable avec node).
// On lâche des fruits dans une caisse : deux fruits identiques qui se touchent fusionnent en un fruit plus gros,
// de la myrtille jusqu'au durian. Deux durians qui se touchent font le Festin du Roi Singe (ils disparaissent, gros bonus).
// La partie s'arrête quand un fruit reste au-dessus de la ligne rouge pendant 3 secondes.
// Physique : intégration de Verlet à pas fixe (1/60 s découpé en 8 sous-pas), collisions cercle-cercle et contre les
// murs résolues en position, avec un peu de frottement pour que les piles se posent sans glisser comme de l'eau.

/* ---------------- les fruits ---------------- */
// r : rayon (unités de la caisse, 400 de large) · c / c2 : couleurs (clair / foncé) · pts : points pour en créer un
export const FRUITS = [
  null,
// Chaque fruit a sa propre teinte et son propre motif, pour qu'on ne les confonde jamais (V44) :
// bleu, rouge, violet, orange, vert clair, jaune, fuchsia, vert foncé, brun, ambre, olive.
  { name: 'Myrtille', art: 'une myrtille', r: 14, c: '#6f86ff', c2: '#2633a8', pts: 0 },
  { name: 'Litchi', art: 'un litchi', r: 19, c: '#ff5a64', c2: '#a8101f', pts: 2 },
  { name: 'Fruit de la passion', art: 'un fruit de la passion', r: 25, c: '#a865e8', c2: '#4a1679', pts: 5 },
  { name: 'Kumquat', art: 'un kumquat', r: 31, c: '#ffa13a', c2: '#e05a00', pts: 10 },
  { name: 'Citron vert', art: 'un citron vert', r: 38, c: '#b6f26a', c2: '#4fa51e', pts: 18 },
  { name: 'Mangue', art: 'une mangue', r: 46, c: '#ffe866', c2: '#f2b100', pts: 30 },
  { name: 'Fruit du dragon', art: 'un fruit du dragon', r: 55, c: '#ff5fb8', c2: '#b0156a', pts: 50 },
  { name: 'Avocat', art: 'un avocat', r: 65, c: '#4f9a3c', c2: '#1d4a17', pts: 80 },
  { name: 'Noix de coco', art: 'une noix de coco', r: 76, c: '#a8714a', c2: '#4e2c16', pts: 120 },
  { name: 'Ananas', art: 'un ananas', r: 88, c: '#e8cc6a', c2: '#7d5410', pts: 180 },
  { name: 'Durian', art: 'un durian', r: 101, c: '#c8cf55', c2: '#6c7418', pts: 260 },
];
export const MAX_LV = FRUITS.length - 1;
export const FEAST_PTS = 600; // deux durians : Festin du Roi Singe

/* ---------------- la caisse ---------------- */
export const W = 400, H = 560;  // intérieur de la caisse
export const LINE = 96;          // ligne rouge (depuis le haut)
export const DROP_Y = 46;        // hauteur où le fruit est lâché
export const DANGER_MS = 3000;   // temps au-dessus de la ligne avant la fin
const GRAV = 2400;               // unités / s²
export const STEP = 1000 / 60;   // pas fixe (ms)
const SUB = 8, HS = 1 / 60 / SUB;
const DAMP = 0.9995;             // amortissement de l'air (par sous-pas)
const REST = 0.12;               // rebond contre les murs
const MU = 0.035;                // frottement entre fruits (par sous-pas)
const FLOOR_MU = 0.06;           // frottement sur le fond et les côtés
const GRACE_MS = 1100;           // un fruit qui vient d'être lâché ne compte pas pour la ligne rouge

/* ---------------- modes et barème ---------------- */
// time : durée en secondes (0 = sans limite) · cd : délai entre deux lâchers (ms)
export const MODES = [
  { key: 'classic', time: 0, cd: 650 },
  { key: 'rush', time: 120, cd: 550 },
];
// Palier en Brundles selon le plus gros fruit atteint (non cumulatif : seul le plus haut compte)
export const PALIER = [0, 0, 0, 0, 0, 0, 5, 10, 20, 40, 80, 150];
export const FEAST_BR = 150;     // Brundles par Festin du Roi Singe
export const DIV = 50;           // points par Brundle
export const rewardOf = (top, score, feasts = 0) => (PALIER[Math.min(top, MAX_LV)] || 0) + feasts * FEAST_BR + Math.floor(score / DIV);
// multiplicateur de cascade : fusions provoquées par le même lâcher (×1, ×1,1… jusqu'à ×2)
export const chainMult = (n) => 1 + 0.1 * (Math.min(Math.max(n, 1), 11) - 1);

// Fruit lâché au hasard : uniquement les 5 plus petits, à chances égales (comme dans le jeu d'origine du genre)
const SPAWN_W = [0, 20, 20, 20, 20, 20];
export function spawnLevel(rnd = Math.random) {
  let t = rnd() * 100;
  for (let lv = 1; lv < SPAWN_W.length; lv++) { t -= SPAWN_W[lv]; if (t < 0) return lv; }
  return 1;
}

/* ---------------- partie ---------------- */
export function newGame(mode = 0, rnd = Math.random) {
  return {
    v: 1, mode, fruits: [], nid: 1, score: 0, top: 1, merges: 0, drops: 0, feasts: 0, ms: 0, acc: 0,
    cur: spawnLevel(rnd), next: spawnLevel(rnd), cd: 0, chain: 0, bestChain: 0, danger: 0, over: false,
    paid: { score: 0, top: 1, merges: 0, drops: 0, feasts: 0, ms: 0 },
  };
}
const mkFruit = (g, x, y, lv) => ({ id: g.nid++, x, y, px: x, py: y, lv, r: FRUITS[lv].r, a: 0, age: 0, hit: false });

// Position x autorisée pour lâcher un fruit de niveau lv
export const clampX = (x, lv) => Math.max(FRUITS[lv].r, Math.min(W - FRUITS[lv].r, x));
export const canDrop = (g) => !g.over && g.cd <= 0;

// Lâche le fruit courant en x. Renvoie le fruit lâché, ou null si c'est trop tôt.
export function drop(g, x, rnd = Math.random) {
  if (!canDrop(g)) return null;
  // décalage invisible (moins d'un pixel) : sans lui, des fruits lâchés pile au même endroit tiennent en colonne
  // parfaitement droite, en équilibre impossible
  const jit = (rnd() - 0.5) * 0.8;
  const f = mkFruit(g, clampX((+x || W / 2) + jit, g.cur), DROP_Y, g.cur);
  g.fruits.push(f);
  if (f.lv > g.top) g.top = f.lv; // un fruit lâché compte aussi pour le plus gros fruit de la partie
  g.cur = g.next; g.next = spawnLevel(rnd);
  g.drops++; g.cd = MODES[g.mode].cd; g.chain = 0;
  return f;
}

// Avance la partie de dt ms (pas fixe à l'intérieur). Renvoie les événements pour l'affichage et le son.
export function step(g, dt) {
  const ev = { merges: [], feasts: [], newTop: 0, thud: 0, over: false };
  if (g.over) return ev;
  g.acc = Math.min(g.acc + dt, STEP * 6); // au plus 6 pas d'un coup (onglet ralenti)
  while (g.acc >= STEP && !g.over) {
    g.acc -= STEP;
    tick(g, ev);
  }
  return ev;
}

function tick(g, ev) {
  let fs = g.fruits;
  g.ms += STEP; g.cd = Math.max(0, g.cd - STEP);
  for (const f of fs) {
    f.age += STEP;
    // un fruit qui vient de fusionner grossit en un éclair
    if (f.r < FRUITS[f.lv].r) f.r = Math.min(FRUITS[f.lv].r, f.r + FRUITS[f.lv].r * 0.045);
  }
  const merged = new Set();
  for (let s = 0; s < SUB; s++) {
    // intégration
    for (const f of fs) {
      if (merged.has(f.id)) continue;
      let vx = (f.x - f.px) * DAMP, vy = (f.y - f.py) * DAMP;
      const lim = Math.min(f.r * 0.4, 9); // vitesse bornée : pas de fruit qui traverse les autres ni qui s'envole
      const sp = Math.hypot(vx, vy);
      if (sp > lim) { vx *= lim / sp; vy *= lim / sp; }
      f.px = f.x; f.py = f.y;
      f.x += vx; f.y += vy + GRAV * HS * HS;
      f.a += vx / f.r;
    }
    // collisions (2 passes)
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < fs.length; i++) {
        const a = fs[i]; if (merged.has(a.id)) continue;
        for (let j = i + 1; j < fs.length; j++) {
          const b = fs[j]; if (merged.has(b.id)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, rs = a.r + b.r;
          if (dx > rs || dx < -rs || dy > rs || dy < -rs) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= rs * rs) continue;
          // même fruit : fusion
          if (a.lv === b.lv) { merge(g, a, b, merged, ev); break; }
          const d = Math.sqrt(d2) || 0.001, nx = d2 ? dx / d : 0, ny = d2 ? dy / d : 1;
          const ma = a.r * a.r, mb = b.r * b.r, wa = mb / (ma + mb), wb = ma / (ma + mb);
          const ov = Math.min(rs - d, 3); // poussée limitée par passe : un fruit qui grossit écarte les autres en douceur
          a.x -= nx * ov * wa; a.y -= ny * ov * wa;
          b.x += nx * ov * wb; b.y += ny * ov * wb;
          // frottement : on freine le glissement d'un fruit contre l'autre
          const rvx = (a.x - a.px) - (b.x - b.px), rvy = (a.y - a.py) - (b.y - b.py);
          const vn = rvx * nx + rvy * ny, tx = rvx - vn * nx, ty = rvy - vn * ny;
          a.px += tx * MU * wa; a.py += ty * MU * wa;
          b.px -= tx * MU * wb; b.py -= ty * MU * wb;
          if (!a.hit || !b.hit) { if (it === 0 && s === 0) ev.thud = Math.max(ev.thud, Math.min(1, Math.hypot(rvx, rvy) / 6)); a.hit = b.hit = true; }
        }
      }
      // murs et fond
      for (const f of fs) {
        if (merged.has(f.id)) continue;
        if (f.x < f.r) { const vx = f.x - f.px; f.x = f.r; f.px = f.x + vx * REST; f.py += (f.y - f.py) * FLOOR_MU; }
        else if (f.x > W - f.r) { const vx = f.x - f.px; f.x = W - f.r; f.px = f.x + vx * REST; f.py += (f.y - f.py) * FLOOR_MU; }
        if (f.y > H - f.r) {
          const vy = f.y - f.py;
          if (!f.hit) { ev.thud = Math.max(ev.thud, Math.min(1, vy / 6)); f.hit = true; }
          f.y = H - f.r; f.py = f.y + vy * REST; f.px += (f.x - f.px) * FLOOR_MU;
        }
      }
    }
    if (merged.size) { fs = g.fruits = g.fruits.filter((f) => !merged.has(f.id)); merged.clear(); }
  }
  finishTick(g, ev);
}

// Fusion de deux fruits identiques (ou Festin du Roi Singe pour deux durians)
function merge(g, a, b, merged, ev) {
  merged.add(a.id); merged.add(b.id);
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  g.chain++;
  g.bestChain = Math.max(g.bestChain, g.chain);
  const m = chainMult(g.chain);
  g.merges++;
  if (a.lv === MAX_LV) {
    const pts = Math.round(FEAST_PTS * m);
    g.score += pts; g.feasts++;
    ev.feasts.push({ x, y, pts, chain: g.chain });
    return;
  }
  const lv = a.lv + 1, pts = Math.round(FRUITS[lv].pts * m);
  const f = mkFruit(g, x, y, lv);
  // il garde l'élan moyen des deux fruits, et part de la taille du plus gros pour grossir sans tout projeter
  f.px = x - ((a.x - a.px) + (b.x - b.px)) / 2; f.py = y - ((a.y - a.py) + (b.y - b.py)) / 2;
  f.r = Math.max(a.r, b.r); f.age = GRACE_MS; f.hit = true;
  g.fruits.push(f);
  g.score += pts;
  if (lv > g.top) { g.top = lv; ev.newTop = lv; }
  ev.merges.push({ x, y, lv, pts, chain: g.chain, id: f.id });
}

function finishTick(g, ev) {
  // ligne rouge : un fruit posé qui dépasse en haut fait monter le danger
  let above = false;
  for (const f of g.fruits) if (f.age > GRACE_MS && f.y - f.r < LINE) { above = true; break; }
  g.danger = above ? g.danger + STEP : Math.max(0, g.danger - STEP * 2);
  // un fruit sorti de la caisse (ne devrait pas arriver) : on le retire
  for (const f of g.fruits) if (!isFinite(f.x) || !isFinite(f.y)) { f.x = W / 2; f.y = DROP_Y; f.px = f.x; f.py = f.y; }
  const limit = MODES[g.mode].time * 1000;
  if (g.danger >= DANGER_MS || (limit && g.ms >= limit)) { g.over = true; ev.over = true; }
}

// Le plus haut point de la pile (pour l'avertissement) : 0 = tout en bas, 1 = sur la ligne rouge
export function fillLevel(g) {
  let top = H;
  for (const f of g.fruits) if (f.age > GRACE_MS) top = Math.min(top, f.y - f.r);
  return Math.max(0, Math.min(1, (H - top) / (H - LINE)));
}

/* ---------------- sauvegarde ---------------- */
export function serialize(g) {
  return { v: 1, mode: g.mode, fruits: g.fruits.map((f) => [Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10, f.lv]), score: g.score, top: g.top, merges: g.merges, drops: g.drops, feasts: g.feasts, ms: Math.round(g.ms), cur: g.cur, next: g.next, bestChain: g.bestChain, paid: g.paid };
}
const okLv = (v) => Number.isInteger(v) && v >= 1 && v <= MAX_LV;
const okN = (v) => typeof v === 'number' && isFinite(v) && v >= 0;
export function restore(s, mode) {
  if (!s || s.v !== 1 || s.mode !== mode || !Array.isArray(s.fruits) || s.fruits.length > 400) return null;
  if (!okN(s.score) || !okLv(s.top) || !okN(s.merges) || !okN(s.drops) || !okN(s.feasts) || !okN(s.ms) || !okLv(s.cur) || !okLv(s.next)) return null;
  const p = s.paid || {};
  if (!okN(p.score) || !okN(p.merges) || !okN(p.drops) || !okN(p.ms) || !okN(p.feasts) || !okLv(p.top) || p.score > s.score) return null;
  const g = newGame(mode);
  for (const f of s.fruits) {
    if (!Array.isArray(f) || !okN(f[0]) || typeof f[1] !== 'number' || !isFinite(f[1]) || !okLv(f[2])) return null;
    const o = mkFruit(g, clampX(f[0], f[2]), Math.min(H - FRUITS[f[2]].r, f[1]), f[2]);
    o.age = GRACE_MS; o.hit = true;
    g.fruits.push(o);
  }
  Object.assign(g, { score: s.score, top: s.top, merges: s.merges, drops: s.drops, feasts: s.feasts, ms: s.ms, cur: s.cur, next: s.next, bestChain: s.bestChain || 0, paid: { ...p } });
  g.cd = 600; g.danger = 0;
  return g;
}
