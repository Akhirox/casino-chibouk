// Fusion de fruits — mini-jeu gratuit (V44). On lâche des fruits dans une caisse : deux fruits identiques qui se touchent
// fusionnent, de la myrtille jusqu'au durian. Règles et physique dans fruits-core.js (sans DOM).
//  · Classique : sans limite de temps, la partie est gardée dans le navigateur, record au score.
//  · Express : 2 minutes pour marquer le plus de points.
// Gains : palier selon le plus gros fruit + 150 par Festin du Roi Singe + 1 Brundle par 50 points, payés à la fin
// de la partie ou en quittant la page (le reste sera payé à la fin si on reprend la partie sauvegardée).
// Souris : viser, cliquer pour lâcher. Téléphone : glisser le doigt pour viser, lever pour lâcher.
// Clavier : ← → (ou Q D / A D) viser, Espace / ↓ / Entrée lâcher, P / Échap pause.
import { $, fmt, coinRain, CUR } from '../ui.js';
import { sfx } from '../sfx.js';
import { icon } from '../art.js';
import { modesHTML, bindModes, savedLevel, saveLevel, endCardHTML, fmtTime } from './free-common.js';
import { submitRecord, recordEndHTML, fmtCs } from '../records.js';
import { FRUITS, MAX_LV, MODES, PALIER, FEAST_BR, DIV, W, H, LINE, DROP_Y, DANGER_MS, rewardOf, newGame, drop, step, canDrop, clampX, fillLevel, serialize, restore } from './fruits-core.js';

export const FRUITS_MODES = [
  { name: 'Classique', desc: 'Sans limite de temps : va le plus loin possible, la partie est gardée si tu quittes', key: 'classic' },
  { name: 'Express', desc: '2 minutes chrono pour marquer un maximum de points', key: 'rush' },
];
export const FR_TOP = PALIER[MAX_LV]; // palier du durian (affiché sur la carte du lobby)
const WALL = 14;                      // épaisseur des parois (unités de la caisse)
const AIM_SPEED = 430;                // visée au clavier (unités / s)
const SAVE_MS = 2000;

/* ---------------- dessin des fruits ---------------- */
// petit générateur pseudo-aléatoire : les taches et les fibres sont les mêmes à chaque dessin
const seeded = (n) => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
function leaf(x, cx, cy, len, ang, col = '#3fae49') {
  x.save(); x.translate(cx, cy); x.rotate(ang);
  x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0); x.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
  x.fillStyle = col; x.fill();
  x.strokeStyle = '#ffffff55'; x.lineWidth = Math.max(0.6, len * 0.05); x.beginPath(); x.moveTo(len * 0.1, 0); x.lineTo(len * 0.85, 0); x.stroke();
  x.restore();
}
function stem(x, R, col = '#6b4423') {
  x.strokeStyle = col; x.lineWidth = Math.max(1.2, R * 0.09); x.lineCap = 'round';
  x.beginPath(); x.moveTo(0, -R * 0.82); x.quadraticCurveTo(R * 0.05, -R * 1.02, R * 0.16, -R * 1.06); x.stroke();
}
function dots(x, R, n, size, col, seed, rMax = 0.86) {
  const rnd = seeded(seed); x.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R * rMax;
    x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, size * (0.6 + rnd() * 0.6), 0, Math.PI * 2); x.fill();
  }
}
// Dessine le fruit lv centré en (0, 0), de rayon R (pixels)
export function paintFruit(x, lv, R) {
  const F = FRUITS[lv];
  const g = x.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R);
  g.addColorStop(0, F.c); g.addColorStop(1, F.c2);
  x.save();
  x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fillStyle = g; x.fill();
  x.save(); x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.clip();
  if (lv === 1) { // myrtille : pruine et couronne
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(-R, -R, 2 * R, 2 * R);
    x.fillStyle = '#262b6e'; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? R * 0.11 : R * 0.27; x.lineTo(Math.cos(a) * d, -R * 0.5 + Math.sin(a) * d); }
    x.closePath(); x.fill();
  } else if (lv === 2) { // litchi : peau à picots
    const rnd = seeded(7); x.strokeStyle = 'rgba(110,8,30,.45)'; x.lineWidth = Math.max(0.6, R * 0.05);
    for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R * 0.9, cx = Math.cos(a) * d, cy = Math.sin(a) * d; x.beginPath(); x.moveTo(cx - R * 0.08, cy + R * 0.05); x.lineTo(cx, cy - R * 0.07); x.lineTo(cx + R * 0.08, cy + R * 0.05); x.stroke(); }
  } else if (lv === 3) { // fruit de la passion : mouchetures
    dots(x, R, 30, R * 0.045, 'rgba(255,230,255,.55)', 11);
  } else if (lv === 4) { // kumquat : pores
    dots(x, R, 40, R * 0.025, 'rgba(160,60,0,.35)', 13);
  } else if (lv === 5) { // citron vert : pores et reflet clair
    dots(x, R, 50, R * 0.022, 'rgba(30,90,10,.35)', 17);
    x.fillStyle = 'rgba(230,255,190,.18)'; x.beginPath(); x.arc(-R * 0.1, -R * 0.1, R * 0.7, 0, Math.PI * 2); x.fill();
  } else if (lv === 6) { // mangue : jaune lisse, base verte, petite joue orangée
    const b = x.createLinearGradient(-R, R, R * 0.2, -R * 0.2); b.addColorStop(0, 'rgba(120,190,40,.6)'); b.addColorStop(0.45, 'rgba(120,190,40,0)'); x.fillStyle = b; x.fillRect(-R, -R, 2 * R, 2 * R);
    const j = x.createRadialGradient(R * 0.5, -R * 0.45, 0, R * 0.5, -R * 0.45, R * 0.5); j.addColorStop(0, 'rgba(255,120,40,.55)'); j.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = j; x.fillRect(-R, -R, 2 * R, 2 * R);
  } else if (lv === 7) { // fruit du dragon : écailles roses à pointe verte
    const rnd = seeded(41);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.3, d = R * (0.35 + (i % 2) * 0.32), cx = Math.cos(a) * d, cy = Math.sin(a) * d, s = R * 0.24;
      x.save(); x.translate(cx, cy); x.rotate(a + Math.PI / 2);
      x.beginPath(); x.moveTo(-s * 0.55, s * 0.3); x.quadraticCurveTo(0, -s * 0.2, s * 0.1, -s * 1.05); x.quadraticCurveTo(s * 0.25, -s * 0.2, s * 0.55, s * 0.3); x.closePath();
      x.fillStyle = '#ff8ccf'; x.fill();
      x.beginPath(); x.moveTo(-s * 0.12, -s * 0.55); x.quadraticCurveTo(s * 0.05, -s * 0.75, s * 0.1, -s * 1.05); x.quadraticCurveTo(s * 0.2, -s * 0.7, s * 0.22, -s * 0.5); x.closePath();
      x.fillStyle = '#5ccc4a'; x.fill();
      x.restore();
    }
  } else if (lv === 8) { // avocat : peau sombre et granuleuse
    dots(x, R, 90, R * 0.03, 'rgba(10,30,5,.45)', 23, 0.95);
    dots(x, R, 60, R * 0.022, 'rgba(160,210,110,.35)', 29, 0.95);
  } else if (lv === 9) { // noix de coco : fibres et trois yeux
    const rnd = seeded(29); x.strokeStyle = 'rgba(235,200,160,.35)'; x.lineWidth = Math.max(0.8, R * 0.025); x.lineCap = 'round';
    for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R, cx = Math.cos(a) * d, cy = Math.sin(a) * d, t = rnd() * Math.PI, l = R * (0.08 + rnd() * 0.1); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(t) * l, cy + Math.sin(t) * l); x.stroke(); }
    x.fillStyle = '#2b1709';
    for (const [ex, ey] of [[-0.2, -0.42], [0.2, -0.42], [0, -0.16]]) { x.beginPath(); x.ellipse(R * ex, R * ey, R * 0.085, R * 0.11, 0, 0, Math.PI * 2); x.fill(); }
  } else if (lv === 10) { // ananas : écailles en losanges
    x.strokeStyle = 'rgba(110,70,0,.7)'; x.lineWidth = Math.max(0.9, R * 0.035);
    const st = R * 0.32;
    for (let k = -4; k <= 4; k++) { x.beginPath(); x.moveTo(-R + k * st, -R); x.lineTo(R + k * st, R); x.stroke(); x.beginPath(); x.moveTo(R + k * st, -R); x.lineTo(-R + k * st, R); x.stroke(); }
    const rnd = seeded(31); x.fillStyle = 'rgba(120,70,0,.5)';
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const cx = (i + j) * st * 0.5, cy = (j - i) * st * 0.5 + st * 0.5; if (rnd() < 0.85) { x.beginPath(); x.arc(cx, cy, R * 0.035, 0, Math.PI * 2); x.fill(); } }
  } else if (lv === 11) { // durian : épines
    x.fillStyle = 'rgba(70,90,10,.55)';
    const rnd = seeded(37);
    for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R * 0.86, cx = Math.cos(a) * d, cy = Math.sin(a) * d, s = R * 0.075; x.beginPath(); x.moveTo(cx, cy - s); x.lineTo(cx + s * 0.85, cy + s * 0.6); x.lineTo(cx - s * 0.85, cy + s * 0.6); x.closePath(); x.fill(); }
    x.fillStyle = 'rgba(255,255,200,.35)';
    for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R * 0.86; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d - R * 0.03, R * 0.018, 0, Math.PI * 2); x.fill(); }
  }
  x.restore(); // fin du découpage
  // reflet et contour
  x.fillStyle = 'rgba(255,255,255,.33)'; x.beginPath(); x.ellipse(-R * 0.36, -R * 0.44, R * 0.3, R * 0.16, -0.55, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = Math.max(1, R * 0.04); x.beginPath(); x.arc(0, 0, R - x.lineWidth / 2, 0, Math.PI * 2); x.stroke();
  // ce qui dépasse : tiges, feuilles, épines du durian, couronne de l'ananas
  if (lv === 2 || lv === 3) stem(x, R);
  if (lv === 4 || lv === 6) { stem(x, R); leaf(x, R * 0.12, -R * 0.98, R * 0.5, -0.35, lv === 4 ? '#3fae49' : '#2f8f3a'); }
  if (lv === 7) { for (const [a, l] of [[-2.0, 0.34], [-1.57, 0.4], [-1.14, 0.34]]) leaf(x, Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, R * l, a, '#3fae49'); }
  if (lv === 8) stem(x, R, '#4a2e14');
  if (lv === 10) { for (const [a, l, c] of [[-2.35, 0.55, '#2b7a32'], [-0.8, 0.55, '#2b7a32'], [-2.0, 0.7, '#2f8f3a'], [-1.15, 0.7, '#2f8f3a'], [-1.78, 0.8, '#3fae49'], [-1.37, 0.8, '#3fae49'], [-1.5718, 0.88, '#58c35e']]) leaf(x, 0, -R * 0.78, R * l, a, c); }
  if (lv === 11) {
    x.fillStyle = F.c2;
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), b = 0.13; x.beginPath(); x.moveTo(Math.cos(a - b) * R * 0.95, Math.sin(a - b) * R * 0.95); x.lineTo(c * R * 1.07, s * R * 1.07); x.lineTo(Math.cos(a + b) * R * 0.95, Math.sin(a + b) * R * 0.95); x.closePath(); x.fill(); }
  }
  x.restore();
}
// Image (canvas) d'un fruit, pour les écrans en HTML
function fruitCanvas(lv, px) {
  const dpr = window.devicePixelRatio || 1, c = document.createElement('canvas');
  c.width = c.height = Math.ceil(px * dpr); c.style.width = c.style.height = px + 'px';
  const x = c.getContext('2d'); x.scale(dpr, dpr); x.translate(px / 2, px / 2 + px * 0.04); paintFruit(x, lv, px * 0.4);
  return c;
}
let urlCache = {};
const fruitURL = (lv) => urlCache[lv] || (urlCache[lv] = fruitCanvas(lv, 48).toDataURL());
const fruitImg = (lv, cls = 'fr-ico') => `<img src="${fruitURL(lv)}" class="${cls}" alt="${FRUITS[lv].name}" title="${FRUITS[lv].name}">`;

export function mount(view, { wallet }) {
  let alive = true, mode = savedLevel('chibouk_fruits_mode', 0, 1), state = 'intro';
  let g = null, recRes = null, raf = 0, last = 0, saveT = 0, quitArm = 0, endTimer = 0, dangerBeep = 0, hudKey = '';
  let aim = W / 2, keyDir = 0;
  const held = { left: false, right: false };
  let fx = [], shake = 0;
  // dessin
  let cv = null, ctx = null, sc = 1, dpr = 1, ox = 0, oy = 0, sprites = [];
  const saveKey = (m) => `chibouk_fruits_${wallet.uid || 'x'}_${m}`;

  view.innerHTML = `<div class="fg-wrap fr-wrap">
    <div class="game-head"><h1>Fusion de <span>fruits</span></h1><div class="actions"><span class="gc-tag">Gratuit · paliers jusqu'à +${FR_TOP} ${CUR} · +1 par ${DIV} pts</span></div></div>
    <div id="fg-stage"></div></div>`;
  const stage = $('#fg-stage', view);

  /* ---------------- sauvegarde (Classique) ---------------- */
  function loadSave(m) {
    if (m !== 0) return null;
    try { const sv = restore(JSON.parse(localStorage.getItem(saveKey(m)) || 'null'), m); return sv && sv.drops > 0 ? sv : null; } catch { return null; }
  }
  function save() { if (!g || g.over || g.mode !== 0) return; try { localStorage.setItem(saveKey(0), JSON.stringify(serialize(g))); } catch {} }
  function clearSave(m) { try { localStorage.removeItem(saveKey(m)); } catch {} }

  /* ---------------- écran d'accueil ---------------- */
  function intro() {
    state = 'intro'; g = null; cancelAnimationFrame(raf);
    const s = wallet.stats, sv = loadSave(mode);
    const ladder = Array.from({ length: MAX_LV }, (_, i) => fruitImg(i + 1)).join('<i>›</i>');
    stage.innerHTML = `<div class="qz-card fr-intro">
      <div class="fr-ladder-intro">${ladder}</div>
      <h2>Fais pousser le durian</h2>
      <p>Lâche les fruits dans la caisse. Deux fruits identiques qui se touchent fusionnent en un fruit plus gros : myrtille, litchi, fruit de la passion… jusqu'au <b>durian</b>. Ne laisse pas la caisse déborder au-dessus de la ligne rouge !</p>
      <p class="fr-feast-hint">Seuls les 5 plus petits fruits tombent, chacun avec la même chance : les autres s'obtiennent en fusionnant.<br>Deux durians qui se touchent : <b>Festin du Roi Singe</b>, +${FEAST_BR} ${CUR}.</p>
      ${modesHTML(FRUITS_MODES, mode, (l, i) => `+${PALIER[MAX_LV]} ${CUR} pour le durian · +1 par ${DIV} pts${s['fruitsBest' + i] ? ` · record ${fmt(s['fruitsBest' + i])} pts` : ''}`, 'fruits')}
      <div class="tt-keys fr-keys"><span>souris : viser, <kbd>clic</kbd> lâcher</span><span><kbd>←</kbd><kbd>→</kbd> viser</span><span><kbd>Espace</kbd><kbd>↓</kbd> lâcher</span><span><kbd>P</kbd> pause</span></div>
      <p class="muted fr-touch">Sur téléphone : glisse ton doigt pour viser, lève-le pour lâcher le fruit.</p>
      ${sv ? `<p class="sb-resume">Partie en cours : <b>${fmt(sv.score)} points</b>, ${fruitImg(sv.top, 'fr-ico-inline')} ${FRUITS[sv.top].name}</p>
        <div class="qz-end-btns"><button class="btn btn-gold btn-lg" id="fr-resume">Reprendre</button><button class="btn btn-ghost" id="fr-new">Nouvelle partie</button></div>`
        : '<button class="btn btn-gold btn-lg" id="fr-start">Jouer</button>'}</div>`;
    bindModes(stage, (i) => { mode = i; saveLevel('chibouk_fruits_mode', i); sfx.click(); intro(); });
    if (sv) {
      $('#fr-resume', stage).onclick = () => start(sv);
      $('#fr-new', stage).onclick = () => { finishSaved(sv); start(); };
    } else $('#fr-start', stage).onclick = () => start();
  }
  // nouvelle partie alors qu'une autre était sauvegardée : l'ancienne est terminée et payée
  function finishSaved(sv) {
    clearSave(sv.mode);
    if (sv.drops > sv.paid.drops || sv.score > sv.paid.score) payout(sv);
  }

  /* ---------------- partie ---------------- */
  function start(sv = null) {
    clearTimeout(endTimer);
    g = sv || newGame(mode);
    recRes = null; quitArm = 0; fx = []; shake = 0; saveT = 0; dangerBeep = 0; hudKey = '';
    aim = W / 2; keyDir = 0; held.left = held.right = false;
    state = 'play';
    stage.innerHTML = `<div class="fg-bar fr-bar"><span class="fg-timer" id="fr-score">0</span><span class="fg-info" id="fr-info"></span>
        <span class="fg-tools"><span class="fr-next" title="Fruit suivant">Suivant <span id="fr-next"></span></span><button class="btn btn-ghost btn-sm" id="fr-pause">Pause</button><button class="btn btn-ghost btn-sm" id="fr-quit">Abandonner</button></span></div>
      <div class="fr-box"><canvas id="fr-cv" class="fr-cv"></canvas><div class="sn-over fr-over" id="fr-over" hidden></div></div>
      <div class="fr-ladder" id="fr-ladder"></div>`;
    cv = $('#fr-cv', stage); ctx = cv.getContext('2d');
    $('#fr-pause', stage).onclick = togglePause;
    $('#fr-quit', stage).onclick = quit;
    bindPointer();
    hud(); ladder(); nextIcon();
    resize();
    sfx.click();
    save();
    setTimeout(() => focusGame(), 50);
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }

  // fait défiler la page pour avoir la barre du jeu, la caisse et l'échelle à l'écran
  function focusGame() {
    const bar = alive && $('.fr-bar', stage); if (!bar) return;
    const top = document.querySelector('.topbar'), y = bar.getBoundingClientRect().top + window.scrollY - (top ? top.offsetHeight : 0) - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  // Abandonner : deux clics (une longue partie perdue par erreur, ça fait mal)
  function quit() {
    if (state !== 'play' && state !== 'paused') return;
    const b = $('#fr-quit', stage);
    if (Date.now() - quitArm > 3000) { quitArm = Date.now(); if (b) b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { if (b && Date.now() - quitArm >= 3000) b.textContent = 'Abandonner'; }, 3100); return; }
    over(true);
  }

  function doDrop(e) {
    if (state !== 'play' || !g) return;
    if (e && e.isTrusted === false) return; // un script qui simule des clics ne joue pas
    const lv = g.cur, top0 = g.top, f = drop(g, aim);
    if (!f) return;
    if (g.top !== top0) ladder();
    sfx.flip();
    fx.push({ k: 'puff', x: f.x, y: f.y, r: FRUITS[lv].r, t: 0, d: 220 });
    nextIcon();
  }

  /* ---------------- boucle ---------------- */
  function loop(t) {
    if (!alive) return;
    const dt = Math.min(100, t - last); last = t;
    if (state === 'play' && g) {
      if (keyDir) aim += keyDir * AIM_SPEED * dt / 1000;
      aim = clampX(aim, g.cur);
      const ev = step(g, dt);
      events(ev);
      if (g.mode === 0) { saveT += dt; if (saveT >= SAVE_MS) { saveT = 0; save(); } }
      if (g.danger > 0) { dangerBeep -= dt; if (dangerBeep <= 0) { dangerBeep = g.danger > DANGER_MS * 0.6 ? 250 : 500; sfx.tick(); } } else dangerBeep = 0;
      hud();
      if (ev.over) over(false);
    }
    animate(dt);
    draw();
    if (state === 'play' || fx.length || shake > 0.2) raf = requestAnimationFrame(loop);
  }

  function events(ev) {
    if (ev.thud > 0.15) sfx.bounce(0.6 + ev.thud * 0.4);
    for (const m of ev.merges) {
      sfx.brick(0.75 + m.lv * 0.09);
      const F = FRUITS[m.lv];
      fx.push({ k: 'ring', x: m.x, y: m.y, r: F.r, c: F.c, t: 0, d: 380 });
      for (let i = 0; i < 6 + m.lv; i++) { const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 220; fx.push({ k: 'pt', x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, c: i % 3 ? F.c : '#fff8d0', s: 3 + Math.random() * 4, t: 0, d: 500 + Math.random() * 300 }); }
      fx.push({ k: 'txt', x: m.x, y: m.y - F.r * 0.2, txt: `+${fmt(m.pts)}`, sub: m.chain >= 2 ? `cascade ×${m.chain}` : '', t: 0, d: 900 });
      if (m.chain >= 3) sfx.coin();
      if (m.lv >= 8) shake = Math.max(shake, 3 + (m.lv - 8) * 2);
    }
    for (const f of ev.feasts) {
      sfx.win(true); coinRain(16); shake = 12;
      fx.push({ k: 'ring', x: f.x, y: f.y, r: FRUITS[MAX_LV].r * 1.4, c: '#f5c542', t: 0, d: 700 });
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, v = 160 + Math.random() * 380; fx.push({ k: 'pt', x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, c: i % 2 ? '#f5c542' : FRUITS[MAX_LV].c, s: 4 + Math.random() * 5, t: 0, d: 900 + Math.random() * 400 }); }
      fx.push({ k: 'pop', title: 'Festin du Roi Singe !', sub: `+${fmt(f.pts)} pts · +${FEAST_BR} ${CUR}`, lv: 0, t: 0, d: 2200 });
    }
    if (ev.newTop) reached(ev.newTop);
  }
  // nouveau plus gros fruit de la partie
  function reached(lv) {
    ladder();
    if (lv < 6) return;
    const p = PALIER[lv];
    fx.push({ k: 'pop', title: `${FRUITS[lv].name} !`, sub: p ? `palier +${fmt(p)} ${CUR}` : '', lv, t: 0, d: lv >= 9 ? 1900 : 1400 });
    if (lv >= 10) { sfx.bonus(); coinRain(lv === MAX_LV ? 16 : 10); }
    else if (lv >= 8) sfx.bonus();
    else sfx.coin();
  }

  function hud() {
    if (!g) return;
    const limit = MODES[g.mode].time;
    const rest = limit ? Math.max(0, limit - Math.floor(g.ms / 1000)) : 0;
    const key = `${g.score}|${g.top}|${rest}|${g.feasts}`;
    if (key === hudKey) return;
    hudKey = key;
    const sc = $('#fr-score', stage), inf = $('#fr-info', stage);
    if (sc) sc.textContent = fmt(g.score);
    const best = Math.max(g.score, wallet.stats['fruitsBest' + g.mode] || 0);
    if (inf) inf.textContent = `${FRUITS_MODES[g.mode].name}${limit ? ` · ${fmtTime(rest)}` : ''} · record ${fmt(best)} · +${fmt(rewardOf(g.top, g.score, g.feasts))} ${CUR}`;
    if (inf) inf.classList.toggle('fr-low', !!limit && rest <= 15);
  }
  function nextIcon() {
    const el = $('#fr-next', stage); if (!el || !g) return;
    el.innerHTML = fruitImg(g.next, 'fr-ico-inline');
  }
  // échelle des fruits sous la caisse : les fruits atteints s'allument
  function ladder() {
    const el = $('#fr-ladder', stage); if (!el || !g) return;
    let h = '';
    for (let lv = 1; lv <= MAX_LV; lv++) h += `<span class="${lv <= g.top ? 'on' : lv === g.top + 1 ? 'next' : ''}" title="${FRUITS[lv].name}${PALIER[lv] ? ` · palier +${PALIER[lv]} ${CUR}` : ''}">${lv <= g.top + 1 ? fruitImg(lv) : '<b>?</b>'}</span>`;
    el.innerHTML = h + `<span class="fr-feast ${g.feasts ? 'on' : ''}" title="Festin du Roi Singe : deux durians qui se touchent">${icon('trophy')}${g.feasts ? `<small>×${g.feasts}</small>` : ''}</span>`;
  }

  function animate(dt) {
    const s = dt / 1000;
    for (const e of fx) { e.t += dt; if (e.k === 'pt') { e.vy += 700 * s; e.x += e.vx * s; e.y += e.vy * s; } }
    fx = fx.filter((e) => e.t < e.d);
    shake *= Math.pow(0.85, dt / 16);
  }

  /* ---------------- dessin ---------------- */
  function resize() {
    if (!cv) return;
    // place libre : hauteur de l'écran moins la barre du haut (collante), la barre du jeu et l'échelle des fruits
    const top = document.querySelector('.topbar'), bar = $('.fr-bar', stage), lad = $('#fr-ladder', stage);
    const used = (top ? top.offsetHeight : 60) + (bar ? bar.offsetHeight : 50) + (lad ? lad.offsetHeight + 10 : 50) + 24;
    const availW = Math.min(stage.clientWidth || 420, 480) - 4;
    const availH = Math.max(300, window.innerHeight - used);
    sc = Math.max(0.45, Math.min(availW / (W + 2 * WALL), availH / (H + WALL + 8)));
    dpr = window.devicePixelRatio || 1;
    const w = Math.round((W + 2 * WALL) * sc), h = Math.round((H + WALL + 8) * sc);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ox = WALL * sc; oy = 8 * sc;
    sprites = [null];
    for (let lv = 1; lv <= MAX_LV; lv++) {
      const R = FRUITS[lv].r * sc, size = Math.ceil(R * 2.3 * dpr), o = document.createElement('canvas');
      o.width = o.height = size;
      const x = o.getContext('2d'); x.scale(dpr, dpr); x.translate(size / dpr / 2, size / dpr / 2); paintFruit(x, lv, R);
      sprites.push(o);
    }
    draw();
  }
  function fruit(x, y, lv, r, a, alpha = 1) {
    const o = sprites[lv]; if (!o) return;
    const k = r / FRUITS[lv].r, s = (o.width / dpr) * k;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(ox + x * sc, oy + y * sc); ctx.rotate(a);
    ctx.drawImage(o, -s / 2, -s / 2, s, s); ctx.restore();
  }
  // point d'arrivée du fruit visé (pour la ligne de visée)
  function landingY(lv) {
    const r = FRUITS[lv].r; let y = H - r;
    for (const f of g.fruits) {
      const dx = Math.abs(f.x - aim), rs = f.r + r;
      if (dx < rs) y = Math.min(y, f.y - Math.sqrt(rs * rs - dx * dx));
    }
    return Math.max(DROP_Y, y);
  }

  function draw() {
    if (!ctx || !g) return;
    const Wpx = cv.width / dpr, Hpx = cv.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, Wpx, Hpx);
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // fond de la caisse
    const bg = ctx.createLinearGradient(0, oy, 0, oy + H * sc);
    bg.addColorStop(0, '#173527'); bg.addColorStop(1, '#0b1f15');
    ctx.fillStyle = bg; ctx.fillRect(ox, oy, W * sc, H * sc);
    // feuillage en fond
    ctx.globalAlpha = 0.07; ctx.fillStyle = '#7dffb0';
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(ox + ((i * 67) % W) * sc, oy + (140 + ((i * 131) % 380)) * sc, 30 * sc, 12 * sc, (i % 3) - 1, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    // ligne rouge (clignote quand ça déborde)
    const fill = fillLevel(g), dang = g.danger / DANGER_MS;
    const blink = dang > 0 ? 0.55 + 0.45 * Math.sin(performance.now() / (dang > 0.6 ? 60 : 110)) : 0;
    ctx.strokeStyle = dang > 0 ? `rgba(255,60,70,${0.6 + 0.4 * blink})` : fill > 0.8 ? 'rgba(255,90,90,.7)' : 'rgba(255,120,120,.35)';
    ctx.lineWidth = Math.max(1.5, 3 * sc); ctx.setLineDash([10 * sc, 8 * sc]);
    ctx.beginPath(); ctx.moveTo(ox, oy + LINE * sc); ctx.lineTo(ox + W * sc, oy + LINE * sc); ctx.stroke(); ctx.setLineDash([]);
    if (dang > 0) { ctx.fillStyle = `rgba(255,40,50,${0.12 * dang + 0.08 * blink})`; ctx.fillRect(ox, oy, W * sc, LINE * sc); }
    // visée
    const ready = canDrop(g) && state === 'play';
    const lvAim = g.cur, rAim = FRUITS[lvAim].r;
    if (state === 'play' || state === 'paused') {
      const ly = landingY(lvAim);
      ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = Math.max(1, 2 * sc); ctx.setLineDash([4 * sc, 6 * sc]);
      ctx.beginPath(); ctx.moveTo(ox + aim * sc, oy + (DROP_Y + rAim) * sc); ctx.lineTo(ox + aim * sc, oy + (ly + rAim) * sc); ctx.stroke(); ctx.setLineDash([]);
      if (ready && ly > DROP_Y + rAim) { ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = Math.max(1, 1.5 * sc); ctx.beginPath(); ctx.arc(ox + aim * sc, oy + ly * sc, rAim * sc, 0, Math.PI * 2); ctx.stroke(); }
    }
    // branche du singe en haut
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = Math.max(2, 5 * sc); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ox, oy + 10 * sc); ctx.quadraticCurveTo(ox + W * sc * 0.5, oy + 18 * sc, ox + W * sc, oy + 8 * sc); ctx.stroke();
    // fruits
    for (const f of g.fruits) fruit(f.x, f.y, f.lv, f.r, f.a);
    // fruit dans la main (apparaît quand on peut relâcher)
    if (state === 'play' || state === 'paused') {
      const k = ready ? 1 : Math.max(0.25, 1 - g.cd / MODES[g.mode].cd);
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = Math.max(1.5, 3 * sc);
      ctx.beginPath(); ctx.moveTo(ox + aim * sc, oy + 14 * sc); ctx.lineTo(ox + aim * sc, oy + (DROP_Y - rAim * k) * sc); ctx.stroke();
      fruit(aim, DROP_Y, lvAim, rAim * k, 0, ready ? 1 : 0.6);
    }
    // effets
    for (const e of fx) {
      const p = e.t / e.d;
      if (e.k === 'ring') { ctx.strokeStyle = e.c; ctx.globalAlpha = 1 - p; ctx.lineWidth = Math.max(1, 5 * sc * (1 - p)); ctx.beginPath(); ctx.arc(ox + e.x * sc, oy + e.y * sc, e.r * sc * (0.8 + p * 0.6), 0, Math.PI * 2); ctx.stroke(); }
      else if (e.k === 'puff') { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.25 * (1 - p); ctx.beginPath(); ctx.arc(ox + e.x * sc, oy + e.y * sc, e.r * sc * (1 + p * 0.5), 0, Math.PI * 2); ctx.fill(); }
      else if (e.k === 'pt') { ctx.fillStyle = e.c; ctx.globalAlpha = Math.max(0, 1 - p); ctx.beginPath(); ctx.arc(ox + e.x * sc, oy + e.y * sc, e.s * sc, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of fx) if (e.k === 'txt') {
      const p = e.t / e.d, a = p > 0.6 ? (1 - p) / 0.4 : 1, y = oy + (e.y - p * 50) * sc;
      ctx.globalAlpha = Math.max(0, a);
      const sz = Math.max(11, 24 * sc);
      ctx.font = `800 ${Math.round(sz)}px Rubik, system-ui, sans-serif`; ctx.lineWidth = Math.max(3, sz * 0.2); ctx.strokeStyle = '#04100a';
      ctx.strokeText(e.txt, ox + e.x * sc, y); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.txt, ox + e.x * sc, y);
      if (e.sub) { ctx.font = `800 ${Math.round(sz * 0.62)}px Rubik, system-ui, sans-serif`; ctx.strokeText(e.sub, ox + e.x * sc, y + sz * 0.85); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, ox + e.x * sc, y + sz * 0.85); }
    }
    // grande annonce (nouveau fruit, festin)
    const pops = fx.filter((e) => e.k === 'pop');
    if (pops.length) {
      const e = pops[pops.length - 1], p = e.t / e.d, a = p < 0.1 ? p / 0.1 : p > 0.75 ? (1 - p) / 0.25 : 1, pop = p < 0.12 ? 1 + (0.12 - p) * 3 : 1;
      const cx = ox + (W * sc) / 2, cy = oy + H * sc * 0.36;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = 'rgba(4,16,10,.6)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - 150 * sc, cy - 70 * sc, 300 * sc, 140 * sc, 18 * sc); else ctx.rect(cx - 150 * sc, cy - 70 * sc, 300 * sc, 140 * sc); ctx.fill();
      if (e.lv) { const o = sprites[e.lv], s = 64 * sc * pop; ctx.drawImage(o, cx - s / 2, cy - 64 * sc - s / 2 + 26 * sc, s, s); }
      const sz = Math.max(14, 30 * sc) * pop;
      ctx.font = `800 ${Math.round(sz)}px Rubik, system-ui, sans-serif`; ctx.lineWidth = Math.max(3, sz * 0.18); ctx.strokeStyle = '#04100a';
      const ty = e.lv ? cy + 20 * sc : cy - 10 * sc;
      ctx.strokeText(e.title, cx, ty); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.title, cx, ty);
      if (e.sub) { ctx.font = `800 ${Math.round(sz * 0.6)}px Rubik, system-ui, sans-serif`; ctx.strokeText(e.sub, cx, ty + sz * 0.95); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, cx, ty + sz * 0.95); }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // parois de la caisse (bois)
    const wood = (x, y, w, h) => { const gr = ctx.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#9a6a3c'); gr.addColorStop(1, '#5e3b1d'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); };
    wood(0, oy, ox, H * sc + WALL * sc);
    wood(ox + W * sc, oy, ox, H * sc + WALL * sc);
    wood(ox, oy + H * sc, W * sc, WALL * sc);
    ctx.fillStyle = 'rgba(255,220,170,.18)';
    for (const x of [ox * 0.5, ox * 1.5 + W * sc]) for (let y = oy + 30 * sc; y < oy + H * sc; y += 120 * sc) { ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, 2.5 * sc), 0, Math.PI * 2); ctx.fill(); }
  }

  /* ---------------- pause, gains, fin ---------------- */
  function togglePause() {
    if (state === 'play') { state = 'paused'; keyDir = 0; held.left = held.right = false; overlay('Pause', 'P, Échap ou un clic pour reprendre'); save(); draw(); }
    else if (state === 'paused') { state = 'play'; const o = $('#fr-over', stage); if (o) o.hidden = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    const b = $('#fr-pause', stage); if (b) b.textContent = state === 'paused' ? 'Reprendre' : 'Pause';
  }
  function overlay(t, sub) { const o = $('#fr-over', stage); if (!o) return; o.innerHTML = `<b>${t}</b><small>${sub}</small>`; o.hidden = false; o.onclick = () => state === 'paused' && togglePause(); }

  // Paie ce qui n'a pas encore été payé pour la partie s (et met à jour les records)
  function payout(s) {
    const p = s.paid, st = wallet.stats;
    const amount = Math.max(0, rewardOf(s.top, s.score, s.feasts) - rewardOf(p.top, p.score, p.feasts));
    const dM = s.merges - p.merges, dD = s.drops - p.drops, dScore = s.score - p.score, dMs = s.ms - p.ms, dF = s.feasts - p.feasts;
    const bk = 'fruitsBest' + s.mode;
    if (s.score > (st[bk] || 0)) { st[bk] = s.score; if (s.score > 0) s.pb = true; }
    if (s.top > (st.fruitsTop || 0)) st.fruitsTop = s.top;
    if ((s.bestChain || 0) > (st.fruitsChainBest || 0)) st.fruitsChainBest = s.bestChain;
    // clés additionnées dans les stats (stats.fruits + clé)
    const extra = { Merges: dM, Drops: dD, Score: dScore, Feast: dF };
    for (const L of [8, 9, 10, 11]) if (s.top >= L && p.top < L) extra['Reach' + L] = 1; // parties ayant atteint ce fruit
    const meta = { log: { lv: s.mode, sec: Math.round(dMs / 1000), drops: dD, actions: dD, score: s.score, top: s.top } };
    if (dF > 0) meta.feed = { txt: 'a fait le Festin du Roi Singe à', tail: `(${fmt(s.score)} points)` };
    else if (s.top >= 10 && p.top < 10) meta.feed = { txt: `a fait pousser ${FRUITS[s.top].art} à`, tail: `(${fmt(s.score)} points)` };
    else if (s.pb && s.mode === 0 && s.score >= 8000) meta.feed = { txt: 'a battu son record à', tail: `: ${fmt(s.score)} points` };
    wallet.freeReward('fruits', amount, extra, meta);
    if (s.mode === 0 && s.score > 0) recRes = submitRecord(wallet, 'fruits', { v: s.score, t: s.ms });
    s.paid = { score: s.score, top: s.top, merges: s.merges, drops: s.drops, feasts: s.feasts, ms: s.ms };
    return amount;
  }

  function over(quit = false) {
    if (!g || state === 'over') return;
    clearTimeout(endTimer);
    const timeUp = !quit && MODES[g.mode].time && g.ms >= MODES[g.mode].time * 1000 && g.danger < DANGER_MS;
    state = 'over'; g.over = true; keyDir = 0;
    const before = rewardOf(g.paid.top, g.paid.score, g.paid.feasts);
    const amount = payout(g);
    clearSave(g.mode);
    overlay(quit ? 'Partie abandonnée' : timeUp ? 'Temps écoulé !' : 'La caisse déborde !', `${fruitImg(g.top, 'fr-ico-inline')} ${FRUITS[g.top].name}`);
    if (!quit) { if (timeUp) sfx.turn(); else sfx.lose(); }
    if (amount >= 100) coinRain(12);
    draw();
    const s = g;
    endTimer = setTimeout(() => {
      if (!alive || g !== s) return;
      const det = `Plus gros fruit : <b>${FRUITS[s.top].name}</b> · ${fmt(s.drops)} fruit${s.drops > 1 ? 's' : ''} lâché${s.drops > 1 ? 's' : ''} · ${fmt(s.merges)} fusion${s.merges > 1 ? 's' : ''}${s.feasts ? ` · ${s.feasts} festin${s.feasts > 1 ? 's' : ''}` : ''}${s.bestChain >= 3 ? ` · cascade ×${s.bestChain}` : ''} · ${fmtCs(s.ms)}`;
      const rec = s.mode === 0 && recRes ? `<br>${recordEndHTML('fruits', recRes, wallet)}` : ` Record ${FRUITS_MODES[s.mode].name} : ${fmt(wallet.stats['fruitsBest' + s.mode] || 0)} points.`;
      const already = before > 0 ? `<br><small class="muted">${fmt(before)} ${CUR} déjà crédités en quittant la page pendant la partie.</small>` : '';
      stage.insertAdjacentHTML('beforeend', endCardHTML({ win: s.pb, title: `${fmt(s.score)} points`, amount,
        text: `${det}.${rec}${already}`, extraBtn: '<button class="btn btn-ghost" data-modes>Changer de mode</button>' }));
      $('[data-again]', stage).onclick = () => start();
      $('[data-modes]', stage).onclick = intro;
      $('.fg-end', stage).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, quit ? 150 : 1000);
  }

  /* ---------------- commandes ---------------- */
  const toBox = (clientX) => { const r = cv.getBoundingClientRect(); return ((clientX - r.left) * (cv.width / dpr / r.width) - ox) / sc; };
  function bindPointer() {
    let down = null;
    cv.addEventListener('pointermove', (e) => {
      if (state !== 'play') return;
      if (e.pointerType === 'mouse' || down) aim = clampX(toBox(e.clientX), g.cur);
    });
    cv.addEventListener('pointerdown', (e) => {
      if (state === 'paused') { togglePause(); return; }
      if (state !== 'play' || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      down = { id: e.pointerId };
      aim = clampX(toBox(e.clientX), g.cur);
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointerup', (e) => { if (!down) return; down = null; doDrop(e); });
    cv.addEventListener('pointercancel', () => { down = null; });
    cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const LEFT = ['ArrowLeft', 'q', 'Q', 'a', 'A'], RIGHT = ['ArrowRight', 'd', 'D'], DROP = [' ', 'ArrowDown', 's', 'S', 'Enter'];
  const updDir = () => { keyDir = (held.right ? 1 : 0) - (held.left ? 1 : 0); };
  const onKey = (e) => {
    if (document.querySelector('.modal-backdrop') || (e.target.closest && e.target.closest('input,textarea,select'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((state === 'over' || state === 'intro') && e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) {
      const r = state === 'intro' && $('#fr-resume', stage); if (r) r.click(); else start(); return;
    }
    if (state !== 'play' && state !== 'paused') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { e.preventDefault(); togglePause(); return; }
    if (state !== 'play') return;
    if (e.target.closest && e.target.closest('button')) e.target.blur(); // Espace ne doit pas cliquer sur Pause
    if (LEFT.includes(e.key)) { e.preventDefault(); held.left = true; updDir(); }
    else if (RIGHT.includes(e.key)) { e.preventDefault(); held.right = true; updDir(); }
    else if (DROP.includes(e.key)) { e.preventDefault(); if (!e.repeat) doDrop(e); }
  };
  const onKeyUp = (e) => {
    if (LEFT.includes(e.key)) { held.left = false; updDir(); }
    else if (RIGHT.includes(e.key)) { held.right = false; updDir(); }
  };
  const onVis = () => { if (document.visibilityState === 'hidden' && state === 'play') togglePause(); };
  const onBlur = () => { held.left = held.right = false; keyDir = 0; };
  const onResize = () => { if (cv && state !== 'intro') resize(); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  intro();
  return () => {
    alive = false; cancelAnimationFrame(raf);
    clearTimeout(endTimer);
    document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); window.removeEventListener('resize', onResize);
    if (!g || state === 'over') return;
    if (g.mode === 0) { if (g.drops > g.paid.drops || g.score > g.paid.score) payout(g); save(); } // on paie ce qui est acquis, la partie reste à reprendre
    else if (g.drops > 0) payout(g); // Express : la partie s'arrête là
  };
}

// Illustration de la carte du lobby (même cadre 200 × 145 que les autres jeux)
export function fruitsArtSVG() {
  const F = (lv, x, y, k = 0.36) => { const f = FRUITS[lv], r = f.r * k; return `<circle cx="${x}" cy="${y}" r="${r}" fill="${f.c2}"/><circle cx="${x - r * 0.15}" cy="${y - r * 0.15}" r="${r * 0.82}" fill="${f.c}"/><ellipse cx="${x - r * 0.38}" cy="${y - r * 0.45}" rx="${r * 0.3}" ry="${r * 0.16}" fill="#fff" opacity=".4" transform="rotate(-30 ${x - r * 0.38} ${y - r * 0.45})"/>`; };
  const fr = [[10, 79, 64], [9, 125, 67], [7, 107, 35], [5, 65, 28], [3, 139, 38], [2, 86, 26], [4, 129, 21], [1, 141, 22]].map(([l, x, y]) => F(l, x, y, 0.3)).join('');
  return `<svg viewBox="0 0 200 145" class="art-fruits" aria-hidden="true"><path d="M50 8v84h100V8" fill="#123124" stroke="#8a5a32" stroke-width="5" stroke-linejoin="round"/>
    <path d="M52 12h96" stroke="#ff6b6b" stroke-width="1.6" stroke-dasharray="5 4" opacity=".8"/>${fr}
    <text x="100" y="114" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="800" font-size="13" fill="#f5c542">jusqu'au durian !</text><text x="100" y="132" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="700" font-size="9.5" fill="#cfe0d5">fusionne les fruits</text></svg>`;
}
