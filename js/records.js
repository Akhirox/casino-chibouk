// Records : le meilleur joueur de chaque mini-jeu détient le record. Records absolus seulement (pas de moyenne,
// pas de jeux de casino), départagés au centième de seconde puis par la date : deux joueurs ne peuvent pas avoir
// le même record. Chaque record détenu donne un tag honorifique sur le profil et +5 % sur les gains des mini-jeux
// et des défis de la jungle (au plus +50 %).
//
// Chaque joueur garde son meilleur résultat par jeu dans stats.rec[jeu] = { l, v, t, at } :
//   l  : niveau (le plus dur l'emporte), v : score (ou nombre de coups, plus petit = mieux pour le Memory),
//   t  : chrono en ms, arrondi au centième (plus petit = mieux), at : date du record (le premier l'emporte).
// Les anciens records (avant le chrono) restent valables tant que personne ne fait mieux (« legacy »).
// Calculé à partir de la liste des joueurs déjà gardée pour les classements (aucune lecture en plus).
//
// V42 : les records sont remis à zéro à chaque saison. Seuls comptent les résultats datés de la saison en cours
// (en saison 1, tout compte, anciens records compris). Au passage de saison, les meilleurs résultats de la saison
// qui se termine sont gardés dans l'archive (p.seasons[n].rec) : c'est le palmarès du Panthéon, et le podium de
// chaque mini-jeu y gagne un bonus sur ce jeu pendant toute la saison suivante (LEGEND_BONUS).
import { esc, fmt } from './ui.js';
import { icon } from './art.js';
import { parisDate } from './wallet.js';
import { current, seasonAt, seasonByN, seasonOfProfile, onArchive } from './season.js';

export const RECORD_BONUS = 0.05, RECORD_CAP = 0.5;
// Podium d'un mini-jeu à la saison passée : bonus sur les gains de CE jeu pendant toute la saison suivante
export const LEGEND_BONUS = [0.25, 0.15, 0.10];
const S = (s, k) => (s && s[k]) || 0;
const LV = ['Facile', 'Moyen', 'Difficile'];

// Chrono au centième : « 23,47 s », « 1 min 02,35 »
export function fmtCs(ms) {
  if (!(ms >= 0) || !isFinite(ms)) return '—';
  const cs = Math.round(ms / 10), m = Math.floor(cs / 6000), sec = Math.floor((cs % 6000) / 100), c = cs % 100;
  const sc = `${m ? String(sec).padStart(2, '0') : sec},${String(c).padStart(2, '0')}`;
  return m ? `${m} min ${sc}` : `${sc} s`;
}
const oldTime = (sec) => { const m = Math.floor(sec / 60), x = Math.round(sec % 60); return m ? `${m} min ${String(x).padStart(2, '0')}` : `${x} s`; };

// ——— types de records ———
// quiz : niveau, bonnes réponses, chrono total (somme des temps de réponse)
const quiz = (k, name, levels, n = 10) => ({
  k, name, levels,
  legacy: (s) => { // anciens sans-faute (sans chrono)
    for (let i = levels.length - 1; i >= 0; i--) if (levels[i].stat ? S(s, k + levels[i].stat + 'Perfect') : S(s, k + 'Perfect')) return { l: i, v: n };
    return null;
  },
  txt: (e) => `${e.v}/${n}${e.t != null ? ` en ${fmtCs(e.t)}` : ''}`,
});
// meilleur temps par niveau (puzzles)
const timeRec = (k, name, levels, keyOf) => ({
  k, name, levels: levels.map((label) => ({ label })),
  legacy: (s) => { for (let i = levels.length - 1; i >= 0; i--) { const v = S(s, keyOf(i)); if (v) return { l: i, v: 0, t: v * 1000, old: 1 }; } return null; },
  txt: (e) => (e.old ? oldTime(e.t / 1000) : fmtCs(e.t)),
});
// compteur (plus grand = mieux), départagé par la date à laquelle il a été atteint
const count = (k, name, stat, txt) => ({ k, name, count: stat, legacy: (s) => (S(s, stat) ? { v: S(s, stat) } : null), txt: (e) => txt(e.v) });

export const RECORD_CATS = [
  quiz('quiz', 'Calcul mental', [{ label: 'Facile', stat: 'Easy' }, { label: 'Moyen', stat: 'Medium' }, { label: 'Difficile', stat: 'Hard' }]),
  quiz('capitals', 'Capitales', [{ label: 'Facile' }, { label: 'Expert', stat: 'Expert' }]),
  quiz('flags', 'Drapeaux', [{ label: 'Facile' }, { label: 'Expert', stat: 'Expert' }]),
  quiz('movies', 'Quiz ciné', [{ label: '' }]),
  quiz('geo', 'Géographie', [{ label: 'Facile', stat: 'Easy' }, { label: 'Moyen', stat: 'Medium' }, { label: 'Difficile', stat: 'Hard' }]),
  quiz('culture', 'Culture G', [{ label: '', stat: 'Expert' }]),
  { k: 'higher', name: 'Plus ou moins', legacy: (s) => (S(s, 'higherBest') ? { v: S(s, 'higherBest') } : null), txt: (e) => `série de ${e.v}${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  count('motus', 'Mot du jour', 'motusBestStreak', (v) => `${v} jour${v > 1 ? 's' : ''} de suite`),
  count('pinpoint', 'Pinpoint', 'pinpointClue1', (v) => `${fmt(v)} trouvée${v > 1 ? 's' : ''} dès le 1er indice`),
  timeRec('queens', 'Queens', ['7×7', '8×8', '9×9'], (i) => 'queensBest' + (7 + i)),
  timeRec('tango', 'Tango', LV, (i) => 'tangoBest' + i),
  timeRec('sudoku', 'Sudoku', LV, (i) => 'sudokuBest' + i),
  timeRec('demineur', 'Démineur', LV, (i) => 'demineurBest' + i),
  timeRec('crossword', 'Mots croisés', LV, (i) => 'crosswordBest' + i),
  { k: 'memory', name: 'Memory', low: true, levels: LV.map((label) => ({ label })),
    legacy: (s) => { for (let i = 2; i >= 0; i--) if (S(s, 'memoryBest' + i)) return { l: i, v: S(s, 'memoryBest' + i) }; return null; },
    txt: (e) => `${e.v} coups${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'snake', name: 'Snake', levels: LV.map((label) => ({ label })),
    legacy: (s) => { for (let i = 2; i >= 0; i--) if (S(s, 'snakeBest' + i)) return { l: i, v: S(s, 'snakeBest' + i) }; return null; },
    txt: (e) => `${e.v} banane${e.v > 1 ? 's' : ''}${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'snowball', name: 'Boule de neige (Classique)', txt: (e) => `${fmt(e.v)} points${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'fruits', name: 'Fusion de fruits (Classique)', txt: (e) => `${fmt(e.v)} points${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'gelees', name: 'Gelées', txt: (e) => `${fmt(e.v)} points${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'billes', name: 'Billes du temple', txt: (e) => `${fmt(e.v)} points${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'tetris', name: 'Tetris (Challenge)', txt: (e) => `${fmt(e.v)} points${e.t != null ? ` en ${fmtCs(e.t)}` : ''}` },
  { k: 'typing', name: 'Frappe éclair', levels: ['Facile', 'Normal', 'Difficile'].map((label) => ({ label })),
    legacy: (s) => { for (let i = 2; i >= 0; i--) if (S(s, 'typingBest' + i)) return { l: i, v: S(s, 'typingBest' + i) }; return null; },
    txt: (e) => `${e.v} mots/min${e.t != null ? `, dernier à ${fmtCs(e.t)}` : ''}` },
  count('breaker', 'Casse-briques', 'breakerLevels', (v) => `${fmt(v)} niveaux`),
];
const CAT = Object.fromEntries(RECORD_CATS.map((c) => [c.k, c]));
export const recordCat = (k) => CAT[k];

// ——— comparaison ———
const tOf = (e) => (e.t != null && isFinite(e.t) ? e.t : Infinity);
// > 0 si a est meilleur que b (niveau, puis score, puis chrono ; sans la date)
function cmpCore(c, a, b) {
  if (!a || !b) return a ? 1 : b ? -1 : 0;
  if ((a.l || 0) !== (b.l || 0)) return (a.l || 0) - (b.l || 0);
  if ((a.v || 0) !== (b.v || 0)) return c.low ? (b.v || 0) - (a.v || 0) : (a.v || 0) - (b.v || 0);
  const ta = tOf(a), tb = tOf(b);
  if (ta !== tb) return ta < tb ? 1 : -1;
  return 0;
}
// avec la date : le premier à l'avoir fait l'emporte (les anciens records, sans date, comptent comme les plus anciens)
const cmpFull = (c, a, b) => cmpCore(c, a, b) || ((b.at || 0) - (a.at || 0));

// Saison d'un résultat (date du record, heure de Paris) ; les anciens records sans date sont de la saison 1
const seasonOfEntry = (e) => (e && e.at ? seasonAt(parisDate(new Date(e.at))).n : 1);
// meilleur résultat d'un joueur pour la saison n (par défaut la saison en cours)
export function entryOf(c, s, n = current().n) {
  if (typeof c === 'string') c = CAT[c];
  if (n > 1) { const r = s && s.rec && s.rec[c.k]; return r && seasonOfEntry(r) === n ? r : null; } // V42 : records de la saison seulement
  const r = s && s.rec && s.rec[c.k];
  let old = null; try { old = c.legacy ? c.legacy(s || {}) : null; } catch {}
  if (!r) return old;
  if (!old) return r;
  return cmpCore(c, old, r) > 0 ? old : r;
}
export const entryText = (c, e) => {
  if (typeof c === 'string') c = CAT[c];
  if (!e) return '';
  const lab = c.levels && c.levels.length > 1 && c.levels[e.l || 0] ? ` (${c.levels[e.l || 0].label.toLowerCase()})` : '';
  return c.txt(e) + lab;
};
// valeur numérique pour trier un tableau (classement des mini-jeux)
export function entrySort(c, e) {
  if (!e) return -1;
  const v = c.low ? 1e5 - Math.min(1e5, e.v || 0) : Math.min(9.99e6, (e.v || 0)); // jusqu'à 10 millions (score de Tetris)
  return (e.l || 0) * 1e15 + v * 1e8 + (1e8 - Math.min(1e8 - 1, tOf(e) === Infinity ? 1e8 - 1 : tOf(e)));
}

// Nouveau résultat : gardé s'il bat le meilleur du joueur. e = { l, v, t (ms) }.
// Renvoie { pb (record perso battu), best (meilleur du joueur), holder (détenteur actuel, autre que soi) }
export function submitRecord(wallet, k, e) {
  const c = CAT[k];
  if (!c || !wallet) return { pb: false };
  const s = wallet.stats;
  e = { l: e.l || 0, v: e.v || 0, ...(e.t != null && isFinite(e.t) ? { t: Math.max(0, Math.round(e.t / 10) * 10) } : {}), at: Date.now() };
  const cur = entryOf(c, s);
  const pb = !cur || cmpCore(c, e, cur) > 0;
  if (pb) { s.rec = { ...(s.rec || {}), [k]: e }; recompute(); }
  return { pb, best: pb ? e : cur, prev: cur };
}
// Compteurs (série au Mot du jour, Pinpoint, casse-briques) : date à laquelle la valeur a été atteinte
// À partir de la saison 2, la valeur ne compte que ce qui a été fait pendant la saison : compteurs moins leur valeur
// au passage de saison (p.sst.c), et pour le Mot du jour la série en cours, limitée aux jours de la saison.
let counterSeen = null;
const DAY = 86400000;
const seasonDays = () => Math.floor((Date.parse(parisDate() + 'T12:00:00Z') - Date.parse(current().from + 'T12:00:00Z')) / DAY) + 1;
function counterValue(c, p) {
  const st = p.stats || {};
  if (current().n === 1) return S(st, c.count);
  if (c.k === 'motus') return Math.min(S(st, 'motusStreak'), seasonDays());
  return Math.max(0, S(st, c.count) - S(p.sst && p.sst.c, c.count));
}
export function trackCounters(wallet) {
  const snap = () => Object.fromEntries(RECORD_CATS.filter((c) => c.count).map((c) => [c.k, counterValue(c, wallet.p)]));
  counterSeen = snap();
  return wallet.on(() => {
    let changed = false;
    for (const c of RECORD_CATS) {
      if (!c.count) continue;
      const v = counterValue(c, wallet.p), cur = entryOf(c, wallet.stats);
      if (v > (counterSeen[c.k] || 0) && (!cur || v > (cur.v || 0))) { wallet.stats.rec = { ...(wallet.stats.rec || {}), [c.k]: { v, at: Date.now() } }; changed = true; }
      counterSeen[c.k] = v;
    }
    if (changed) recompute();
  });
}

// ——— saisons passées : palmarès et podiums ———
// Meilleurs résultats d'un profil pour la saison n (gardés dans son archive au passage de saison)
export function recSnap(st, n) {
  const out = {};
  for (const c of RECORD_CATS) { const e = entryOf(c, st || {}, n); if (e && ((e.v || 0) > 0 || e.t != null)) out[c.k] = e; }
  return out;
}
onArchive((p, a, n) => { a.rec = recSnap(p.stats, n); });
// Résultat d'un joueur dans un mini-jeu pour une saison terminée : son archive, ou son profil figé s'il n'est pas revenu depuis
export function pastEntry(c, r, n) {
  const a = r.seasons && r.seasons[n];
  if (a) return a.rec ? a.rec[c.k] || null : null;
  return seasonOfProfile(r) === n ? entryOf(c, r.stats || {}, n) : null;
}
// Podium de chaque mini-jeu pour la saison n : [{ c, top: [{ uid, pseudo, e, txt, bonus }] }]
export function seasonPodiums(rows, n) {
  const last = n === current().n - 1;
  return RECORD_CATS.map((c) => {
    const list = [];
    for (const r of rows || []) {
      if (r.banned) continue;
      const e = pastEntry(c, r, n);
      if (e && ((e.v || 0) > 0 || e.t != null)) list.push({ uid: r.uid, pseudo: r.pseudo, r, e });
    }
    list.sort((a, b) => cmpFull(c, b.e, a.e) || (String(a.uid) < String(b.uid) ? -1 : 1));
    return { c, top: list.slice(0, 3).map((x, i) => ({ ...x, txt: entryText(c, x.e), bonus: last ? LEGEND_BONUS[i] || 0 : 0 })) };
  }).filter((x) => x.top.length);
}
// Nombre de records (1re place) par joueur pour la saison n, du plus titré au moins titré
export function seasonKings(pods) {
  const by = new Map();
  for (const x of pods) { const t = x.top[0]; const k = by.get(t.uid) || { uid: t.uid, pseudo: t.pseudo, r: t.r, n: 0, games: [] }; k.n++; k.games.push(x.c.name); by.set(t.uid, k); }
  return [...by.values()].sort((a, b) => b.n - a.n || a.pseudo.localeCompare(b.pseudo));
}

// ——— détenteurs ———
let holders = new Map(); // k → { uid, pseudo, txt, e }
let legends = new Map(); // k → { rank, bonus } : podiums du joueur connecté à la saison passée
let myUid = null, lastRows = null;
const subs = new Set();
export function onRecords(cb) { subs.add(cb); return () => subs.delete(cb); }
// Recalcul à partir de la liste des joueurs (appelé à chaque relecture de la liste)
export function setRecordPlayers(rows, uid) { myUid = uid; lastRows = rows; recompute(); }
function recompute() {
  if (!lastRows) return;
  const next = new Map();
  for (const c of RECORD_CATS) {
    let best = null;
    for (const p of lastRows) {
      if (p.banned) continue;
      const e = entryOf(c, p.stats || {});
      if (!e || !((e.v || 0) > 0 || e.t != null)) continue;
      const d = best ? cmpFull(c, e, best.e) : 1;
      if (d > 0 || (d === 0 && String(p.uid) < String(best.uid))) best = { uid: p.uid, pseudo: p.pseudo, e, txt: entryText(c, e) };
    }
    if (best) next.set(c.k, best);
  }
  holders = next;
  // podiums de la saison passée (figés : ne changent plus)
  const prev = current().n - 1, lg = new Map();
  if (prev >= 1 && myUid) for (const x of seasonPodiums(lastRows, prev)) { const i = x.top.findIndex((t) => t.uid === myUid); if (i >= 0 && x.top[i].bonus > 0) lg.set(x.c.k, { rank: i + 1, bonus: x.top[i].bonus }); }
  legends = lg;
  subs.forEach((cb) => { try { cb(); } catch (e) { console.error(e); } });
}
export const recordsOf = (uid) => RECORD_CATS.filter((c) => holders.get(c.k) && holders.get(c.k).uid === uid).map((c) => ({ ...c, txt: holders.get(c.k).txt }));
export const recordHolder = (k) => holders.get(k) || null;
// bonus du joueur connecté : +5 % par record, au plus +50 %
export const recordBonus = () => (myUid ? Math.min(RECORD_CAP, RECORD_BONUS * recordsOf(myUid).length) : 0);
export const recordCount = () => (myUid ? recordsOf(myUid).length : 0);
// bonus « podium de la saison passée » du joueur connecté sur ce mini-jeu (0 sinon)
export const legendOf = (game) => legends.get(game) || null;
export const legendBonus = (game) => { const l = legends.get(game); return l ? l.bonus : 0; };
export const legendList = () => RECORD_CATS.filter((c) => legends.get(c.k)).map((c) => ({ c, ...legends.get(c.k) }));
const ORD = (r) => (r === 1 ? '1er' : r + 'e');
export const legendText = (l) => `${ORD(l.rank)} de la saison ${current().n - 1} : +${Math.round(l.bonus * 100)} % sur ce jeu`;

// Ligne « record » d'un jeu (page du jeu) : détenteur et meilleur résultat du joueur
export function recordLineHTML(k, wallet) {
  const c = CAT[k];
  if (!c) return '';
  const h = holders.get(k), mine = entryOf(c, wallet.stats);
  const me = h && h.uid === wallet.uid;
  const lg = legends.get(k), lgHTML = lg ? `<small class="gl-legend">${icon('medal')}${esc(legendText(lg))} toute la saison</small>` : '';
  if (!lastRows) return mine ? `<div class="gl-rec">${icon('trophy')}<div><b>Ton record : ${esc(entryText(c, mine))}</b></div></div>` : ''; // liste des joueurs pas encore lue
  return `<div class="gl-rec">${icon('trophy')}<div><b>Record : ${h ? `${esc(h.txt)} <small>par ${me ? 'toi' : esc(h.pseudo)}</small>` : 'personne pour l\'instant'}</b>
    ${!me ? `<small>Ton meilleur cette saison : ${mine ? esc(entryText(c, mine)) : '—'}</small>` : '<small>+5 % sur tes gains de mini-jeux et de défis tant que tu le gardes</small>'}${lgHTML}</div></div>`;
}
// Petit texte de fin de partie : record perso battu, et record à battre
export function recordEndHTML(k, res, wallet) {
  const c = CAT[k];
  if (!c || !res) return '';
  const h = holders.get(k);
  const mine = res.best ? entryText(c, res.best) : '';
  const top = h && h.uid !== wallet.uid ? ` Record à battre : <b>${esc(h.txt)}</b> par ${esc(h.pseudo)}.` : h ? ' <b>Tu détiens le record !</b>' : '';
  return `<span class="rec-end">${res.pb ? `Nouveau record perso : <b>${esc(mine)}</b>.` : mine ? `Ton record : ${esc(mine)}.` : ''}${top}</span>`;
}

// tags honorifiques (profil)
export function recordTagsHTML(p, max = 99) {
  const list = recordsOf(p.uid);
  if (!list.length) return '';
  const shown = list.slice(0, max);
  return `<div class="rec-tags">${shown.map((c) => `<span class="rec-tag" title="Record ${esc(c.name)} : ${esc(c.txt)}">${icon('trophy')}Record ${esc(c.name)}</span>`).join('')}${list.length > shown.length ? `<span class="rec-tag more">+${list.length - shown.length}</span>` : ''}</div>`;
}

// V43 : meilleurs résultats d'un joueur par jeu pour la saison n, ou depuis toujours ('all') : { k: entrée }
export function recOf(p, n) {
  const cur = current().n, out = {};
  for (const c of RECORD_CATS) {
    let best = null;
    const ns = n === 'all' ? Array.from({ length: cur }, (_, i) => i + 1) : [n];
    for (const m of ns) {
      const e = m === cur ? entryOf(c, (p && p.stats) || {}) : pastEntry(c, p || {}, m);
      if (e && (!best || cmpFull(c, e, best) > 0)) best = e;
    }
    if (best) out[c.k] = best;
  }
  return out;
}
