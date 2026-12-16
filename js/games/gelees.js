// Gelées — mini-jeu gratuit (V45), genre « puyo ». Des paires de gelées tombent dans le puits : 4 gelées de la même
// couleur qui se touchent éclatent, celles du dessus retombent et peuvent déclencher une chaîne. Règles dans gelees-core.js.
// Gains : 1 Brundle par groupe éclaté + bonus de chaîne (dès 2 éclatements à la suite) + 10 si le puits est vidé,
// payés à la fin de la partie ou en quittant la page. Record au score.
// Clavier : ← → déplacer, ↓ descendre, ↑ / X tourner, Z / W tourner à gauche, Espace chute directe, P / Échap pause.
// Téléphone : boutons sous le puits, ou glisser pour déplacer, toucher pour tourner, glisser vite vers le bas pour la chute.
import { $, $$, fmt, coinRain, CUR } from '../ui.js';
import { sfx } from '../sfx.js';
import { endCardHTML } from './free-common.js';
import { submitRecord, recordEndHTML, fmtCs } from '../records.js';
import { TOKENS, paintSymbol } from './couleurs.js';
import { COLS, ROWS, SPAWN_X, CHAIN_BR, ALL_CLEAR_BR, ROW_MS, newGame, move, rotate, hardDrop, step, landingY, childPos, danger } from './gelees-core.js';

export const GE_TOP = CHAIN_BR[CHAIN_BR.length - 1]; // bonus de la plus longue chaîne (carte du lobby)
const CS = 40;                                     // taille d'une case (unités du dessin)
const BW = COLS * CS, BH = (ROWS - 1) * CS;        // puits visible
const PAD = 8, SIDE = 96;                          // marges, colonne « suivant »
const LW = PAD + BW + PAD + SIDE, LH = PAD + BH + PAD;
const DAS = 150, ARR = 45;

// une gelée en (cx, cy), rayon R, avec ses ponts vers les voisines de la même couleur (dessinés à part)
function jelly(x, k, cx, cy, R, alpha = 1, flash = 0) {
  const T = TOKENS[k];
  x.save(); x.globalAlpha = alpha; x.translate(cx, cy);
  const g = x.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, 0, 0, R * 1.05);
  g.addColorStop(0, T.c); g.addColorStop(1, T.c2);
  x.fillStyle = g;
  x.beginPath(); if (x.roundRect) x.roundRect(-R, -R * 0.94, 2 * R, R * 1.94, R * 0.62); else x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
  paintSymbol(x, k, R * 0.92);
  x.fillStyle = 'rgba(255,255,255,.42)'; x.beginPath(); x.ellipse(-R * 0.4, -R * 0.5, R * 0.28, R * 0.15, -0.5, 0, Math.PI * 2); x.fill();
  if (flash > 0) { x.globalAlpha = alpha * flash; x.fillStyle = '#fff'; x.beginPath(); if (x.roundRect) x.roundRect(-R, -R * 0.94, 2 * R, R * 1.94, R * 0.62); else x.arc(0, 0, R, 0, Math.PI * 2); x.fill(); }
  x.restore();
}

export function mount(view, { wallet }) {
  let alive = true, state = 'intro', g = null, recRes = null, raf = 0, last = 0, quitArm = 0, endTimer = 0, hudKey = '';
  let cv = null, ctx = null, sc = 1, dpr = 1, fx = [], shake = 0, slideX = 0;
  const held = { left: false, right: false, down: false };
  let dir = 0, dasT = 0, arrT = 0;

  view.innerHTML = `<div class="fg-wrap ge-wrap">
    <div class="game-head"><h1><span>Gelées</span></h1><div class="actions"><span class="gc-tag">Gratuit · +1 ${CUR} par groupe · chaînes jusqu'à +${GE_TOP}</span></div></div>
    <div id="fg-stage"></div></div>`;
  const stage = $('#fg-stage', view);

  /* ---------------- accueil ---------------- */
  function intro() {
    state = 'intro'; g = null; cancelAnimationFrame(raf);
    const s = wallet.stats;
    const demo = [1, 2, 3, 4].map((k) => `<canvas class="ge-ico" data-k="${k}" width="40" height="40"></canvas>`).join('');
    stage.innerHTML = `<div class="qz-card ge-intro">
      <div class="ge-demo">${demo}</div>
      <h2>Fais éclater les gelées</h2>
      <p>Des paires de gelées tombent dans le puits. <b>4 gelées de la même couleur</b> qui se touchent éclatent, et celles du dessus retombent : si elles en font éclater d'autres, c'est une <b>chaîne</b>. Plus la chaîne est longue, plus ça rapporte.</p>
      <p class="muted">Ne bouche pas la case marquée d'une croix, en haut de la 3<sup>e</sup> colonne : c'est par là qu'arrivent les gelées. Ça accélère tous les ${24} paires.</p>
      <p class="ge-gain">+1 ${CUR} par groupe · chaîne de 3 : +${CHAIN_BR[3]} · de 5 : +${CHAIN_BR[5]} · de 8 : +${CHAIN_BR[8]} · puits vidé : +${ALL_CLEAR_BR}${s.geleesBest ? ` · record ${fmt(s.geleesBest)} pts` : ''}</p>
      <div class="tt-keys"><span><kbd>←</kbd><kbd>→</kbd> déplacer</span><span><kbd>↓</kbd> descendre</span><span><kbd>↑</kbd><kbd>X</kbd> tourner</span><span><kbd>Z</kbd><kbd>W</kbd> tourner à gauche</span><span><kbd>Espace</kbd> chute</span><span><kbd>P</kbd> pause</span></div>
      <p class="muted tt-touch">Sur téléphone : les boutons sous le puits, ou glisse pour déplacer, touche pour tourner, glisse vite vers le bas pour faire tomber.</p>
      <button class="btn btn-gold btn-lg" id="ge-start">Jouer</button></div>`;
    $$('.ge-ico', stage).forEach((c) => { const x = c.getContext('2d'); jelly(x, +c.dataset.k, 20, 20, 17); });
    $('#ge-start', stage).onclick = () => start();
  }

  /* ---------------- partie ---------------- */
  function start() {
    clearTimeout(endTimer);
    g = newGame(); recRes = null; quitArm = 0; fx = []; shake = 0; hudKey = ''; slideX = 0;
    held.left = held.right = held.down = false; dir = 0;
    state = 'play';
    stage.innerHTML = `<div class="fg-bar ge-bar"><span class="fg-timer" id="ge-score">0</span><span class="fg-info" id="ge-info"></span>
        <span class="fg-tools"><button class="btn btn-ghost btn-sm" id="ge-pause">Pause</button><button class="btn btn-ghost btn-sm" id="ge-quit">Abandonner</button></span></div>
      <div class="ge-box"><canvas id="ge-cv" class="ge-cv"></canvas><div class="sn-over" id="ge-over" hidden></div></div>
      <div class="tt-pad">
        <button data-k="ccw" aria-label="tourner à gauche">⟲</button><button data-k="down" aria-label="descendre">▼</button><button data-k="cw" aria-label="tourner">⟳</button>
        <button data-k="left" aria-label="gauche">◀</button><button data-k="drop" aria-label="chute">⤓</button><button data-k="right" aria-label="droite">▶</button></div>`;
    cv = $('#ge-cv', stage); ctx = cv.getContext('2d');
    $('#ge-pause', stage).onclick = togglePause;
    $('#ge-quit', stage).onclick = quit;
    bindPad(); bindTouch();
    resize(); hud();
    sfx.click();
    setTimeout(focusGame, 50);
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function focusGame() {
    const bar = alive && $('.ge-bar', stage); if (!bar) return;
    const top = document.querySelector('.topbar'), y = bar.getBoundingClientRect().top + window.scrollY - (top ? top.offsetHeight : 0) - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
  function quit() {
    if (state !== 'play' && state !== 'paused') return;
    const b = $('#ge-quit', stage);
    if (Date.now() - quitArm > 3000) { quitArm = Date.now(); if (b) b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { if (b && Date.now() - quitArm >= 3000) b.textContent = 'Abandonner'; }, 3100); return; }
    over(true);
  }
  const playing = () => state === 'play' && g && !g.over;

  function shift(d) { if (!playing()) return false; if (move(g, d)) { slideX = -d; sfx.tick(); return true; } return false; }
  function turn(d) { if (!playing()) return; if (rotate(g, d)) sfx.flip(); }
  function drop() { if (!playing() || g.phase !== 'fall') return; hardDrop(g); shake = Math.max(shake, 2.5); }

  /* ---------------- boucle ---------------- */
  function loop(t) {
    if (!alive) return;
    const dt = Math.min(100, t - last); last = t;
    if (playing()) {
      // déplacement maintenu (répétition automatique)
      if (dir) { dasT += dt; if (dasT >= DAS) { arrT += dt; while (arrT >= ARR) { arrT -= ARR; if (!shift(dir)) break; } } }
      g.soft = held.down;
      step(g, dt);
      events();
      hud();
      if (g.over) over(false);
    }
    animate(dt);
    draw();
    if (state === 'play' || fx.length || shake > 0.2) raf = requestAnimationFrame(loop);
  }
  function events() {
    for (const e of g.ev) {
      if (e.k === 'lock') sfx.bounce(0.7);
      else if (e.k === 'pop') {
        sfx.brick(0.8 + Math.min(10, e.chain) * 0.12);
        if (e.chain >= 2) sfx.coin();
        for (const gr of g.popping) for (const [x, y] of gr.cells) for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 180;
          fx.push({ k: 'pt', x: (x + 0.5) * CS, y: (y - 0.5) * CS, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, c: TOKENS[gr.c].c, s: 3 + Math.random() * 3, t: 0, d: 500 + Math.random() * 300 });
        }
        fx.push({ k: 'txt', x: (e.x + 0.5) * CS, y: (e.y - 0.5) * CS, txt: `+${fmt(e.pts)}`, sub: e.chain >= 2 ? `chaîne ×${e.chain}` : '', t: 0, d: 900 });
        if (e.chain >= 3) shake = Math.max(shake, 2 + e.chain);
      } else if (e.k === 'chain') {
        fx.push({ k: 'pop', title: `Chaîne de ${e.chain} !`, sub: `+${e.br} ${CUR}`, t: 0, d: e.chain >= 5 ? 1800 : 1300 });
        if (e.chain >= 5) { sfx.bonus(); coinRain(e.chain >= 7 ? 14 : 8); } else sfx.coin();
      } else if (e.k === 'allclear') {
        fx.push({ k: 'pop', title: 'Puits vidé !', sub: `+${ALL_CLEAR_BR} ${CUR}`, t: 0, d: 1800 }); sfx.win(true); coinRain(10);
      }
    }
    g.ev.length = 0;
  }
  function hud() {
    if (!g) return;
    const key = `${g.score}|${g.lv}|${g.br}|${g.bestChain}`;
    if (key === hudKey) return; hudKey = key;
    const s = $('#ge-score', stage), inf = $('#ge-info', stage);
    if (s) s.textContent = fmt(g.score);
    const best = Math.max(g.score, wallet.stats.geleesBest || 0);
    if (inf) inf.textContent = `Niveau ${g.lv}${g.bestChain >= 2 ? ` · chaîne ×${g.bestChain}` : ''} · record ${fmt(best)} · +${fmt(g.br)} ${CUR}`;
  }
  function animate(dt) {
    const s = dt / 1000;
    for (const e of fx) { e.t += dt; if (e.k === 'pt') { e.vy += 600 * s; e.x += e.vx * s; e.y += e.vy * s; } }
    fx = fx.filter((e) => e.t < e.d);
    shake *= Math.pow(0.85, dt / 16);
    slideX *= Math.pow(0.55, dt / 16); if (Math.abs(slideX) < 0.01) slideX = 0;
  }

  /* ---------------- dessin ---------------- */
  function resize() {
    if (!cv) return;
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse), (max-width: 700px)').matches;
    const top = document.querySelector('.topbar'), bar = $('.ge-bar', stage), pad = $('.tt-pad', stage);
    const nav = document.querySelector('.nav'), navH = nav && getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0; // barre du bas sur téléphone
    const used = (top ? top.offsetHeight : 60) + (bar ? bar.offsetHeight : 50) + (touch && pad ? pad.offsetHeight + 12 : 0) + navH + 24;
    const availW = Math.min(stage.clientWidth || 360, 460) - 4, availH = Math.max(touch ? 280 : 340, window.innerHeight - used);
    sc = Math.max(0.5, Math.min(availW / LW, availH / LH));
    dpr = window.devicePixelRatio || 1;
    const w = Math.round(LW * sc), h = Math.round(LH * sc);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    draw();
  }
  // position à l'écran (unités) d'une case du puits : la ligne 1 est en haut
  const PX = (x) => PAD + x * CS, PY = (y) => PAD + (y - 1) * CS;

  function draw() {
    if (!ctx || !g) return;
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    ctx.clearRect(0, 0, LW, LH);
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // puits
    const bg = ctx.createLinearGradient(0, PAD, 0, PAD + BH); bg.addColorStop(0, '#16352a'); bg.addColorStop(1, '#0a1c13');
    ctx.fillStyle = bg; rr(PAD - 3, PAD - 3, BW + 6, BH + 6, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(PX(x), PAD); ctx.lineTo(PX(x), PAD + BH); ctx.stroke(); }
    // case d'arrivée (croix), rouge quand le tas monte
    const dang = danger(g), bl = dang ? 0.5 + 0.5 * Math.sin(performance.now() / 120) : 0;
    ctx.strokeStyle = dang ? `rgba(255,70,80,${0.5 + 0.5 * bl})` : 'rgba(255,110,110,.35)'; ctx.lineWidth = 3;
    const xx = PX(SPAWN_X) + CS / 2, xy = PY(1) + CS / 2, k = CS * 0.22;
    ctx.beginPath(); ctx.moveTo(xx - k, xy - k); ctx.lineTo(xx + k, xy + k); ctx.moveTo(xx + k, xy - k); ctx.lineTo(xx - k, xy + k); ctx.stroke();
    if (dang) { ctx.fillStyle = `rgba(255,40,50,${0.05 + 0.08 * bl})`; ctx.fillRect(PAD, PAD, BW, BH); }

    ctx.save(); ctx.beginPath(); ctx.rect(PAD - 3, PAD - 3, BW + 6, BH + 6); ctx.clip();
    // gelées posées (les ponts entre voisines de la même couleur d'abord)
    const skip = new Set(), popSet = new Map();
    for (const f of g.falling) skip.add(f.y * COLS + f.x);
    for (const gr of g.popping) for (const [x, y] of gr.cells) popSet.set(y * COLS + x, gr.c);
    const fixed = (x, y) => y >= 1 && g.b[y][x] && !skip.has(y * COLS + x);
    for (let y = 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!fixed(x, y)) continue;
      const c = g.b[y][x], T = TOKENS[c], p = popSet.has(y * COLS + x);
      ctx.fillStyle = T.c2; ctx.globalAlpha = p ? popFade() : 1;
      if (x + 1 < COLS && fixed(x + 1, y) && g.b[y][x + 1] === c) ctx.fillRect(PX(x) + CS / 2, PY(y) + CS * 0.2, CS, CS * 0.6);
      if (y + 1 < ROWS && fixed(x, y + 1) && g.b[y + 1][x] === c) ctx.fillRect(PX(x) + CS * 0.2, PY(y) + CS / 2, CS * 0.6, CS);
      ctx.globalAlpha = 1;
    }
    for (let y = 1; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!fixed(x, y)) continue;
      const p = popSet.has(y * COLS + x);
      const pr = p ? 1 - g.t / g.t0 : 0, R = CS * 0.46 * (p ? 1 + 0.15 * Math.sin(pr * Math.PI) - 0.5 * Math.max(0, pr - 0.6) : 1);
      jelly(ctx, g.b[y][x], PX(x) + CS / 2, PY(y) + CS / 2, R, p ? popFade() : 1, p ? 0.5 + 0.5 * Math.sin(performance.now() / 45) : 0);
    }
    // gelées qui tombent
    if (g.phase === 'drop') {
      const el = g.t0 - g.t;
      for (const f of g.falling) { const y = Math.min(f.y, f.from + Math.max(0, el / ROW_MS)); if (y < 0.5) continue; jelly(ctx, f.c, PX(f.x) + CS / 2, PY(y) + CS / 2, CS * 0.46); }
    }
    // paire en cours, avec son ombre d'arrivée
    if (g.cur && g.phase === 'fall' && (state === 'play' || state === 'paused')) {
      const p = g.cur, ly = landingY(g), [cx, cy] = childPos({ ...p, y: ly });
      ctx.globalAlpha = 0.28;
      for (const [x, y, c] of [[p.x, ly, p.a], [cx, cy, p.b]]) if (y >= 1) { ctx.strokeStyle = TOKENS[c].c; ctx.lineWidth = 2.5; rr(PX(x) + 5, PY(y) + 5, CS - 10, CS - 10, 12); ctx.stroke(); }
      ctx.globalAlpha = 1;
      const ox = slideX * CS, off = [[0, -1], [1, 0], [0, 1], [-1, 0]][p.r];
      jelly(ctx, p.a, PX(p.x) + CS / 2 + ox, PY(p.y) + CS / 2, CS * 0.46);
      jelly(ctx, p.b, PX(p.x + off[0]) + CS / 2 + ox, PY(p.y + off[1]) + CS / 2, CS * 0.46);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; rr(PX(p.x) + 3 + ox, PY(p.y) + 3, CS - 6, CS - 6, 14); ctx.stroke(); // pivot
    }
    ctx.restore();

    // colonne de droite : paires suivantes
    const sx = PAD + BW + PAD + 6;
    ctx.fillStyle = '#9fb8a8'; ctx.font = '700 13px Rubik, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Suivant', sx, PAD + 14);
    for (let i = 0; i < 2; i++) {
      const [a, b] = g.queue[i], s = i ? 0.72 : 1, bx = sx + 14 + (i ? 30 : 0), by = PAD + 30 + (i ? 104 : 0);
      ctx.fillStyle = 'rgba(255,255,255,.05)'; rr(bx - 10, by - 6, CS * s + 20, CS * s * 2 + 12, 10); ctx.fill();
      jelly(ctx, b, bx + (CS * s) / 2, by + (CS * s) / 2, CS * 0.46 * s);
      jelly(ctx, a, bx + (CS * s) / 2, by + CS * s * 1.5, CS * 0.46 * s);
    }
    ctx.fillStyle = '#9fb8a8'; ctx.fillText('Niveau', sx, PAD + 250); ctx.fillStyle = '#fff6c4'; ctx.font = '800 26px Rubik, system-ui, sans-serif'; ctx.fillText(String(g.lv), sx, PAD + 280);
    ctx.fillStyle = '#9fb8a8'; ctx.font = '700 13px Rubik, system-ui, sans-serif'; ctx.fillText('Chaîne max', sx, PAD + 316); ctx.fillStyle = '#f5c542'; ctx.font = '800 26px Rubik, system-ui, sans-serif'; ctx.fillText(g.bestChain ? '×' + g.bestChain : '—', sx, PAD + 346);

    // effets
    for (const e of fx) if (e.k === 'pt') { ctx.globalAlpha = Math.max(0, 1 - e.t / e.d); ctx.fillStyle = e.c; ctx.beginPath(); ctx.arc(PAD + e.x, PAD + e.y, e.s, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of fx) if (e.k === 'txt') {
      const p = e.t / e.d; ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      const y = PAD + e.y - p * 40, x = Math.max(PAD + 50, Math.min(PAD + BW - 50, PAD + e.x));
      ctx.font = '800 22px Rubik, system-ui, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#04100a'; ctx.strokeText(e.txt, x, y); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.txt, x, y);
      if (e.sub) { ctx.font = '800 14px Rubik, system-ui, sans-serif'; ctx.strokeText(e.sub, x, y + 19); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, x, y + 19); }
    }
    const pops = fx.filter((e) => e.k === 'pop');
    if (pops.length) {
      const e = pops[pops.length - 1], p = e.t / e.d, a = p < 0.1 ? p / 0.1 : p > 0.75 ? (1 - p) / 0.25 : 1, z = p < 0.12 ? 1 + (0.12 - p) * 3 : 1;
      const cx = PAD + BW / 2, cy = PAD + BH * 0.33;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = 'rgba(4,16,10,.65)'; rr(cx - 110, cy - 42, 220, 84, 16); ctx.fill();
      ctx.font = `800 ${Math.round(26 * z)}px Rubik, system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = '#04100a';
      ctx.strokeText(e.title, cx, cy - 10); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.title, cx, cy - 10);
      ctx.font = `800 ${Math.round(17 * z)}px Rubik, system-ui, sans-serif`; ctx.strokeText(e.sub, cx, cy + 20); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, cx, cy + 20);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  const popFade = () => (g.phase === 'pop' ? Math.max(0, Math.min(1, (g.t / g.t0) * 1.6)) : 1);
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  /* ---------------- pause, gains, fin ---------------- */
  function togglePause() {
    if (state === 'play') { state = 'paused'; release(); overlay('Pause', 'P, Échap ou un clic pour reprendre'); draw(); }
    else if (state === 'paused') { state = 'play'; const o = $('#ge-over', stage); if (o) o.hidden = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    const b = $('#ge-pause', stage); if (b) b.textContent = state === 'paused' ? 'Reprendre' : 'Pause';
  }
  function overlay(t, sub) { const o = $('#ge-over', stage); if (!o) return; o.innerHTML = `<b>${t}</b><small>${sub}</small>`; o.hidden = false; o.onclick = () => state === 'paused' && togglePause(); }

  function payout() {
    const p = g.paid, st = wallet.stats;
    const amount = Math.max(0, g.br - p.br);
    if (g.score > (st.geleesBest || 0)) { st.geleesBest = g.score; if (g.score > 0) g.pb = true; }
    if (g.bestChain > (st.geleesChainBest || 0)) st.geleesChainBest = g.bestChain;
    if (g.lv > (st.geleesLv || 0)) st.geleesLv = g.lv;
    const extra = { Groups: g.groups - p.groups, Popped: g.popped - p.popped, Pairs: g.pairs - p.pairs, Score: g.score - p.score, AllClear: g.allClears - p.allClears };
    for (const L of [3, 5, 7]) if (g.bestChain >= L && (p.chain || 0) < L) extra['Chain' + L] = 1; // parties ayant fait cette chaîne
    const meta = { log: { sec: Math.round((g.ms - p.ms) / 1000), actions: g.pairs - p.pairs, score: g.score, chain: g.bestChain } };
    if (g.bestChain >= 7 && (p.chain || 0) < 7) meta.feed = { txt: `a fait une chaîne de ${g.bestChain} à`, tail: `(${fmt(g.score)} points)` };
    else if (g.pb && g.score >= 50000) meta.feed = { txt: 'a battu son record à', tail: `: ${fmt(g.score)} points` };
    wallet.freeReward('gelees', amount, extra, meta);
    if (g.score > 0) recRes = submitRecord(wallet, 'gelees', { v: g.score, t: g.ms });
    g.paid = { br: g.br, score: g.score, groups: g.groups, popped: g.popped, pairs: g.pairs, allClears: g.allClears, ms: g.ms, chain: g.bestChain };
    return amount;
  }
  function over(quit) {
    if (!g || state === 'over') return;
    state = 'over'; g.over = true; release();
    const amount = payout();
    overlay(quit ? 'Partie abandonnée' : 'Le puits est bouché !', `${fmt(g.score)} points`);
    if (!quit) sfx.lose();
    if (amount >= 60) coinRain(12);
    draw();
    const s = g;
    endTimer = setTimeout(() => {
      if (!alive || g !== s) return;
      const det = `${fmt(s.groups)} groupe${s.groups > 1 ? 's' : ''} éclaté${s.groups > 1 ? 's' : ''} · plus longue chaîne : <b>${s.bestChain ? '×' + s.bestChain : 'aucune'}</b> · niveau ${s.lv}${s.allClears ? ` · ${s.allClears} puits vidé${s.allClears > 1 ? 's' : ''}` : ''} · ${fmtCs(s.ms)}`;
      const rec = recRes ? `<br>${recordEndHTML('gelees', recRes, wallet)}` : '';
      stage.insertAdjacentHTML('beforeend', endCardHTML({ win: s.pb, title: `${fmt(s.score)} points`, amount, text: `${det}.${rec}` }));
      $('[data-again]', stage).onclick = () => start();
      $('.fg-end', stage).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, quit ? 150 : 1000);
  }

  /* ---------------- commandes ---------------- */
  function release() { held.left = held.right = held.down = false; dir = 0; dasT = arrT = 0; if (g) g.soft = false; }
  function press(k, e) {
    if (k === 'pause') { togglePause(); return; }
    if (!playing()) return;
    if (e && e.isTrusted === false) return; // un script qui simule des touches ne joue pas
    if (k === 'left' || k === 'right') { held[k] = true; dir = k === 'left' ? -1 : 1; dasT = 0; arrT = 0; shift(dir); }
    else if (k === 'down') held.down = true;
    else if (k === 'cw') turn(1);
    else if (k === 'ccw') turn(-1);
    else if (k === 'drop') drop();
  }
  function unpress(k) {
    if (k === 'left' || k === 'right') { held[k] = false; const o = k === 'left' ? 'right' : 'left'; dir = held[o] ? (o === 'left' ? -1 : 1) : 0; dasT = 0; arrT = 0; }
    if (k === 'down') held.down = false;
  }
  const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'cw', x: 'cw', X: 'cw', z: 'ccw', Z: 'ccw', w: 'ccw', W: 'ccw', ' ': 'drop', p: 'pause', P: 'pause', Escape: 'pause', q: 'left', a: 'left', d: 'right', s: 'down' };
  const onKey = (e) => {
    if (document.querySelector('.modal-backdrop') || (e.target.closest && e.target.closest('input,textarea,select'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((state === 'over' || state === 'intro') && e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { start(); return; }
    if (state !== 'play' && state !== 'paused') return;
    const k = KEYMAP[e.key]; if (!k) return;
    e.preventDefault();
    if (e.target.closest && e.target.closest('button')) e.target.blur();
    if (e.repeat) return;
    press(k, e);
  };
  const onKeyUp = (e) => { const k = KEYMAP[e.key]; if (k) unpress(k); };
  function bindPad() {
    $$('.tt-pad button', stage).forEach((b) => {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); press(k, e); });
      const up = () => unpress(k);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }
  // gestes sur le puits : glisser = déplacer, toucher = tourner, glisser vite vers le bas = chute
  function bindTouch() {
    let s = null;
    cv.addEventListener('pointerdown', (e) => {
      if (state === 'paused') { togglePause(); return; }
      if (e.pointerType === 'mouse') { if (playing() && e.button === 0 && e.isTrusted) turn(1); return; }
      s = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, ax: e.clientX, ay: e.clientY };
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!s || !playing()) return;
      const stp = CS * sc * 0.9;
      while (e.clientX - s.ax >= stp) { s.ax += stp; shift(1); s.moved = true; }
      while (s.ax - e.clientX >= stp) { s.ax -= stp; shift(-1); s.moved = true; }
      if (e.clientY - s.ay >= stp && Math.abs(e.clientY - s.y) > Math.abs(e.clientX - s.x)) { s.ay = e.clientY; g.cur && (g.soft = true); s.moved = true; held.down = true; }
    });
    cv.addEventListener('pointerup', (e) => {
      if (!s) return;
      const dt = performance.now() - s.t, dx = e.clientX - s.x, dy = e.clientY - s.y;
      held.down = false;
      if (playing() && e.isTrusted) {
        if (dy > CS * sc * 2 && dt < 260 && dy > Math.abs(dx) * 1.5) drop();
        else if (!s.moved && Math.hypot(dx, dy) < 12 && dt < 300) turn(1);
      }
      s = null;
    });
    cv.addEventListener('pointercancel', () => { s = null; held.down = false; });
    cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (playing()) turn(-1); });
  }

  const onVis = () => { if (document.visibilityState === 'hidden' && state === 'play') togglePause(); };
  const onBlur = () => release();
  const onResize = () => { if (cv && state !== 'intro') resize(); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  intro();
  return () => {
    alive = false; cancelAnimationFrame(raf); clearTimeout(endTimer);
    document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); window.removeEventListener('resize', onResize);
    if (g && (state === 'play' || state === 'paused') && (g.pairs > g.paid.pairs || g.br > g.paid.br)) payout(); // on paie ce qui est acquis
  };
}

// Illustration de la carte du lobby (cadre 200 × 145)
export function geleesArtSVG() {
  const J = (k, x, y) => { const T = TOKENS[k]; return `<rect x="${x}" y="${y}" width="17" height="17" rx="7" fill="${T.c2}"/><rect x="${x + 1.5}" y="${y + 1}" width="13" height="12" rx="5.5" fill="${T.c}"/><ellipse cx="${x + 5}" cy="${y + 4.5}" rx="3" ry="1.6" fill="#fff" opacity=".5"/>`; };
  const cells = [[1, 0, 4], [1, 1, 4], [2, 2, 4], [2, 3, 4], [3, 4, 4], [3, 5, 4], [2, 0, 3], [3, 1, 3], [3, 2, 3], [4, 3, 3], [4, 4, 3], [1, 5, 3], [4, 0, 2], [4, 1, 2], [1, 4, 2], [2, 5, 2], [2, 4, 1]];
  const h = cells.map(([k, x, y]) => J(k, 49 + x * 18, 4 + y * 18)).join('');
  return `<svg viewBox="0 0 200 145" class="art-gelees" aria-hidden="true"><rect x="47" y="2" width="112" height="96" rx="6" fill="#0d2419" stroke="#ffffff1a"/>${h}${J(5, 76, 6)}${J(5, 76, 24)}
    <text x="100" y="116" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="800" font-size="13" fill="#f5c542">chaîne ×5 !</text><text x="100" y="133" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="700" font-size="9.5" fill="#cfe0d5">4 gelées pareilles éclatent</text></svg>`;
}
