// Saisons (V42) : le casino vit au rythme des vraies saisons. À chaque nouvelle saison, solde, coffre, rang VIP,
// bonus des caisses et ferme repartent de zéro ; cosmétiques, succès, tags et statistiques à vie restent ; les records des mini-jeux repartent aussi de zéro (records.js).
// Tout le contenu d'une saison (événements, paliers de la ferme) est daté ici et se débloque tout seul.
import { CONFIG } from './config.js';
import { parisDate } from './wallet.js';

// to = dernier jour inclus (heure de Paris)
export const SEASONS = [
  { n: 1, id: 'automne', name: 'Automne', year: '2026', from: '2026-10-13', to: '2026-12-14', theme: '' },
  { n: 2, id: 'hiver', name: 'Hiver', year: '2026-2027', from: '2026-12-15', to: '2027-03-21', theme: 'winter' },
  { n: 3, id: 'printemps', name: 'Printemps', year: '2027', from: '2027-03-22', to: '2027-06-20', theme: '' },
];
export const SEASON_START_BALANCE = 10000; // solde de départ de chaque nouvelle saison

export function seasonAt(date = parisDate()) {
  let s = SEASONS[0];
  for (const x of SEASONS) if (date >= x.from) s = x;
  return s;
}
export const current = () => seasonAt();
export const seasonByN = (n) => SEASONS.find((s) => s.n === n) || null;
export const seasonOfProfile = (p) => (p && Number.isInteger(p.season) ? p.season : 1);
// Le joueur joue-t-il la saison en cours ? (les autres n'apparaissent pas dans les classements de la saison)
export const inSeason = (p) => seasonOfProfile(p) === current().n;
export const seasonLabel = (s) => `Saison ${s.n} · ${s.name}`;

const DAY = 86400000;
const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;
// Nombre de jours avant la fin de la saison en cours (0 le dernier jour)
export const daysLeft = (date = parisDate()) => Math.max(0, dayNum(current().to) - dayNum(date));
// Semaine de la saison (1 = la première), comptée du lundi au dimanche
export function seasonWeek(date = parisDate()) {
  const s = current(), start = dayNum(s.from), monday = start - ((new Date(start * DAY).getUTCDay() + 6) % 7);
  return Math.floor((dayNum(date) - monday) / 7) + 1;
}
const dateOfWeek = (w) => { const s = current(), start = dayNum(s.from), monday = start - ((new Date(start * DAY).getUTCDay() + 6) % 7); return new Date((monday + (w - 1) * 7) * DAY).toISOString().slice(0, 10); };
export const frDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/* ---------------- Ferme : paliers de prestige débloqués semaine après semaine ---------------- */
// Semaine 1 : jusqu'au prestige 2, puis +1 chaque lundi. Les plus rapides ne finissent pas la saison en dix jours.
export const PRESTIGE_CAP_START = 3; // V42 : prestige 3 la première semaine, puis +2 chaque lundi (frein léger, juste contre le rush du premier jour)
export const PRESTIGE_CAP_STEP = 2;
export function prestigeCap(date = parisDate()) {
  const w = seasonWeek(date);
  const capOf = (k) => PRESTIGE_CAP_START + PRESTIGE_CAP_STEP * (k - 1);
  return { cap: capOf(w), nextCap: capOf(w + 1), next: dateOfWeek(w + 1) };
}

/* ---------------- Flux de Brundles (détection des soldes anormaux, admin) ---------------- */
// Tout Brundle gagné passe par une statistique ; voir admin.js
export function flows(st = {}) {
  const inflow = (st.totalWon || 0) + Object.entries(st).reduce((a, [k, v]) => a + (/Total$/.test(k) && k !== 'penaltyTotal' && typeof v === 'number' ? v : 0), 0) + (st.transfersReceived || 0);
  const outflow = Object.entries(st).reduce((a, [k, v]) => a + (/Spent$/.test(k) && typeof v === 'number' ? v : 0), 0) + (st.transfersSent || 0) + (st.penaltyTotal || 0);
  return { inflow, outflow, wagered: st.totalWagered || 0 };
}

// Total misé pendant la saison en cours (rang VIP de la saison)
export const seasonWagered = (p) => Math.max(0, ((p && p.stats && p.stats.totalWagered) || 0) - ((p && p.sw0) || 0));

/* ---------------- Passage de saison ---------------- */
// Gains hors casino (mini-jeux, quêtes, succès, ferme, rakeback…) : tout ce qui entre, moins les gains de jeu et les virements
const freeFlow = (st) => flows(st).inflow - (st.totalWon || 0) - (st.transfersReceived || 0);
// Point de départ des stats de la saison (p.sst), posé au passage de saison ; absent en saison 1 (tout compte)
// Compteurs des records (Pinpoint, casse-briques) : seule la progression de la saison compte (records.js)
export const COUNTER_STATS = ['pinpointClue1', 'breakerLevels'];
function statsSnap(p) {
  const st = p.stats || {}, g = {};
  for (const [k, v] of Object.entries(st.games || {})) g[k] = (v && v.rounds) || 0;
  return { rounds: st.rounds || 0, won: st.totalWon || 0, bw: st.biggestWin || 0, free: freeFlow(st), g, c: Object.fromEntries(COUNTER_STATS.map((k) => [k, st[k] || 0])), at: Date.now() };
}
/* ---------------- Statistiques par saison ---------------- */
// p.stats garde les compteurs à vie (succès, quêtes, contrôles de l'admin s'en servent). Au passage de saison :
// - p.sst.full : photo des compteurs, la saison se lit par différence (statsOf) ;
// - les records perso (plus gros gain, meilleurs temps et scores, voir isMaxKey) passent dans p.stats.lt et
//   repartent de zéro : les jeux retiennent ainsi d'eux-mêmes les records de la saison.
// - l'archive de la saison garde ses statistiques (p.seasons[n].stats).
const MIN_KEY = /^(queens|tango|sudoku|demineur|crossword|memory)Best\d*$/; // plus petit = mieux (temps, coups)
const MAX_KEY = /(Best\d*|BestStreak|Top|Lv)$/;
export const isMaxKey = (k) => k === 'biggestWin' || MAX_KEY.test(k);
const KEEP_KEY = /(Streak|LastWin|Day|Game)$|^peak/; // états et libellés : recopiés tels quels
const better = (k, a, b) => { if (!(b > 0)) return a || 0; if (!(a > 0)) return b; return MIN_KEY.test(k) ? Math.min(a, b) : Math.max(a, b); };
// Copie compacte (nombres non nuls, sous-objet games) sans les records (rec) ni les records à vie (lt)
function compact(st) {
  const out = {};
  for (const [k, v] of Object.entries(st || {})) {
    if (k === 'rec' || k === 'lt') continue;
    if (k === 'games') { out.games = {}; for (const [g, x] of Object.entries(v || {})) { const o = {}; for (const [kk, vv] of Object.entries(x || {})) if (vv) o[kk] = vv; out.games[g] = o; } continue; }
    if (typeof v === 'number' ? v !== 0 : v != null && v !== '') out[k] = v;
  }
  return out;
}
// Statistiques depuis la photo base (compteurs : différence ; records et états : valeur actuelle)
function diffStats(st, base) {
  const out = {};
  for (const [k, v] of Object.entries(st || {})) {
    if (k === 'rec' || k === 'lt') continue;
    if (k === 'games') {
      out.games = {};
      for (const [g, x] of Object.entries(v || {})) {
        const b = (base.games && base.games[g]) || {}, o = {};
        for (const [kk, vv] of Object.entries(x || {})) o[kk] = typeof vv === 'number' && kk !== 'biggestWin' && kk !== 'bestMult' ? Math.max(0, vv - (b[kk] || 0)) : vv;
        out.games[g] = o;
      }
      continue;
    }
    out[k] = typeof v !== 'number' || isMaxKey(k) || KEEP_KEY.test(k) ? v : v - (base[k] || 0);
  }
  return out;
}
// Records perso : la saison passée rejoint les records à vie (lt), la nouvelle saison repart de zéro
function resetMaxima(st) {
  const lt = st.lt || {};
  for (const k of Object.keys(st)) {
    if (!isMaxKey(k) || typeof st[k] !== 'number') continue;
    if (k === 'biggestWin' && st.biggestWin > (lt.biggestWin || 0)) lt.biggestWinGame = st.biggestWinGame || '';
    lt[k] = better(k, lt[k], st[k]);
    if (k === 'biggestWin') { st.biggestWin = 0; st.biggestWinGame = ''; } else delete st[k];
  }
  lt.games = lt.games || {};
  for (const [g, x] of Object.entries(st.games || {})) {
    if (!x) continue;
    const l = lt.games[g] || {};
    l.biggestWin = Math.max(l.biggestWin || 0, x.biggestWin || 0); l.bestMult = Math.max(l.bestMult || 0, x.bestMult || 0);
    lt.games[g] = l; x.biggestWin = 0; x.bestMult = 0;
  }
  st.lt = lt;
}
// Statistiques à vie : compteurs actuels + meilleurs records (saison en cours ou passées)
export function lifetimeStats(p) {
  const st = p.stats || {}, lt = st.lt;
  if (!lt) return st;
  const out = { ...st, games: {} };
  for (const [k, v] of Object.entries(lt)) {
    if (k === 'games' || k === 'biggestWinGame') continue;
    const b = better(k, st[k], v);
    if (k === 'biggestWin' && v > (st.biggestWin || 0)) out.biggestWinGame = lt.biggestWinGame || '';
    out[k] = b;
  }
  for (const [g, x] of Object.entries(st.games || {})) {
    const l = (lt.games && lt.games[g]) || {};
    out.games[g] = { ...x, biggestWin: Math.max(x.biggestWin || 0, l.biggestWin || 0), bestMult: Math.max(x.bestMult || 0, l.bestMult || 0) };
  }
  return out;
}
// Statistiques d'un joueur pour la saison n (numéro, ou 'all' pour le cumul) ; null s'il n'a pas joué cette saison-là
export function statsOf(p, n) {
  if (!p) return null;
  if (n === 'all') return lifetimeStats(p);
  const st = p.stats || {}, a = p.seasons && p.seasons[n], at = seasonOfProfile(p);
  if (a && a.stats) return a.stats;
  if (at === n) {
    if (n === 1) return st;
    return p.sst && p.sst.full ? diffStats(st, p.sst.full) : null; // passé à la saison avant la V43 : pas encore de photo
  }
  // saison 1 d'un joueur passé à la saison 2 avant la V43 : sa photo de départ (ou ses compteurs) en tient lieu
  if (n === 1 && a) return (p.sst && p.sst.full) || st;
  return null;
}
// Liste de saisons pour les onglets : en cours d'abord, puis les saisons passées, puis le cumul
export const seasonTabs = () => { const c = current(); const out = [{ n: c.n, label: `Saison ${c.n} · ${c.name}`, cur: true }]; for (let n = c.n - 1; n >= 1; n--) { const s = seasonByN(n); out.push({ n, label: `Saison ${n} · ${s ? s.name : ''}` }); } out.push({ n: 'all', label: 'Depuis toujours' }); return out; };

// Passage à la V43 pour un joueur déjà dans sa nouvelle saison : photo des compteurs et records perso remis à zéro.
// Ce qu'il a fait depuis son passage de saison compte pour la saison passée (quelques heures au plus).
export function migrateSeasonStats(wallet) {
  const p = wallet.p, cur = current();
  if (cur.n < 2 || seasonOfProfile(p) !== cur.n || (p.sst && p.sst.full) || !p.stats) return false;
  const prev = p.seasons && p.seasons[cur.n - 1];
  if (prev && !prev.stats && cur.n - 1 === 1) prev.stats = compact(p.stats);
  p.sst = { ...(p.sst || statsSnap(p)), full: compact(p.stats) };
  resetMaxima(p.stats);
  wallet.touch({ type: 'season-stats' });
  return true;
}

// Statistiques de la saison qui se termine, pour le récap de fin de saison
function seasonStats(p) {
  const st = p.stats || {}, b = p.sst || {}, bg = b.g || {};
  let fav = '', favN = 0;
  for (const [k, v] of Object.entries(st.games || {})) { const r = ((v && v.rounds) || 0) - (bg[k] || 0); if (r > favN) { favN = r; fav = k; } }
  const won = Math.max(0, (st.totalWon || 0) - (b.won || 0)), wag = seasonWagered(p);
  const bw = b.full ? Math.floor(st.biggestWin || 0) : (st.biggestWin || 0) > (b.bw || 0) ? Math.floor(st.biggestWin) : 0; // V43 : plus gros gain remis à zéro à chaque saison
  const t0 = b.at || 0;
  return {
    rounds: Math.max(0, (st.rounds || 0) - (b.rounds || 0)), won: Math.floor(won), net: Math.floor(won - wag),
    free: Math.max(0, Math.floor(freeFlow(st) - (b.free || 0))), bw, bwG: bw ? st.biggestWinGame || '' : '', fav, favN,
    achS: Object.values((p.ach && p.ach.u) || {}).filter((t) => !t0 || (typeof t === 'number' && t >= t0)).length,
  };
}
// Ajouts à l'archive venus d'autres modules (records des mini-jeux : records.js), sans dépendance circulaire
const archiveHooks = [];
export const onArchive = (fn) => archiveHooks.push(fn);
// Résumé de la saison n qui se termine, gardé pour toujours dans p.seasons[n]
function archiveOf(p, n) {
  const f = p.farm || {};
  const a = {
    fortune: Math.floor((p.balance || 0) + Math.max(0, p.vault || 0)),
    balance: Math.floor(p.balance || 0), vault: Math.floor(Math.max(0, p.vault || 0)),
    wagered: Math.floor(seasonWagered(p)),
    farm: { pr: f.pr || 0, tot: Math.floor(f.tot || 0), sold: Math.floor(f.sold || 0), earned: Math.floor(f.earned || 0), seeds: f.seeds || 0, rate: Math.round(f.rate || 0) },
    ach: Object.keys((p.ach && p.ach.u) || {}).length,
    st: seasonStats(p), // V42 : récap de fin de saison
    stats: compact(n === 1 || !(p.sst && p.sst.full) ? p.stats : diffStats(p.stats, p.sst.full)), // V43 : stats de la saison
    at: Date.now(),
  };
  for (const fn of archiveHooks) { try { fn(p, a, n); } catch (e) { console.error(e); } }
  return a;
}
const played = (p) => ((p.stats && p.stats.rounds) || 0) > 0 || !!(p.farm && p.farm.v) || (p.balance || 0) !== CONFIG.START_BALANCE || Object.keys((p.stats && p.stats.rec) || {}).length > 0;

// À appeler juste après l'ouverture du portefeuille. Renvoie { from, to, archive } si la saison vient de changer.
export function enterSeason(wallet) {
  const p = wallet.p, cur = current(), was = seasonOfProfile(p);
  if (was >= cur.n) return null;
  if ((p.vault || 0) > 0) wallet.accrueVault();
  const archive = played(p) ? archiveOf(p, was) : null;
  if (archive) p.seasons = { ...(p.seasons || {}), [was]: archive };
  p.sst = statsSnap(p); // les stats de la nouvelle saison partent d'ici
  if (p.stats) { p.sst.full = compact(p.stats); resetMaxima(p.stats); } // V43 : stats et records perso par saison
  const st = p.stats || {};
  const fl = flows(st);
  // remise à zéro
  p.balance = SEASON_START_BALANCE;
  p.vault = 0; p.vaultT = Date.now();
  p.rake = { pot: 0, total: (p.rake && p.rake.total) || 0 };
  p.vipLevel = 0; p.vipV = 24;
  p.sw0 = st.totalWagered || 0;
  p.sb = { in: fl.inflow, out: fl.outflow, wa: fl.wagered, at: Date.now() }; // point de départ des comptes de la saison (admin)
  const l = p.loot || {};
  p.loot = { boosts: [], perm: 0, gd: l.gd || [], opened: l.opened || 0, best: l.best || 'blue' };
  p.farm = null; // la ferme repart de zéro (recréée à la première visite)
  p.slotFS = null; p.craps = null;
  p.week = null;
  p.heir = null;
  p.season = cur.n;
  if (p.stats) p.stats.peakSeason = SEASON_START_BALANCE;
  wallet.touch({ type: 'season', from: was, to: cur.n });
  wallet.flush();
  return { from: was, to: cur.n, archive };
}

/* ---------------- Classement de fin de saison (Panthéon) et héritage ---------------- */
// Données de la saison n d'un joueur : son archive, ou son profil s'il n'est pas encore passé à la saison suivante
// (un profil qui n'a pas changé de saison n'a plus bougé depuis : ses chiffres sont figés).
export function seasonData(r, n) {
  if (r.seasons && r.seasons[n]) return r.seasons[n];
  if (seasonOfProfile(r) === n && n !== current().n) return archiveOf(r, n);
  return null;
}
// Classement des fermes d'une saison terminée : prestige, puis bananes récoltées
export function farmRanking(rows, n) {
  return rows.filter((r) => !r.banned).map((r) => ({ r, d: seasonData(r, n) }))
    .filter((x) => x.d && x.d.farm && (x.d.farm.pr > 0 || x.d.farm.tot > 0))
    .sort((a, b) => (b.d.farm.pr - a.d.farm.pr) || (b.d.farm.tot - a.d.farm.tot) || (b.d.farm.earned - a.d.farm.earned));
}
export function fortuneRanking(rows, n) {
  return rows.filter((r) => !r.banned).map((r) => ({ r, d: seasonData(r, n) })).filter((x) => x.d && x.d.fortune > 0)
    .sort((a, b) => b.d.fortune - a.d.fortune);
}
// Héritage de la ferme : bonus de production pour toute la saison suivante, selon le rang de sa ferme
export const HEIR_TOP = [0.30, 0.20, 0.15, 0.10, 0.10];
export const HEIR_PRESTIGE = 0.05; // les autres fermes qui ont fait au moins un prestige
export const heirBonusOf = (rank, pr) => (rank >= 1 && rank <= HEIR_TOP.length ? HEIR_TOP[rank - 1] : pr > 0 ? HEIR_PRESTIGE : 0);
export const heirBonus = (p) => Math.max(0, Math.min(0.5, (p && p.heir && p.heir.bonus) || 0));

// Calcule le rang de ferme du joueur à la saison précédente (liste des joueurs déjà chargée) et le garde dans p.heir.
// Renvoie true si quelque chose a changé.
export function updateHeir(wallet, rows) {
  const cur = current(), prev = cur.n - 1;
  if (prev < 1 || seasonOfProfile(wallet.p) !== cur.n || !Array.isArray(rows)) return false;
  const list = farmRanking(rows.map((r) => (r.uid === wallet.uid ? { ...r, seasons: wallet.p.seasons, season: wallet.p.season } : r)), prev);
  const i = list.findIndex((x) => x.r.uid === wallet.uid);
  const mine = i >= 0 ? list[i].d.farm : null;
  const heir = { s: prev, rank: i >= 0 ? i + 1 : 0, of: list.length, pr: mine ? mine.pr : 0, bonus: i >= 0 ? heirBonusOf(i + 1, mine.pr) : 0, fr: (() => { const f = fortuneRanking(rows.map((r) => (r.uid === wallet.uid ? { ...r, seasons: wallet.p.seasons } : r)), prev); return f.findIndex((x) => x.r.uid === wallet.uid) + 1; })() };
  const old = wallet.p.heir || {};
  if (old.rank === heir.rank && old.bonus === heir.bonus && old.of === heir.of && old.fr === heir.fr) return false;
  wallet.p.heir = heir;
  if (wallet.p.farm) wallet.p.farm.hr = heirBonus(wallet.p);
  wallet.touch({ type: 'heir', rank: heir.rank });
  return true;
}

/* ---------------- Événements datés (automatiques) ---------------- */
// from / to : jours inclus (heure de Paris). h : [heure de début, heure de fin) facultatif ; dow : jours de la semaine (0 = dimanche)
export const EVENTS = [
  { id: 'avent', name: 'Calendrier de l\'hiver', from: '2026-12-15', to: '2026-12-25', desc: 'Un cadeau à ouvrir chaque jour sur l\'accueil, jusqu\'à Noël.' },
  { id: 'noel', name: 'Marché de Noël', from: '2026-12-15', to: '2027-01-06', sell: 0.5, desc: 'Les bananes se vendent 50 % plus cher.' },
  { id: 'reveillon', name: 'Réveillon', from: '2026-12-31', to: '2027-01-01', free: 1, desc: 'Gains des mini-jeux ×2 pendant le Réveillon et le jour de l\'An.' },
  { id: 'galette', name: 'Galette des rois', from: '2027-01-06', to: '2027-01-12', feve: true, desc: 'Une fève est cachée dans les mini-jeux : qui la trouve gagne une part du gâteau.' },
  { id: 'chandeleur', name: 'Chandeleur', from: '2027-02-02', to: '2027-02-02', free: 1, desc: 'Gains des mini-jeux ×2 toute la journée.' },
  { id: 'vacances', name: 'Happy hour des vacances', from: '2027-02-06', to: '2027-03-07', dow: [0, 6], h: [18, 20], free: 1, desc: 'Le week-end de 18 h à 20 h : gains des mini-jeux ×2.' },
  { id: 'finale', name: 'Dernière ligne droite', from: '2027-03-15', to: '2027-03-21', chal: 1, desc: 'Dernière semaine de la saison : défis de la jungle ×2.' },
];
function parisNow() {
  const o = new Intl.DateTimeFormat('en-GB', { timeZone: CONFIG.TIMEZONE, hour: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date()).reduce((a, x) => (a[x.type] = x.value, a), {});
  return { date: parisDate(), hour: +o.hour, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}
export function activeEvents() {
  const n = parisNow();
  return EVENTS.filter((e) => n.date >= e.from && n.date <= e.to && (!e.dow || e.dow.includes(n.dow)) && (!e.h || (n.hour >= e.h[0] && n.hour < e.h[1])));
}
// Prochain événement à venir (pour l'annoncer sur l'accueil)
export function nextEvent() {
  const d = parisDate();
  return EVENTS.filter((e) => e.from > d).sort((a, b) => (a.from < b.from ? -1 : 1))[0] || null;
}
const sumOf = (k) => activeEvents().reduce((a, e) => a + (e[k] || 0), 0);
export const eventFreeBonus = () => sumOf('free');   // +100 % = gains des mini-jeux doublés
export const eventSellBonus = () => sumOf('sell');   // bonus au prix de vente des bananes
export const eventChalBonus = () => sumOf('chal');   // bonus des défis de la jungle
export const feveActive = () => activeEvents().some((e) => e.feve);

/* ---------------- Calendrier de l'hiver (un cadeau par jour jusqu'à Noël) ---------------- */
// Le contenu dépend du jour, pas du hasard : tout le monde ouvre la même case
export const AVENT = [
  { d: '2026-12-15', kind: 'br', amount: 5000 },
  { d: '2026-12-16', kind: 'spin', n: 2 },
  { d: '2026-12-17', kind: 'farm', m: 2, h: 12 },
  { d: '2026-12-18', kind: 'br', amount: 10000 },
  { d: '2026-12-19', kind: 'all', m: 2, h: 24 },
  { d: '2026-12-20', kind: 'spin', n: 3 },
  { d: '2026-12-21', kind: 'farm', m: 3, h: 12 },
  { d: '2026-12-22', kind: 'br', amount: 20000 },
  { d: '2026-12-23', kind: 'sell', m: 2, h: 24 },
  { d: '2026-12-24', kind: 'farm', m: 3, h: 24 },
  { d: '2026-12-25', kind: 'br', amount: 50000, big: true },
];
export const aventToday = () => AVENT.find((x) => x.d === parisDate()) || null;
export const aventDone = (p) => !!(p && p.avent && p.avent.includes(parisDate()));

/* ---------------- Succès du jour ---------------- */
// Un succès pas encore débloqué, tiré chaque jour pour chaque joueur : récompense ×3 s'il le débloque aujourd'hui
export const DAILY_ACH_MULT = 3;
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function dailyAchievement(list, p, uid, date = parisDate()) {
  const u = (p.ach && p.ach.u) || {};
  const pool = list.filter((a) => !u[a.id] && ['bronze', 'silver', 'gold'].includes(a.tier) && a.cat !== 'mythic');
  if (!pool.length) return null;
  // on préfère les succès dont on voit la progression (plus motivants)
  const withProg = pool.filter((a) => a.progress);
  const src = withProg.length >= 5 ? withProg : pool;
  return src[hash(uid + '|' + date) % src.length];
}
