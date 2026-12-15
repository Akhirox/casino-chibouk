// Boule de neige — mini-jeu gratuit (saison 2, hiver). On pousse toute la neige d'un côté : deux tuiles identiques
// fusionnent et grossissent, du flocon jusqu'au Roi Singe de l'hiver. Deux modes :
//  · Classique : grille 4 × 4, record au score.
//  · Blizzard : grille 5 × 5, un bloc de glace tombe tous les 25 coups et fond après 10 coups.
// Gains : palier selon la plus grosse tuile + 1 Brundle par 100 points (150 en Blizzard), payés à la fin de la partie
// ou en quittant la page (le reste sera payé à la fin si on reprend la partie sauvegardée).
// Clavier : flèches, ZQSD ou WASD. Téléphone : glisser sur la grille, ou les boutons.
import { $, $$, fmt, coinRain, CUR } from '../ui.js';
import { sfx } from '../sfx.js';
import { modesHTML, bindModes, savedLevel, saveLevel, endCardHTML } from './free-common.js';
import { submitRecord, recordEndHTML, fmtCs } from '../records.js';
import { MODES, LEVELS, PALIER, levelInfo, shortValue, valueOf, palierOf, rewardOf, newGame, play, validGame } from './snowball-core.js';

export const SNOWBALL_MODES = [
  { name: 'Classique', desc: 'Grille 4 × 4 : fais grossir la neige le plus loin possible', key: 'classic' },
  { name: 'Blizzard', desc: 'Grille 5 × 5 : un bloc de glace tombe tous les 25 coups et fond après 10 coups', key: 'blizzard' },
];
export const SB_AURORA = PALIER[11]; // palier de l'Aurore boréale (affiché sur la carte du lobby)
const SLIDE = 110;                   // durée du glissement (ms), à garder égale à la transition CSS
const IDLE_CAP = 20000;              // temps de jeu compté au plus entre deux coups (pause, onglet caché)

// Dessin d'un niveau (tuile, échelle de progression)
export const levelSVG = (lv, cls = 'sb-ico') => `<svg viewBox="0 0 40 40" class="${cls}" aria-hidden="true">${levelInfo(lv).svg}</svg>`;
const ICE_SVG = '<svg viewBox="0 0 40 40" class="sb-ico" aria-hidden="true"><path d="M6 10l8-5 14 2 7 9-3 15-11 5-12-4-4-12z" fill="#cfefff" opacity=".9"/><path d="M14 5l3 12-11 3M17 17l11-10M17 17l6 18M23 22l9 9" stroke="#fff" stroke-width="1.4" fill="none"/></svg>';

export function mount(view, { wallet }) {
  let alive = true, mode = savedLevel('chibouk_snowball_mode', 0, 1), state = 'intro';
  let g = null, recRes = null, lastAct = 0, quitArm = 0, endTimer = 0;
  // tuiles affichées : id → élément ; tuiles qui disparaissent après le glissement
  const els = new Map();
  let dying = [], flushTimer = 0;
  let board = null, layer = null;
  const saveKey = (m) => `chibouk_snowball_${wallet.uid || 'x'}_${m}`;

  view.innerHTML = `<div class="fg-wrap sb-wrap">
    <div class="game-head"><h1>Boule de <span>neige</span></h1><div class="actions"><span class="gc-tag">Gratuit · paliers jusqu'à +${fmt(PALIER[PALIER.length - 1])} ${CUR} · +1 par 100 pts</span></div></div>
    <div id="fg-stage"></div></div>`;
  const stage = $('#fg-stage', view);

  /* ---------------- sauvegarde de la partie en cours ---------------- */
  function loadSave(m) {
    try { const s = JSON.parse(localStorage.getItem(saveKey(m)) || 'null'); return validGame(s, m) ? s : null; } catch { return null; }
  }
  function save() { if (!g || g.over) return; try { localStorage.setItem(saveKey(g.mode), JSON.stringify(g)); } catch {} }
  function clearSave(m) { try { localStorage.removeItem(saveKey(m)); } catch {} }

  /* ---------------- écran d'accueil ---------------- */
  function intro() {
    state = 'intro'; g = null;
    const s = wallet.stats, sv = loadSave(mode);
    const ladder = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((lv) => `<span title="${levelInfo(lv).name}" style="--c:${levelInfo(lv).color}">${levelSVG(lv)}</span>`).join('<i>›</i>');
    stage.innerHTML = `<div class="qz-card sb-intro">
      <div class="sb-ladder-intro">${ladder}<i>›</i><span class="sb-q">?</span></div>
      <h2>Fais grossir la neige</h2>
      <p>Pousse toutes les tuiles d'un côté. Deux tuiles identiques se collent et grossissent : le flocon devient boule de neige, puis bonhomme de neige, igloo, sapin… jusqu'où iras-tu ?</p>
      ${modesHTML(SNOWBALL_MODES, mode, (l, i) => `+${palierOf(i, 11)} ${CUR} pour l'Aurore boréale · +1 par ${MODES[i].div} pts${s['snowballBest' + i] ? ` · record ${fmt(s['snowballBest' + i])} pts` : ''}`, 'snowball')}
      <div class="tt-keys sb-keys"><span><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> pousser</span><span>ou <kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span></div>
      <p class="muted sb-touch">Sur téléphone : glisse ton doigt sur la grille, ou utilise les flèches en dessous.</p>
      ${sv ? `<p class="sb-resume">Partie en cours : <b>${fmt(sv.score)} points</b>, ${levelSVG(sv.top, 'sb-ico-inline')} ${levelInfo(sv.top).name}</p>
        <div class="qz-end-btns"><button class="btn btn-gold btn-lg" id="sb-resume">Reprendre</button><button class="btn btn-ghost" id="sb-new">Nouvelle partie</button></div>`
        : '<button class="btn btn-gold btn-lg" id="sb-start">Jouer</button>'}</div>`;
    bindModes(stage, (i) => { mode = i; saveLevel('chibouk_snowball_mode', i); sfx.click(); intro(); });
    if (sv) {
      $('#sb-resume', stage).onclick = () => start(sv);
      $('#sb-new', stage).onclick = () => { finishSaved(sv); start(); };
    } else $('#sb-start', stage).onclick = () => start();
  }
  // nouvelle partie alors qu'une autre était sauvegardée : l'ancienne est terminée et payée
  function finishSaved(sv) {
    clearSave(sv.mode);
    if (sv.moves > sv.paid.moves) payout(sv);
  }

  /* ---------------- partie ---------------- */
  function start(sv = null) {
    clearTimeout(endTimer);
    g = sv || newGame(mode);
    recRes = null; quitArm = 0; lastAct = performance.now();
    state = 'play';
    stage.innerHTML = `<div class="fg-bar sb-bar"><span class="fg-timer" id="sb-score">0</span><span class="fg-info" id="sb-info"></span>
        <span class="fg-tools"><button class="btn btn-ghost btn-sm" id="sb-quit">Abandonner</button></span></div>
      <div class="sb-goal" id="sb-goal"></div>
      <div class="sb-board" id="sb-board" style="--n:${g.n}">
        <div class="sb-cells">${'<i></i>'.repeat(g.n * g.n)}</div>
        <div class="sb-tiles"></div>
        <div class="sb-over" id="sb-over" hidden></div>
      </div>
      <div class="sb-ladder" id="sb-ladder"></div>
      <div class="sb-pad"><button data-d="up" aria-label="haut">▲</button><button data-d="left" aria-label="gauche">◀</button><button data-d="down" aria-label="bas">▼</button><button data-d="right" aria-label="droite">▶</button></div>`;
    board = $('#sb-board', stage); layer = $('.sb-tiles', board);
    els.clear(); dying = []; clearTimeout(flushTimer);
    for (let y = 0; y < g.n; y++) for (let x = 0; x < g.n; x++) { const c = g.grid[y][x]; if (c) addTile(c, x, y, 'sb-new'); }
    $('#sb-quit', stage).onclick = quit;
    bindPad(); bindSwipe();
    sfx.click();
    hud(); ladder();
    save();
    if (window.matchMedia && window.matchMedia('(pointer: coarse), (max-width: 700px)').matches) setTimeout(() => alive && board && board.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  }

  // Abandonner : deux clics (une longue partie perdue par erreur, ça fait mal)
  function quit() {
    if (state !== 'play') return;
    const b = $('#sb-quit', stage);
    if (Date.now() - quitArm > 3000) { quitArm = Date.now(); if (b) b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { if (b && Date.now() - quitArm >= 3000) b.textContent = 'Abandonner'; }, 3100); return; }
    over(true);
  }

  /* ---------------- tuiles (DOM) ---------------- */
  function setPos(d, x, y) { d.style.setProperty('--x', x); d.style.setProperty('--y', y); }
  function addTile(t, x, y, cls = '') {
    const d = document.createElement('div');
    d.className = 'sb-tile ' + cls;
    setPos(d, x, y);
    if (t.ice) { d.classList.add('sb-icetile'); d.innerHTML = `<div class="sb-in">${ICE_SVG}<b class="sb-ttl">${t.ice}</b></div>`; }
    else {
      const L = levelInfo(t.lv);
      d.dataset.lv = t.lv;
      if (t.lv >= 9) d.classList.add('sb-big');
      if (t.lv >= 11) d.classList.add('sb-huge');
      d.innerHTML = `<div class="sb-in" style="--c:${L.color}" title="${L.name} · ${fmt(valueOf(t.lv))}">${levelSVG(t.lv)}<b class="sb-v">${shortValue(t.lv)}</b></div>`;
    }
    layer.appendChild(d);
    els.set(t.id, d);
    return d;
  }
  // retire tout de suite les tuiles absorbées par une fusion (coup suivant joué avant la fin du glissement)
  function flush() { clearTimeout(flushTimer); for (const d of dying) d.remove(); dying = []; }
  function kill(id, cls) {
    const d = els.get(id); if (!d) return;
    els.delete(id); if (cls) d.classList.add(cls); dying.push(d);
  }

  function animate(res) {
    flush();
    for (const mv of res.moves) {
      const d = els.get(mv.id); if (!d) continue;
      setPos(d, mv.tx, mv.ty);
      if (mv.die) kill(mv.id, 'sb-dying');
    }
    for (const m of res.merges) addTile({ id: m.id, lv: m.lv }, m.x, m.y, 'sb-merged');
    for (const m of [...res.melted, ...res.cracked]) kill(m.id, 'sb-melt');
    if (res.spawned) addTile(res.spawned, res.spawned.x, res.spawned.y, 'sb-new');
    if (res.ice) addTile(res.ice, res.ice.x, res.ice.y, 'sb-new sb-icedrop');
    // compte à rebours des blocs de glace restants
    for (const r of g.grid) for (const c of r) if (c && c.ice) { const d = els.get(c.id), b = d && $('.sb-ttl', d); if (b) b.textContent = c.ice; }
    flushTimer = setTimeout(flush, SLIDE + 260);
  }

  /* ---------------- coups ---------------- */
  function go(dir, ev) {
    if (state !== 'play' || !g) return;
    if (ev && ev.isTrusted === false) return; // un script qui simule des touches ne joue pas
    const res = play(g, dir);
    if (!res) { bump(dir); return; }
    const now = performance.now();
    g.ms += Math.min(IDLE_CAP, now - lastAct); lastAct = now;
    animate(res);
    // sons et effets
    if (res.merges.length) {
      const top = Math.max(...res.merges.map((m) => m.lv));
      sfx.brick(0.8 + Math.min(1.2, top * 0.08));
      if (res.merges.length >= 3) { board.classList.remove('sb-shake'); void board.offsetWidth; board.classList.add('sb-shake'); }
    } else sfx.tick();
    if (res.cracked.length) { sfx.card(); popup('La glace craque !', '', 900); }
    else if (res.ice) sfx.flip();
    if (res.newTop) reached(res.newTop);
    hud();
    save();
    if (g.over) { state = 'ending'; endTimer = setTimeout(() => alive && over(false), 500); }
  }
  // coup impossible : la grille tressaille dans la direction demandée
  function bump(dir) {
    if (!board) return;
    board.dataset.bump = dir; board.classList.remove('sb-bump'); void board.offsetWidth; board.classList.add('sb-bump');
  }
  // nouvelle plus grosse tuile de la partie
  function reached(lv) {
    ladder();
    if (lv < 5) return;
    const L = levelInfo(lv);
    popup(`${L.name} !`, palierOf(g.mode, lv) ? `palier +${fmt(palierOf(g.mode, lv))} ${CUR}` : '', lv >= 9 ? 1700 : 1200, lv);
    if (lv >= 11) { sfx.bonus(); coinRain(14); }
    else if (lv >= 9) { sfx.bonus(); coinRain(6); }
    else if (lv >= 7) sfx.coin();
  }
  function popup(title, sub, ms, lv = 0) {
    if (!board) return;
    const p = document.createElement('div');
    p.className = 'sb-pop' + (lv >= 9 ? ' sb-pop-big' : '');
    p.innerHTML = `${lv ? levelSVG(lv, 'sb-pop-ico') : ''}<b>${title}</b>${sub ? `<small>${sub}</small>` : ''}`;
    p.style.setProperty('--ms', ms + 'ms');
    board.appendChild(p);
    setTimeout(() => p.remove(), ms);
  }

  function hud() {
    if (!g) return;
    const sc = $('#sb-score', stage), inf = $('#sb-info', stage), goal = $('#sb-goal', stage);
    if (sc) sc.textContent = fmt(g.score);
    const best = Math.max(g.score, wallet.stats['snowballBest' + g.mode] || 0);
    if (inf) inf.textContent = `${SNOWBALL_MODES[g.mode].name} · ${fmt(g.moves)} coup${g.moves > 1 ? 's' : ''} · record ${fmt(best)} · +${fmt(rewardOf(g.mode, g.top, g.score))} ${CUR}`;
    if (goal) {
      const nx = g.top + 1, p = palierOf(g.mode, nx) - palierOf(g.mode, g.top);
      goal.innerHTML = `<span>Prochain :</span>${levelSVG(nx, 'sb-ico-inline')}<b>${levelInfo(nx).name}</b><small>${fmt(valueOf(nx))}${p > 0 ? ` · palier +${fmt(p)} ${CUR}` : ''}</small>`;
    }
  }
  // échelle de progression sous la grille : les niveaux atteints s'allument
  function ladder() {
    const el = $('#sb-ladder', stage); if (!el || !g) return;
    const last = Math.max(11, g.top + 1);
    let h = '';
    for (let lv = 1; lv <= last; lv++) h += `<span class="${lv <= g.top ? 'on' : lv === g.top + 1 ? 'next' : ''}" title="${levelInfo(lv).name}" style="--c:${levelInfo(lv).color}">${lv <= g.top + 1 ? levelSVG(lv) : '<b>?</b>'}</span>`;
    el.innerHTML = h;
  }

  /* ---------------- gains, fin ---------------- */
  // Paie ce qui n'a pas encore été payé pour la partie s (et met à jour les records)
  function payout(s) {
    const p = s.paid, st = wallet.stats;
    const amount = Math.max(0, rewardOf(s.mode, s.top, s.score) - rewardOf(s.mode, p.top, p.score));
    const dM = s.merges - p.merges, dMoves = s.moves - p.moves, dScore = s.score - p.score, dMs = s.ms - p.ms;
    const bk = 'snowballBest' + s.mode;
    if (s.score > (st[bk] || 0)) { st[bk] = s.score; if (s.score > 0) s.pb = true; }
    if (s.top > (st.snowballTop || 0)) st.snowballTop = s.top;
    if (s.top > (st['snowballTop' + s.mode] || 0)) st['snowballTop' + s.mode] = s.top;
    // clés additionnées dans les stats (stats.snowball + clé)
    const extra = { Merges: dM, ['Merges' + s.mode]: dM, Moves: dMoves, Score: dScore };
    for (const L of [7, 9, 11, 13]) if (s.top >= L && p.top < L) extra['Reach' + L] = 1; // parties ayant atteint ce niveau
    const meta = { log: { lv: s.mode, sec: Math.round(dMs / 1000), moves: dMoves, actions: dMoves, score: s.score, top: s.top } };
    if (s.top >= 11 && p.top < 11) meta.feed = { txt: `a fait apparaître ${levelInfo(s.top).art} à`, tail: `(${fmt(s.score)} points)` };
    else if (s.pb && s.mode === 0 && s.score >= 20000) meta.feed = { txt: 'a battu son record à', tail: `: ${fmt(s.score)} points` };
    wallet.freeReward('snowball', amount, extra, meta);
    if (s.mode === 0 && s.score > 0) recRes = submitRecord(wallet, 'snowball', { v: s.score, t: s.ms });
    s.paid = { score: s.score, top: s.top, merges: s.merges, moves: s.moves, ms: s.ms };
    return amount;
  }

  function over(quit = false) {
    if (!g || state === 'over') return;
    clearTimeout(endTimer);
    state = 'over';
    const before = rewardOf(g.mode, g.paid.top, g.paid.score);
    const amount = payout(g);
    clearSave(g.mode);
    const o = $('#sb-over', stage);
    if (o) { o.innerHTML = `<b>${quit ? 'Partie abandonnée' : 'Plus aucun coup !'}</b><small>${levelSVG(g.top, 'sb-ico-inline')} ${levelInfo(g.top).name}</small>`; o.hidden = false; }
    if (!quit) sfx.lose();
    if (amount >= 100) coinRain(12);
    const s = g;
    setTimeout(() => {
      if (!alive || g !== s) return;
      const L = levelInfo(s.top);
      const det = `Plus grosse tuile : <b>${L.name}</b> (${fmt(valueOf(s.top))}) · ${fmt(s.moves)} coups · ${fmt(s.merges)} fusions · ${fmtCs(s.ms)}`;
      const rec = s.mode === 0 && recRes ? `<br>${recordEndHTML('snowball', recRes, wallet)}` : ` Record ${SNOWBALL_MODES[s.mode].name} : ${fmt(wallet.stats['snowballBest' + s.mode] || 0)} points.`;
      const already = before > 0 ? `<br><small class="muted">${fmt(before)} ${CUR} déjà crédités en quittant la page pendant la partie.</small>` : '';
      stage.insertAdjacentHTML('beforeend', endCardHTML({ win: s.pb, title: `${fmt(s.score)} points`, amount,
        text: `${det}.${rec}${already}`, extraBtn: '<button class="btn btn-ghost" data-modes>Changer de mode</button>' }));
      $('[data-again]', stage).onclick = () => start();
      $('[data-modes]', stage).onclick = intro;
      $('.fg-end', stage).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, quit ? 150 : 900);
  }

  /* ---------------- commandes ---------------- */
  const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', q: 'left', Q: 'left', a: 'left', A: 'left', d: 'right', D: 'right', z: 'up', Z: 'up', w: 'up', W: 'up', s: 'down', S: 'down' };
  const onKey = (e) => {
    if (document.querySelector('.modal-backdrop') || (e.target.closest && e.target.closest('input,textarea,select'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((state === 'over' || state === 'intro') && e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) {
      const r = state === 'intro' && $('#sb-resume', stage); if (r) r.click(); else start(); return;
    }
    if (state !== 'play' && state !== 'ending') return;
    const d = KEYMAP[e.key];
    if (!d) return;
    e.preventDefault();
    if (e.repeat) return; // touche maintenue : un seul coup
    go(d, e);
  };
  function bindPad() {
    $$('.sb-pad button', stage).forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); go(b.dataset.d, e); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }
  // glisser sur la grille (doigt ou souris) : le coup part dès que le geste est assez long, sans attendre le lâcher
  function bindSwipe() {
    let sw = null;
    board.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      sw = { x: e.clientX, y: e.clientY, done: false };
      board.setPointerCapture && board.setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointermove', (e) => {
      if (!sw || sw.done) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y, th = Math.max(22, board.clientWidth * 0.07);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < th) return;
      sw.done = true;
      go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'), e);
    });
    const end = () => { sw = null; };
    board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
    board.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  document.addEventListener('keydown', onKey);
  intro();
  return () => {
    alive = false;
    clearTimeout(flushTimer); clearTimeout(endTimer);
    document.removeEventListener('keydown', onKey);
    if (!g) return;
    if (state === 'ending' || (state === 'play' && g.over)) { payout(g); clearSave(g.mode); } // fin de partie pas encore affichée
    else if (state === 'play') { if (g.moves > g.paid.moves) payout(g); save(); } // on paie ce qui est acquis, la partie reste à reprendre
  };
}

// Illustration de la carte du lobby (même cadre 200 × 145 que les autres jeux)
export function snowballArtSVG() {
  const rows = [[1, 0, 2, 1], [0, 3, 1, 2], [4, 5, 3, 0], [9, 7, 6, 2]];
  const s = 18.5, gap = 2.6, x0 = 58 + gap, y0 = 4 + gap;
  let h = '';
  rows.forEach((r, y) => r.forEach((lv, x) => {
    const px = x0 + x * (s + gap), py = y0 + y * (s + gap);
    h += `<rect x="${px}" y="${py}" width="${s}" height="${s}" rx="3.5" fill="${lv ? LEVELS[lv].color : '#ffffff0d'}"${lv === 9 ? ' stroke="#bfe6ff" stroke-width="1.2"' : ''}/>`;
    if (lv) h += `<g transform="translate(${px + 1.85} ${py + 1.85}) scale(${(s - 3.7) / 40})">${LEVELS[lv].svg}</g>`;
  }));
  const flakes = [[30, 20, 2], [40, 58, 1.5], [22, 92, 2.2], [168, 16, 1.8], [176, 54, 2.4], [160, 88, 1.5], [186, 100, 1.4], [14, 50, 1.3]];
  const f = flakes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".8"/>`).join('');
  return `<svg viewBox="0 0 200 145" class="art-snowball" aria-hidden="true">${f}<rect x="58" y="4" width="84" height="84" rx="6" fill="#0f2233" stroke="#bfe6ff33"/>${h}
    <text x="100" y="114" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="800" font-size="13" fill="#f5c542">jusqu'au yéti !</text><text x="100" y="132" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="700" font-size="9.5" fill="#cfe0d5">fusionne la neige</text></svg>`;
}
