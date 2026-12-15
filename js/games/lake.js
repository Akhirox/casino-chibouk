// Lac gelé — le singe traverse un lac gelé en 10 pas : chaque pas fait monter le multiplicateur,
// mais la glace s'amincit et craque de plus en plus souvent. Encaisse avant le plouf !
// Maths dans lake-math.js (RTP 99 % quel que soit le moment où on encaisse).
import { LAKE_LEVELS, LAKE_STEPS, lakeMult, lakeCrackChance, lakeSurvival, lakeDraw } from './lake-math.js';
import { icon, monkeySVG } from '../art.js';
import { $, $$, fmt, money, toast, modal, coinRain, betFieldHTML, bindBetField, autoHTML, bindAuto, CUR, isTurbo } from '../ui.js';
import { sfx } from '../sfx.js';

const fmtX = (m) => '×' + (m >= 1000 ? fmt(m) : m.toFixed(2).replace('.', ','));
const fmtP = (x) => (x * 100).toLocaleString('fr-FR', { maximumFractionDigits: x < 0.01 ? 2 : 1 }) + ' %';

// Fissures dessinées sur une plaque (viewBox 100×60) : plus la glace est fine, plus il y en a
const CRACKS = [
  'M50 30 L38 22 L30 26 M50 30 L62 20 L70 23 M50 30 L56 42',
  'M50 30 L44 44 L36 50 M50 30 L66 36 L78 34 M38 22 L32 12',
  'M62 20 L66 8 M66 36 L72 48 M30 26 L18 30 L10 26',
];
function crackSVG(n, cls = '') {
  return `<svg class="lk-crack ${cls}" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">${CRACKS.slice(0, n).map((d) => `<path d="${d}"/>`).join('')}</svg>`;
}
// Éclaboussure quand la glace cède
const SPLASH = `<span class="lk-splash" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i style="--a:${i * 45 - 157}deg;--d:${18 + (i % 3) * 7}px"></i>`).join('')}</span>`;

export function mount(view, { wallet }) {
  let alive = true;
  let level = 'medium';
  try { const l = localStorage.getItem('chibouk_lake_level'); if (LAKE_LEVELS[l]) level = l; } catch {}
  let game = null; // { bet, level, crackAt (0 = jamais), step, over, cashed, lost, fresh }
  let autoOn = false, busy = false;

  view.innerHTML = `
  <div class="lk-wrap">
    <div class="game-head"><h1><span>Lac gelé</span></h1>
      <div class="actions"><button class="btn btn-ghost btn-sm" id="lk-rules">${icon('scroll')}Règles</button></div></div>
    <div class="side-layout">
      <aside class="side-panel">
        ${betFieldHTML('lk-bet')}
        <div class="seg-field"><label>Risque</label>
          <div class="seg seg-wrap" id="lk-level">${Object.entries(LAKE_LEVELS).map(([k, l]) => `<button data-v="${k}">${l.name}</button>`).join('')}</div></div>
        <button class="btn btn-gold btn-lg wide" id="lk-go">Avancer</button>
        <button class="btn btn-green wide" id="lk-cash" disabled>Encaisser</button>
        ${autoHTML('lk-auto', 'Paris automatiques', `<label class="ab-extra">Pas à faire avant d'encaisser<input class="bet-input" type="number" min="1" max="${LAKE_STEPS}" step="1" id="lk-auto-steps" value="3"></label>
          <p class="ab-note" id="lk-auto-note"></p>`)}
        <div class="plk-info"><span>Multiplicateur actuel</span><b id="lk-cur">×1,00</b></div>
        <div class="plk-info"><span>Prochain pas</span><b id="lk-next">—</b></div>
        <div class="plk-info"><span>Risque de craquer</span><b id="lk-risk">—</b></div>
        <div class="plk-info"><span>RTP</span><b>99 %</b></div>
      </aside>
      <div class="lk-stage" id="lk-stage">
        <div class="lk-snow" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--t:${6 + (i * 7) % 6}s;--w:${-((i * 13) % 9)}s;--s:${3 + (i % 3) * 2}px"></i>`).join('')}</div>
        <div class="lk-lake" id="lk-lake"></div>
        <div class="tw-msg" id="lk-msg"></div>
      </div>
    </div>
  </div>`;

  const lake = $('#lk-lake', view), msg = $('#lk-msg', view), goBtn = $('#lk-go', view), cashBtn = $('#lk-cash', view);
  const bet = bindBetField(view, 'lk-bet', 'chibouk_lake_bet', wallet, 10);
  const stepsIn = $('#lk-auto-steps', view);
  const autoSteps = () => Math.max(1, Math.min(LAKE_STEPS, Math.floor(+stepsIn.value) || 1));
  const turbo = () => isTurbo('lake');

  function autoNote() {
    const n = autoSteps();
    $('#lk-auto-note', view).innerHTML = `L'auto fait <b>${n} pas</b>${n >= LAKE_STEPS ? ' (toute la traversée)' : ''} puis encaisse ${fmtX(lakeMult(level, n))}. Chance d'y arriver : ${fmtP(lakeSurvival(level, n))}.`;
  }

  function render() {
    const lv = game ? game.level : level;
    const k = game ? game.step : 0;
    const over = !!(game && game.over);
    const target = autoOn ? autoSteps() : 0;
    let html = `<div class="lk-shore lk-start">${k === 0 && !(game && game.lost) ? `<span class="lk-monkey ${game ? '' : 'idle'}">${monkeySVG({ cap: true })}</span>` : ''}<small>Départ</small></div>`;
    for (let i = 1; i <= LAKE_STEPS; i++) {
      const p = lakeCrackChance(lv, i);
      const cls = ['lk-plate'];
      let inner = '';
      const here = game && !game.lost && i === k;
      const broke = game && game.lost && i === game.lostAt;
      if (game && i <= k) cls.push('passed');
      if (!over && i === k + 1) cls.push('next');
      if (over && !broke && i > k) cls.push('dim');
      if (target && i <= target && !(game && i <= k)) cls.push('in-plan');
      if (broke) {
        cls.push('broke');
        inner = `${crackSVG(3, 'draw')}<span class="lk-hole"></span>${SPLASH}<span class="lk-monkey sink">${monkeySVG({ cap: true })}</span>`;
      } else if (game && game.cashed && game.crackAt === i) {
        // après l'encaissement : on montre où la glace aurait cédé
        cls.push('ghost');
        inner = `${crackSVG(3)}<span class="lk-hole"></span>`;
      } else {
        if (game && i <= k) inner = crackSVG(p >= 0.45 ? 2 : 1, i === k && game.fresh ? 'draw' : '');
        if (here) inner += `<span class="lk-monkey ${game.fresh ? 'hop' : ''} ${game.cashed ? 'happy' : ''}">${monkeySVG({ cap: true, wink: !!game.cashed })}</span>`;
      }
      html += `<div class="${cls.join(' ')}" style="--thin:${p.toFixed(2)}">
        <span class="lk-x">${fmtX(lakeMult(lv, i))}</span>
        <div class="lk-ice"><span class="lk-n">${i}</span>${inner}</div>
        <span class="lk-p">${Math.round(p * 100)} %</span></div>`;
    }
    html += `<div class="lk-shore lk-end"><span class="lk-flag">${icon('flag')}</span><small>Arrivée</small></div>`;
    lake.innerHTML = html;
    if (game) game.fresh = false;
    updateSide();
    autoNote();
  }

  function updateSide() {
    const playing = !!(game && !game.over);
    const lock = playing || autoOn;
    const lv = game ? game.level : level;
    const k = playing ? game.step : 0;
    $$('#lk-level button', view).forEach((b) => { b.classList.toggle('on', b.dataset.v === lv); b.disabled = lock; });
    bet.disabled = lock;
    $('#lk-cur', view).textContent = fmtX(playing ? lakeMult(lv, k) : 1);
    $('#lk-next', view).textContent = k < LAKE_STEPS ? fmtX(lakeMult(lv, k + 1)) : '—';
    $('#lk-risk', view).textContent = k < LAKE_STEPS ? fmtP(lakeCrackChance(lv, k + 1)) : '—';
    goBtn.textContent = playing ? `Avancer (${k + 1}/${LAKE_STEPS})` : game ? 'Rejouer' : 'Avancer';
    goBtn.disabled = autoOn || busy;
    if (playing && k > 0) { cashBtn.textContent = `Encaisser ${fmt(Math.floor(game.bet * lakeMult(lv, k)))}`; cashBtn.disabled = autoOn || busy; }
    else { cashBtn.textContent = 'Encaisser'; cashBtn.disabled = true; }
    if (autoOn && !playing) goBtn.textContent = 'Auto en cours…';
  }

  function say(html, cls = '') { msg.className = 'tw-msg show ' + cls; msg.innerHTML = html; }

  // Mise : la partie est tirée tout de suite (pas où la glace cédera, ou 0 si elle tient jusqu'au bout)
  function start() {
    const amount = bet.value;
    if (!wallet.bet('lake', amount)) { toast(`Solde insuffisant pour miser ${fmt(amount)} ${CUR}`, 'error'); return false; }
    game = { bet: amount, level, crackAt: lakeDraw(level), step: 0, over: false };
    msg.className = 'tw-msg';
    sfx.click();
    return true;
  }

  // Un pas en avant : le résultat est appliqué tout de suite (le portefeuille aussi), seule l'animation suit
  function step() {
    if (!game || game.over) return;
    const n = game.step + 1;
    game.fresh = true;
    if (n === game.crackAt) {
      game.over = true; game.lost = true; game.lostAt = n;
      wallet.round('lake', 0, { bet: game.bet, level: game.level, steps: game.step, lostAt: n });
      sfx.lose();
      if (!alive) return;
      render();
      const st = $('#lk-stage', view);
      st.classList.remove('lk-shake'); void st.offsetWidth; st.classList.add('lk-shake');
      say(`Plouf ! La glace a cédé au pas ${n}, mise perdue`, 'lose');
      return;
    }
    game.step = n;
    sfx.brick(1 + n * 0.07);
    if (n >= LAKE_STEPS) { if (alive) render(); cashOut(); return; }
    if (alive) render();
  }

  function cashOut() {
    if (!game || game.over || game.step === 0) return;
    const m = lakeMult(game.level, game.step);
    const payout = Math.floor(game.bet * m);
    game.over = true; game.cashed = true;
    wallet.win('lake', payout, game.bet);
    wallet.round('lake', payout > game.bet ? payout : 0, { bet: game.bet, level: game.level, steps: game.step, mult: m, top: game.step >= LAKE_STEPS });
    if (!alive) return;
    render();
    say(`${game.step >= LAKE_STEPS ? 'Traversée réussie ! ' : ''}Encaissé à <b>${fmtX(m)}</b> : +${money(payout)}`, 'win');
    sfx.win(m >= 10); if (m >= 10) coinRain(Math.min(60, 15 + m));
  }

  // Bouton « Avancer » : mise + premier pas si aucune partie, sinon un pas de plus
  function advance() {
    if (busy || autoOn) return;
    if (!game || game.over) { if (!start()) return; }
    step();
    if (turbo() || !game || game.over) return;
    busy = true; updateSide();
    setTimeout(() => { busy = false; if (alive) updateSide(); }, 220);
  }

  goBtn.onclick = advance;
  cashBtn.onclick = () => { if (!autoOn && !busy) cashOut(); };

  try { const v = +localStorage.getItem('chibouk_lake_auto_steps'); if (v >= 1 && v <= LAKE_STEPS) stepsIn.value = v; } catch {}
  stepsIn.onchange = () => { stepsIn.value = autoSteps(); try { localStorage.setItem('chibouk_lake_auto_steps', stepsIn.value); } catch {} autoNote(); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const auto = bindAuto(view, 'lk-auto', { wallet, game: 'lake', turbo: true, bet, delay: 600,
    play: async () => {
      if (!start()) return false;
      const target = autoSteps();
      render();
      while (alive && game && !game.over && game.step < target) {
        await wait(turbo() ? 25 : 260);
        step();
      }
      if (alive && game && !game.over) { await wait(turbo() ? 25 : 150); cashOut(); }
      await wait(turbo() ? 60 : game && game.cashed ? 400 : 750);
      return alive;
    },
    onState: (on) => { autoOn = on; stepsIn.disabled = on; if (alive) render(); } });

  $$('#lk-level button', view).forEach((b) => (b.onclick = () => {
    if (game && !game.over) return;
    level = b.dataset.v; try { localStorage.setItem('chibouk_lake_level', level); } catch {}
    game = null; msg.className = 'tw-msg'; sfx.click(); render();
  }));

  $('#lk-rules', view).onclick = () => modal({ title: 'Règles du Lac gelé', html: `
    <ul class="muted"><li>Mise, choisis un niveau de risque puis clique sur <b>Avancer</b> : le singe fait un pas sur le lac gelé.</li>
    <li>Si la glace tient, ton multiplicateur augmente. Si elle craque, plouf : tu perds ta mise.</li>
    <li>Attention, la glace s'amincit vers le milieu du lac : <b>chaque pas est plus risqué que le précédent</b>. Le pourcentage sous chaque plaque indique sa chance de craquer.</li>
    <li>Tu peux <b>encaisser</b> à tout moment après le premier pas. Au bout des ${LAKE_STEPS} pas, l'encaissement est automatique.</li>
    <li>Multiplicateur au bout du lac : ${Object.values(LAKE_LEVELS).map((l, i) => `${l.name} ${fmtX(lakeMult(Object.keys(LAKE_LEVELS)[i], LAKE_STEPS))}`).join(' · ')}.</li>
    <li>Le multiplicateur est calculé pour un RTP de 99 % à chaque pas.</li>
    <li><b>Paris automatiques</b> : choisis le nombre de pas avant d'encaisser. Raccourcis clavier : Espace pour avancer, Entrée pour encaisser.</li>
    <li>Si tu quittes la page en pleine traversée, tes gains sont encaissés automatiquement.</li></ul>`, buttons: [{ label: 'Compris', value: true, primary: true }] });

  const onKey = (e) => {
    if (e.target.closest('input,textarea,select') || document.querySelector('.modal-backdrop')) return;
    if (e.code === 'Space') { e.preventDefault(); advance(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (game && !game.over && game.step > 0 && !autoOn && !busy) { e.preventDefault(); cashOut(); } }
  };
  document.addEventListener('keydown', onKey);

  render();
  return () => {
    alive = false;
    auto.stop();
    document.removeEventListener('keydown', onKey);
    // traversée en cours : on encaisse au pas atteint, ou on rembourse si le singe n'a pas encore bougé
    if (game && !game.over) {
      if (game.step > 0) cashOut();
      else { game.over = true; wallet.refund('lake', game.bet); }
    }
  };
}

// Illustration de la carte du lobby : le singe sur la glace, flocons et plaques fissurées
export function lakeArtSVG() {
  let plates = '';
  for (let i = 0; i < 6; i++) {
    const x = 14 + i * 29, y = 92 + (i % 2) * 4, a = 0.95 - i * 0.12;
    plates += `<rect x="${x}" y="${y}" width="25" height="15" rx="4" fill="#cfeeff" fill-opacity="${a.toFixed(2)}" stroke="#7fc3ea" stroke-width="1.2"/>`;
    if (i >= 3) plates += `<path d="M${x + 12} ${y + 7} l-6 -4 M${x + 12} ${y + 7} l7 -3 M${x + 12} ${y + 7} l2 6" stroke="#3a7fb0" stroke-width="1.1" fill="none"/>`;
  }
  let flakes = '';
  [[22, 20, 5], [62, 12, 4], [150, 18, 6], [182, 44, 4], [104, 30, 3.5], [40, 52, 3]].forEach(([x, y, r]) => {
    flakes += `<g transform="translate(${x} ${y})" stroke="#eaf6ff" stroke-width="1.3" stroke-linecap="round"><path d="M0 ${-r}V${r}M${-r * 0.87} ${-r / 2}L${r * 0.87} ${r / 2}M${-r * 0.87} ${r / 2}L${r * 0.87} ${-r / 2}"/></g>`;
  });
  return `<svg viewBox="0 0 200 145" class="art-lake" aria-hidden="true">
    <defs><linearGradient id="lkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4f7a"/><stop offset="1" stop-color="#0b2238"/></linearGradient></defs>
    <ellipse cx="100" cy="104" rx="98" ry="34" fill="url(#lkg)"/>
    <path d="M10 104 Q100 82 190 104" stroke="#8fd3ff" stroke-opacity=".35" stroke-width="2" fill="none"/>
    ${plates}
    <circle cx="170" cy="101" r="9" fill="#0b2238"/><path d="M162 98 l-5 -6 M170 92 v-8 M178 98 l5 -6" stroke="#bfe6ff" stroke-width="2" stroke-linecap="round"/>
    <g transform="translate(83 46)">
      <ellipse cx="13" cy="44" rx="11" ry="3" fill="#000" fill-opacity=".25"/>
      <path d="M5 30 Q13 44 21 30 L20 42 L6 42Z" fill="#7a4a28"/>
      <circle cx="13" cy="20" r="13" fill="#7a4a28"/><circle cx="1" cy="20" r="4.5" fill="#e9b98c"/><circle cx="25" cy="20" r="4.5" fill="#e9b98c"/>
      <ellipse cx="13" cy="23" rx="9" ry="8" fill="#f0c597"/>
      <circle cx="9.5" cy="20" r="1.8" fill="#1b1b1b"/><circle cx="16.5" cy="20" r="1.8" fill="#1b1b1b"/><path d="M10 26 Q13 28 16 26" stroke="#1b1b1b" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      <path d="M1 12 Q13 -2 25 12 Z" fill="#e23a4a"/><rect x="0" y="10" width="26" height="4" rx="2" fill="#fff"/><circle cx="13" cy="0" r="3.5" fill="#fff"/>
      <path d="M3 32 Q13 37 23 32" stroke="#2fb1ff" stroke-width="4" fill="none" stroke-linecap="round"/>
    </g>
    ${flakes}
    <text x="12" y="138" font-family="Bungee, sans-serif" font-size="15" fill="#bfe6ff">×4 898</text></svg>`;
}
