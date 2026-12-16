// Billes du temple — mini-jeu gratuit (V45), genre « zuma ». Une file de billes roule vers le gouffre ; l'idole du singe
// tire des billes pour former des groupes de 3 de la même couleur. Règles dans billes-core.js.
// Gains : 1 Brundle toutes les 6 billes détruites + bonus de réaction en chaîne + bonus par niveau gagné,
// payés à la fin de la partie ou en quittant la page. Record au score.
// Souris : viser, clic gauche tirer, clic droit échanger. Téléphone : glisser pour viser, lever pour tirer, toucher l'idole
// pour échanger. Clavier : ← → viser, Espace / ↑ tirer, ↓ / C échanger, P / Échap pause.
import { $, fmt, coinRain, CUR } from '../ui.js';
import { sfx } from '../sfx.js';
import { endCardHTML } from './free-common.js';
import { submitRecord, recordEndHTML, fmtCs } from '../records.js';
import { TOKENS, paintBall } from './couleurs.js';
import { W, H, D, R, DANGER_D, BALLS_PER_BR, levelBr, rewardOf, newGame, step, shoot, swap, canShoot, ballPos, pointAt, front } from './billes-core.js';

export const BI_LV = levelBr(12), BI_BALLS = BALLS_PER_BR; // pour la carte du lobby
const AIM_SPEED = 2.6;           // visée au clavier (radians / s)
const SWAP_R = 34;               // rayon de l'idole (toucher = échanger)

function badge(x, sp, r) {       // petit insigne des billes spéciales
  x.save();
  x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#3a2a10'; x.fillStyle = '#3a2a10'; x.lineWidth = r * 0.22; x.lineCap = 'round';
  if (sp === 'back') { x.beginPath(); x.arc(0, 0, r * 0.52, -0.3, Math.PI * 1.35); x.stroke(); x.beginPath(); x.moveTo(r * 0.62, -r * 0.55); x.lineTo(r * 0.55, r * 0.02); x.lineTo(r * 0.05, -r * 0.2); x.closePath(); x.fill(); }
  else { x.beginPath(); x.moveTo(-r * 0.45, -r * 0.55); x.lineTo(r * 0.45, -r * 0.55); x.lineTo(-r * 0.45, r * 0.55); x.lineTo(r * 0.45, r * 0.55); x.closePath(); x.stroke(); }
  x.restore();
}

export function mount(view, { wallet }) {
  let alive = true, state = 'intro', g = null, recRes = null, raf = 0, last = 0, quitArm = 0, endTimer = 0, hudKey = '';
  let cv = null, ctx = null, sc = 1, dpr = 1, fx = [], shake = 0, sprites = [], bgCache = null, bgLv = -1;
  let aim = -Math.PI / 2, keyDir = 0, danger = 0, dangerBeep = 0;
  const held = { left: false, right: false };

  view.innerHTML = `<div class="fg-wrap bi-wrap">
    <div class="game-head"><h1>Billes du <span>temple</span></h1><div class="actions"><span class="gc-tag">Gratuit · +1 ${CUR} toutes les ${BALLS_PER_BR} billes · bonus par niveau</span></div></div>
    <div id="fg-stage"></div></div>`;
  const stage = $('#fg-stage', view);

  /* ---------------- accueil ---------------- */
  function intro() {
    state = 'intro'; g = null; cancelAnimationFrame(raf);
    const s = wallet.stats;
    stage.innerHTML = `<div class="qz-card bi-intro">
      <div class="bi-demo">${[1, 2, 3, 4, 5, 6].map((k) => `<canvas class="bi-ico" data-k="${k}" width="34" height="34"></canvas>`).join('')}</div>
      <h2>Arrête les billes avant le gouffre</h2>
      <p>Une file de billes roule vers le gouffre. L'idole du singe tire des billes : <b>3 billes de la même couleur</b> qui se touchent disparaissent. Si les deux bouts d'un trou sont de la même couleur, la file se recolle toute seule et peut tout faire sauter en <b>réaction en chaîne</b>.</p>
      <p class="muted">Chaque couleur a son symbole. L'idole ne tire que des couleurs encore présentes sur la file, et tu peux échanger la bille prête avec la suivante. Billes spéciales : <b>recul</b> (la file recule) et <b>ralenti</b>.</p>
      <p class="bi-gain">+1 ${CUR} toutes les ${BALLS_PER_BR} billes · réaction en chaîne : +2 par étape · niveau gagné : +${levelBr(1)} à +${levelBr(12)}${s.billesBest ? ` · record ${fmt(s.billesBest)} pts` : ''}</p>
      <div class="tt-keys"><span>souris : viser, <kbd>clic</kbd> tirer, <kbd>clic droit</kbd> échanger</span><span><kbd>←</kbd><kbd>→</kbd> viser</span><span><kbd>Espace</kbd> tirer</span><span><kbd>↓</kbd><kbd>C</kbd> échanger</span><span><kbd>P</kbd> pause</span></div>
      <p class="muted tt-touch">Sur téléphone : glisse ton doigt pour viser et lève-le pour tirer. Touche l'idole pour échanger les billes.</p>
      <button class="btn btn-gold btn-lg" id="bi-start">Jouer</button></div>`;
    stage.querySelectorAll('.bi-ico').forEach((c) => { const x = c.getContext('2d'); x.translate(17, 17); paintBall(x, +c.dataset.k, 15); });
    $('#bi-start', stage).onclick = () => start();
  }

  /* ---------------- partie ---------------- */
  function start() {
    clearTimeout(endTimer);
    g = newGame(); recRes = null; quitArm = 0; fx = []; shake = 0; hudKey = ''; aim = -Math.PI / 2; keyDir = 0; danger = 0;
    held.left = held.right = false;
    state = 'play';
    stage.innerHTML = `<div class="fg-bar bi-bar"><span class="fg-timer" id="bi-score">0</span><span class="fg-info" id="bi-info"></span>
        <span class="fg-tools"><button class="btn btn-ghost btn-sm" id="bi-pause">Pause</button><button class="btn btn-ghost btn-sm" id="bi-quit">Abandonner</button></span></div>
      <div class="bi-box"><canvas id="bi-cv" class="bi-cv"></canvas><div class="sn-over" id="bi-over" hidden></div></div>`;
    cv = $('#bi-cv', stage); ctx = cv.getContext('2d');
    $('#bi-pause', stage).onclick = togglePause;
    $('#bi-quit', stage).onclick = quit;
    bindPointer();
    resize(); hud();
    banner();
    sfx.click();
    setTimeout(focusGame, 50);
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function banner() { fx.push({ k: 'pop', title: `Niveau ${g.lv}`, sub: `${g.P.name} · ${g.spec.count} billes`, t: 0, d: 1800 }); }
  function focusGame() {
    const bar = alive && $('.bi-bar', stage); if (!bar) return;
    const top = document.querySelector('.topbar'), y = bar.getBoundingClientRect().top + window.scrollY - (top ? top.offsetHeight : 0) - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
  function quit() {
    if (state !== 'play' && state !== 'paused') return;
    const b = $('#bi-quit', stage);
    if (Date.now() - quitArm > 3000) { quitArm = Date.now(); if (b) b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { if (b && Date.now() - quitArm >= 3000) b.textContent = 'Abandonner'; }, 3100); return; }
    over(true);
  }
  const playing = () => state === 'play' && g && !g.over;
  function fire(e) {
    if (!playing() || (e && e.isTrusted === false)) return; // un script qui simule des clics ne joue pas
    if (shoot(g, aim)) sfx.flip();
  }
  function doSwap(e) {
    if (!playing() || (e && e.isTrusted === false) || g.phase !== 'play') return;
    swap(g); sfx.tick();
  }

  /* ---------------- boucle ---------------- */
  function loop(t) {
    if (!alive) return;
    const dt = Math.min(100, t - last); last = t;
    if (playing()) {
      if (keyDir) aim += (keyDir * AIM_SPEED * dt) / 1000;
      step(g, dt);
      events();
      const near = g.phase === 'play' ? g.P.L - front(g) : 1e9;
      danger = near < DANGER_D ? 1 - near / DANGER_D : 0;
      if (danger > 0) { dangerBeep -= dt; if (dangerBeep <= 0) { dangerBeep = danger > 0.6 ? 260 : 520; sfx.tick(); } } else dangerBeep = 0;
      hud();
      if (g.over) over(false);
    }
    animate(dt);
    draw();
    if (state === 'play' || fx.length || shake > 0.2) raf = requestAnimationFrame(loop);
  }
  function events() {
    for (const e of g.ev) {
      if (e.k === 'hit') sfx.bounce(0.8);
      else if (e.k === 'match') {
        sfx.brick(0.9 + Math.min(6, e.chain + e.combo * 0.5) * 0.12);
        const T = TOKENS[e.c];
        fx.push({ k: 'ring', x: e.x, y: e.y, r: D, c: T.c, t: 0, d: 380 });
        for (let i = 0; i < 5 + e.n * 2; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 200; fx.push({ k: 'pt', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: i % 3 ? T.c : '#fff8d0', s: 2 + Math.random() * 3, t: 0, d: 450 + Math.random() * 300 }); }
        const sub = e.chain >= 2 ? `réaction ×${e.chain}${e.br ? ` · +${e.br} ${CUR}` : ''}` : e.combo >= 2 ? `combo ×${e.combo}` : '';
        fx.push({ k: 'txt', x: e.x, y: e.y - 8, txt: `+${fmt(e.pts)}`, sub, t: 0, d: 900 });
        if (e.chain >= 2) { sfx.coin(); shake = Math.max(shake, 2 + e.chain * 1.5); }
      } else if (e.k === 'special') {
        fx.push({ k: 'pop', title: e.sp === 'back' ? 'Recul !' : 'Ralenti !', sub: e.sp === 'back' ? 'la file recule' : 'la file avance moins vite', t: 0, d: 1200 }); sfx.bonus();
      } else if (e.k === 'clear') {
        fx.push({ k: 'pop', title: 'Niveau gagné !', sub: `+${fmt(e.pts)} pts · +${e.br} ${CUR}`, t: 0, d: 2200 }); sfx.win(true); coinRain(8);
      } else if (e.k === 'level') { banner(); sfx.turn(); }
      else if (e.k === 'lost') { sfx.lose(); shake = 10; }
    }
    g.ev.length = 0;
  }
  function hud() {
    if (!g) return;
    const br = rewardOf(g), key = `${g.score}|${g.lv}|${br}`;
    if (key === hudKey) return; hudKey = key;
    const s = $('#bi-score', stage), inf = $('#bi-info', stage);
    if (s) s.textContent = fmt(g.score);
    if (inf) inf.textContent = `Niveau ${g.lv} · record ${fmt(Math.max(g.score, wallet.stats.billesBest || 0))} · +${fmt(br)} ${CUR}`;
  }
  function animate(dt) {
    const s = dt / 1000;
    for (const e of fx) { e.t += dt; if (e.k === 'pt') { e.x += e.vx * s; e.y += e.vy * s; e.vx *= 0.96; e.vy *= 0.96; } }
    fx = fx.filter((e) => e.t < e.d);
    shake *= Math.pow(0.85, dt / 16);
  }

  /* ---------------- dessin ---------------- */
  function resize() {
    if (!cv) return;
    const top = document.querySelector('.topbar'), bar = $('.bi-bar', stage);
    const nav = document.querySelector('.nav'), navH = nav && getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0; // barre du bas sur téléphone
    const used = (top ? top.offsetHeight : 60) + (bar ? bar.offsetHeight : 50) + navH + 24;
    const availW = Math.min(stage.clientWidth || 440, 600) - 4, availH = Math.max(300, window.innerHeight - used);
    sc = Math.max(0.5, Math.min(availW / W, availH / H));
    dpr = window.devicePixelRatio || 1;
    const w = Math.round(W * sc), h = Math.round(H * sc);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    sprites = [null];
    for (let k = 1; k < TOKENS.length; k++) {
      const size = Math.ceil(D * 1.1 * sc * dpr), o = document.createElement('canvas'); o.width = o.height = size;
      const x = o.getContext('2d'); x.scale(sc * dpr, sc * dpr); x.translate((D * 1.1) / 2, (D * 1.1) / 2); paintBall(x, k, R);
      sprites.push(o);
    }
    bgCache = null;
    draw();
  }
  function ball(k, x, y, scale = 1, alpha = 1) {
    const o = sprites[k]; if (!o) return;
    const s = D * 1.1 * scale;
    ctx.globalAlpha = alpha; ctx.drawImage(o, x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
  }
  // fond du niveau (dalles, sillon du chemin, entrée du temple, gouffre), dessiné une fois par niveau
  function background() {
    if (bgCache && bgLv === g.lv) return bgCache;
    const P = g.P, o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
    const x = o.getContext('2d'); x.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    const bg = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.75); bg.addColorStop(0, '#2c3a2c'); bg.addColorStop(1, '#141d15');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 1;
    for (let yy = 0; yy < H; yy += 40) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); for (let xx = (yy / 40) % 2 ? 20 : 0; xx < W; xx += 40) { x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, yy + 40); x.stroke(); } }
    x.fillStyle = 'rgba(120,200,120,.06)';
    for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse((i * 97) % W, (i * 151) % H, 26, 10, i, 0, Math.PI * 2); x.fill(); }
    // sillon
    const trace = () => { x.beginPath(); x.moveTo(P.x[0], P.y[0]); for (let i = 4; i <= P.L; i += 4) x.lineTo(P.x[i], P.y[i]); x.lineTo(P.x[P.L], P.y[P.L]); };
    x.lineJoin = 'round'; x.lineCap = 'round';
    trace(); x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = D + 10; x.stroke();
    trace(); x.strokeStyle = '#3d3424'; x.lineWidth = D + 4; x.stroke();
    trace(); x.strokeStyle = '#2a2318'; x.lineWidth = D - 2; x.stroke();
    // entrée du temple (si elle est dans le cadre)
    const [sx, sy] = [P.x[8], P.y[8]];
    if (sx > 0 && sx < W && sy > 0 && sy < H) {
      x.fillStyle = '#6e6250'; x.beginPath(); x.arc(sx, sy, D * 0.95, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#0d0a06'; x.beginPath(); x.arc(sx, sy, D * 0.7, 0, Math.PI * 2); x.fill();
    }
    bgCache = o; bgLv = g.lv;
    return o;
  }
  function draw() {
    if (!ctx || !g) return;
    const P = g.P;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(background(), 0, 0);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // gouffre au bout du chemin
    const [ex, ey] = [P.x[P.L], P.y[P.L]], pulse = danger > 0 ? 0.5 + 0.5 * Math.sin(performance.now() / (danger > 0.6 ? 70 : 130)) : 0;
    ctx.fillStyle = '#5b5040'; ctx.beginPath(); ctx.arc(ex, ey, D * 1.25, 0, Math.PI * 2); ctx.fill();
    const pit = ctx.createRadialGradient(ex, ey, 2, ex, ey, D * 1.05); pit.addColorStop(0, '#000'); pit.addColorStop(1, danger > 0 ? `rgba(200,30,30,${0.5 + 0.5 * pulse})` : '#24160c');
    ctx.fillStyle = pit; ctx.beginPath(); ctx.arc(ex, ey, D * 1.05, 0, Math.PI * 2); ctx.fill();
    if (danger > 0) { ctx.strokeStyle = `rgba(255,60,60,${0.4 + 0.5 * pulse})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, D * (1.4 + 0.3 * pulse), 0, Math.PI * 2); ctx.stroke(); }
    // file de billes
    for (const sg of g.segs) for (let i = 0; i < sg.b.length; i++) {
      const b = sg.b[i], p = ballPos(sg, i); if (p < -R || p > P.L + R) continue;
      const [x, y] = pointAt(P, p), into = p > P.L - D ? Math.max(0.2, (P.L - p) / D + 0.2) : 1;
      if (p < R) continue; // encore dans le temple
      ball(b.c, x, y, Math.min(1, b.w) * into);
      if (b.sp) { ctx.save(); ctx.translate(x, y); badge(ctx, b.sp, R * 0.48); ctx.restore(); }
    }
    // visée : pointillés jusqu'à la première bille rencontrée
    const [gx, gy] = P.gun;
    if (state === 'play' || state === 'paused') {
      const hit = rayHit(gx, gy, aim);
      ctx.strokeStyle = TOKENS[g.cur].c; ctx.globalAlpha = 0.45; ctx.lineWidth = 2; ctx.setLineDash([3, 7]);
      ctx.beginPath(); ctx.moveTo(gx + Math.cos(aim) * 36, gy + Math.sin(aim) * 36); ctx.lineTo(gx + Math.cos(aim) * hit, gy + Math.sin(aim) * hit); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    for (const sh of g.flying) ball(sh.c, sh.x, sh.y);
    // idole du singe
    idol(gx, gy);
    // effets
    for (const e of fx) {
      const p = e.t / e.d;
      if (e.k === 'ring') { ctx.strokeStyle = e.c; ctx.globalAlpha = 1 - p; ctx.lineWidth = 4 * (1 - p) + 1; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.6 + p), 0, Math.PI * 2); ctx.stroke(); }
      else if (e.k === 'pt') { ctx.fillStyle = e.c; ctx.globalAlpha = Math.max(0, 1 - p); ctx.beginPath(); ctx.arc(e.x, e.y, e.s, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of fx) if (e.k === 'txt') {
      const p = e.t / e.d; ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      const y = e.y - p * 36, x = Math.max(60, Math.min(W - 60, e.x));
      ctx.font = '800 20px Rubik, system-ui, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#0a0d08'; ctx.strokeText(e.txt, x, y); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.txt, x, y);
      if (e.sub) { ctx.font = '800 13px Rubik, system-ui, sans-serif'; ctx.strokeText(e.sub, x, y + 18); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, x, y + 18); }
    }
    const pops = fx.filter((e) => e.k === 'pop');
    if (pops.length) {
      const e = pops[pops.length - 1], p = e.t / e.d, a = p < 0.1 ? p / 0.1 : p > 0.75 ? (1 - p) / 0.25 : 1, z = p < 0.12 ? 1 + (0.12 - p) * 3 : 1;
      const cx = W / 2, cy = 70;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = 'rgba(8,12,6,.72)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - 140, cy - 38, 280, 76, 16); else ctx.rect(cx - 140, cy - 38, 280, 76); ctx.fill();
      ctx.font = `800 ${Math.round(25 * z)}px Rubik, system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = '#0a0d08';
      ctx.strokeText(e.title, cx, cy - 9); ctx.fillStyle = '#fff6c4'; ctx.fillText(e.title, cx, cy - 9);
      ctx.font = `800 ${Math.round(14 * z)}px Rubik, system-ui, sans-serif`; ctx.strokeText(e.sub, cx, cy + 18); ctx.fillStyle = '#f5c542'; ctx.fillText(e.sub, cx, cy + 18);
      ctx.globalAlpha = 1;
    }
    // effets en cours (recul, ralenti)
    ctx.font = '700 12px Rubik, system-ui, sans-serif'; ctx.textAlign = 'left';
    let ty = H - 12;
    for (const [k, txt] of [['slow', 'Ralenti'], ['back', 'Recul']]) if (g[k] > 300 && g.phase === 'play') { ctx.fillStyle = '#9fe0ff'; ctx.fillText(`${txt} ${Math.ceil(g[k] / 1000)} s`, 10, ty); ty -= 16; }
    ctx.restore();
  }
  // distance jusqu'à la première bille dans la direction visée (ou le bord)
  function rayHit(gx, gy, a) {
    const c = Math.cos(a), s = Math.sin(a), pts = [];
    for (const sg of g.segs) for (let i = 0; i < sg.b.length; i++) { const p = ballPos(sg, i); if (p >= 0 && p <= g.P.L) pts.push(pointAt(g.P, p)); }
    for (let d = 36; d < 700; d += 5) {
      const x = gx + c * d, y = gy + s * d;
      if (x < 0 || x > W || y < 0 || y > H) return d;
      for (const [bx, by] of pts) if ((bx - x) ** 2 + (by - y) ** 2 < (D * 0.92) ** 2) return d;
    }
    return 700;
  }
  function idol(x, y) {
    ctx.save(); ctx.translate(x, y);
    // socle
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(2, 4, SWAP_R, 0, Math.PI * 2); ctx.fill();
    const st = ctx.createRadialGradient(-8, -10, 4, 0, 0, SWAP_R); st.addColorStop(0, '#b8a888'); st.addColorStop(1, '#6a5c44');
    ctx.fillStyle = st; ctx.beginPath(); ctx.arc(0, 0, SWAP_R - 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3f2e'; ctx.lineWidth = 2; ctx.stroke();
    // bille suivante, à l'arrière de la tête
    ctx.save(); ctx.rotate(aim);
    ball(g.next, -SWAP_R + 7, 0, 0.6);
    // oreilles et tête du singe, tournées vers la cible
    ctx.fillStyle = '#8a7a5c';
    for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(-4, sy * 21, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c9a77a'; ctx.beginPath(); ctx.arc(-4, sy * 21, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#8a7a5c'; }
    ctx.fillStyle = '#9c8b6a'; ctx.beginPath(); ctx.arc(2, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8b98c'; ctx.beginPath(); ctx.ellipse(10, 0, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1c10'; for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(4, sy * 6.5, 2.6, 0, Math.PI * 2); ctx.fill(); }
    // bille prête, dans la bouche
    const ready = canShoot(g) || state !== 'play';
    ball(g.cur, 24, 0, ready ? 0.95 : 0.7, ready ? 1 : 0.7);
    ctx.restore();
    ctx.restore();
  }

  /* ---------------- pause, gains, fin ---------------- */
  function togglePause() {
    if (state === 'play') { state = 'paused'; held.left = held.right = false; keyDir = 0; overlay('Pause', 'P, Échap ou un clic pour reprendre'); draw(); }
    else if (state === 'paused') { state = 'play'; const o = $('#bi-over', stage); if (o) o.hidden = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    const b = $('#bi-pause', stage); if (b) b.textContent = state === 'paused' ? 'Reprendre' : 'Pause';
  }
  function overlay(t, sub) { const o = $('#bi-over', stage); if (!o) return; o.innerHTML = `<b>${t}</b><small>${sub}</small>`; o.hidden = false; o.onclick = () => state === 'paused' && togglePause(); }

  function payout() {
    const p = g.paid, st = wallet.stats;
    const amount = Math.max(0, rewardOf(g) - (Math.floor(p.balls / BALLS_PER_BR) + p.bonusBr));
    if (g.score > (st.billesBest || 0)) { st.billesBest = g.score; if (g.score > 0) g.pb = true; }
    if (g.lv > (st.billesTop || 0)) st.billesTop = g.lv; // plus haut niveau atteint
    if (g.bestChain > (st.billesChainBest || 0)) st.billesChainBest = g.bestChain;
    const extra = { Balls: g.balls - p.balls, Shots: g.shots - p.shots, Levels: g.levels - p.levels, Score: g.score - p.score };
    for (const L of [3, 5, 8]) if (g.levels >= L && p.levels < L) extra['Win' + L] = 1; // parties ayant gagné L niveaux
    const meta = { log: { sec: Math.round((g.ms - p.ms) / 1000), actions: g.shots - p.shots, score: g.score, lv: g.lv } };
    if (g.levels >= 8 && p.levels < 8) meta.feed = { txt: `a gagné ${g.levels} niveaux à`, tail: `(${fmt(g.score)} points)` };
    else if (g.pb && g.score >= 50000) meta.feed = { txt: 'a battu son record à', tail: `: ${fmt(g.score)} points` };
    wallet.freeReward('billes', amount, extra, meta);
    if (g.score > 0) recRes = submitRecord(wallet, 'billes', { v: g.score, t: g.ms });
    g.paid = { balls: g.balls, bonusBr: g.bonusBr, score: g.score, levels: g.levels, shots: g.shots, ms: g.ms };
    return amount;
  }
  function over(quit) {
    if (!g || state === 'over') return;
    state = 'over'; g.over = true; held.left = held.right = false; keyDir = 0;
    const amount = payout();
    overlay(quit ? 'Partie abandonnée' : 'Les billes sont tombées dans le gouffre !', `Niveau ${g.lv} · ${fmt(g.score)} points`);
    if (amount >= 60) coinRain(12);
    draw();
    const s = g;
    endTimer = setTimeout(() => {
      if (!alive || g !== s) return;
      const prec = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
      const det = `${s.levels} niveau${s.levels > 1 ? 'x' : ''} gagné${s.levels > 1 ? 's' : ''} · ${fmt(s.balls)} bille${s.balls > 1 ? 's' : ''} détruite${s.balls > 1 ? 's' : ''} · précision ${prec} %${s.bestChain >= 2 ? ` · réaction ×${s.bestChain}` : ''} · ${fmtCs(s.ms)}`;
      const rec = recRes ? `<br>${recordEndHTML('billes', recRes, wallet)}` : '';
      stage.insertAdjacentHTML('beforeend', endCardHTML({ win: s.pb, title: `${fmt(s.score)} points`, amount, text: `${det}.${rec}` }));
      $('[data-again]', stage).onclick = () => start();
      $('.fg-end', stage).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, quit ? 150 : 1000);
  }

  /* ---------------- commandes ---------------- */
  const toField = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const aimAt = (e) => { const [x, y] = toField(e), [gx, gy] = g.P.gun; if (Math.hypot(x - gx, y - gy) > 8) aim = Math.atan2(y - gy, x - gx); };
  const onIdol = (e) => { const [x, y] = toField(e), [gx, gy] = g.P.gun; return Math.hypot(x - gx, y - gy) < SWAP_R + 4; };
  function bindPointer() {
    let down = null;
    cv.addEventListener('pointermove', (e) => { if (!playing()) return; if (e.pointerType === 'mouse' || (down && !down.idol)) aimAt(e); });
    cv.addEventListener('pointerdown', (e) => {
      if (state === 'paused') { togglePause(); return; }
      if (!playing() || !e.isPrimary) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 2) doSwap(e);
        else if (e.button === 0) { if (onIdol(e)) doSwap(e); else { aimAt(e); fire(e); } }
        return;
      }
      down = { idol: onIdol(e) };
      if (!down.idol) aimAt(e);
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointerup', (e) => { if (!down) return; const d = down; down = null; if (d.idol) { if (onIdol(e)) doSwap(e); } else fire(e); });
    cv.addEventListener('pointercancel', () => { down = null; });
    cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const LEFT = ['ArrowLeft', 'q', 'Q', 'a', 'A'], RIGHT = ['ArrowRight', 'd', 'D'], FIRE = [' ', 'ArrowUp', 'Enter', 'z', 'Z', 'w', 'W'], SWAP = ['ArrowDown', 'c', 'C', 's', 'S', 'x', 'X'];
  const updDir = () => { keyDir = (held.right ? 1 : 0) - (held.left ? 1 : 0); };
  const onKey = (e) => {
    if (document.querySelector('.modal-backdrop') || (e.target.closest && e.target.closest('input,textarea,select'))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((state === 'over' || state === 'intro') && e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { start(); return; }
    if (state !== 'play' && state !== 'paused') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { e.preventDefault(); togglePause(); return; }
    if (state !== 'play') return;
    if (e.target.closest && e.target.closest('button')) e.target.blur(); // Espace ne doit pas cliquer sur Pause
    if (LEFT.includes(e.key)) { e.preventDefault(); held.left = true; updDir(); }
    else if (RIGHT.includes(e.key)) { e.preventDefault(); held.right = true; updDir(); }
    else if (FIRE.includes(e.key)) { e.preventDefault(); if (!e.repeat) fire(e); }
    else if (SWAP.includes(e.key)) { e.preventDefault(); if (!e.repeat) doSwap(e); }
  };
  const onKeyUp = (e) => { if (LEFT.includes(e.key)) { held.left = false; updDir(); } else if (RIGHT.includes(e.key)) { held.right = false; updDir(); } };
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
    alive = false; cancelAnimationFrame(raf); clearTimeout(endTimer);
    document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); window.removeEventListener('resize', onResize);
    if (g && (state === 'play' || state === 'paused') && (g.shots > g.paid.shots || g.balls > g.paid.balls)) payout(); // on paie ce qui est acquis
  };
}

// Illustration de la carte du lobby (cadre 200 × 145)
export function billesArtSVG() {
  const B = (k, x, y, r = 6.2) => { const T = TOKENS[k]; return `<circle cx="${x}" cy="${y}" r="${r}" fill="${T.c2}"/><circle cx="${x - 0.8}" cy="${y - 0.8}" r="${r * 0.8}" fill="${T.c}"/><circle cx="${x - 2.2}" cy="${y - 2.4}" r="${r * 0.25}" fill="#fff" opacity=".6"/>`; };
  let h = '', k = 0;
  const cols = [1, 1, 3, 3, 3, 2, 4, 4, 1, 5, 5, 2, 2, 3, 4, 4, 1, 1, 5, 2];
  for (let i = 0; i < 20; i++) { const a = -2.6 + i * 0.27, r = 44 - i * 0.9; h += B(cols[k++ % cols.length], 100 + Math.cos(a) * r * 1.3, 50 + Math.sin(a) * r); }
  return `<svg viewBox="0 0 200 145" class="art-billes" aria-hidden="true"><ellipse cx="100" cy="50" rx="62" ry="46" fill="none" stroke="#3d3424" stroke-width="15" opacity=".8"/>${h}
    <circle cx="100" cy="50" r="15" fill="#8a7a5c" stroke="#4a3f2e" stroke-width="2"/><ellipse cx="104" cy="50" rx="6" ry="8" fill="#d8b98c"/><circle cx="101" cy="46" r="1.6" fill="#2a1c10"/><circle cx="101" cy="54" r="1.6" fill="#2a1c10"/>${B(3, 117, 50, 5)}
    <text x="100" y="116" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="800" font-size="13" fill="#f5c542">3 billes pareilles</text><text x="100" y="133" text-anchor="middle" font-family="Rubik, sans-serif" font-weight="700" font-size="9.5" fill="#cfe0d5">avant le gouffre !</text></svg>`;
}
