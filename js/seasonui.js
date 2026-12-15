// Affichage des saisons (V42) : bandeau de la saison sur l'accueil (événements, calendrier de l'hiver, succès du jour),
// encart des nouveaux jeux, journal de la jungle, fenêtre de bienvenue, Panthéon des saisons passées et neige.
import { CONFIG } from './config.js';
import { icon } from './art.js';
import { $, $$, fmt, money, esc, toast, modal, coinRain, countUp, CUR } from './ui.js';
import { sfx } from './sfx.js';
import { msUntilParisMidnight, parisDate } from './wallet.js';
import { ACHIEVEMENTS, TIERS } from './achievements.js';
import { applyGift } from './loot.js';
import { giftLabel } from './gifts.js';
import { avatarHTML, GAME_NAMES } from './profile.js';
import { titleHTML, ITEMS } from './shop.js';
import * as S from './season.js';
import { seasonPodiums, seasonKings, LEGEND_BONUS } from './records.js';

/* ------------------------------ Bandeau de la saison ------------------------------ */
const pct = (x) => `+${Math.round(x * 100)} %`;
export function seasonBoxHTML(w) {
  const s = S.current(), left = S.daysLeft(), cap = S.prestigeCap();
  const evs = S.activeEvents(), next = S.nextEvent();
  const chips = evs.map((e) => `<span class="ss-ev" title="${esc(e.desc)}">${icon('star')}${esc(e.name)}</span>`).join('');
  const av = S.aventToday();
  const avHTML = av ? `<div class="ss-avent ${S.aventDone(w.p) ? 'done' : ''}">${icon('calendar')}<div><b>Calendrier de l'hiver · ${new Date(av.d + 'T12:00:00Z').getUTCDate()} décembre</b><small>${S.aventDone(w.p) ? 'Case du jour ouverte. Reviens demain !' : 'Une case à ouvrir chaque jour jusqu\'à Noël.'}</small></div>${S.aventDone(w.p) ? '' : '<button class="btn btn-gold btn-sm pulse" data-avent>Ouvrir</button>'}</div>` : '';
  const d = dailyAch(w);
  const dHTML = d ? `<div class="ss-dach ${d.done ? 'done' : ''}">${icon('medal')}<div><b>Succès du jour : « ${esc(d.a.name)} »</b><small>${esc(d.a.desc)}${d.done ? ' · <b class="gold">réussi aujourd\'hui !</b>' : ` · récompense <b class="gold">×${S.DAILY_ACH_MULT}</b> (+${fmt(TIERS[d.a.tier].reward * S.DAILY_ACH_MULT)} ${CUR}) s'il est débloqué aujourd'hui`}</small>${d.prog || ''}</div></div>` : '';
  return `<div class="ss-head"><span class="ss-flake">${icon('snow')}</span><div><b>${esc(S.seasonLabel(s))}</b><small>${left > 0 ? `Encore ${left} jour${left > 1 ? 's' : ''}, jusqu'au ${S.frDate(s.to)}` : 'Dernier jour de la saison !'} · ferme : prestige ${cap.cap} au plus cette semaine (${cap.nextCap} à partir du ${S.frDate(cap.next)})</small></div>
      <button type="button" class="btn btn-ghost btn-sm ss-snow" data-snow title="Neige qui tombe">${icon('snow')}${snowOn() ? 'Neige : oui' : 'Neige : non'}</button></div>
    ${chips || next ? `<div class="ss-evs">${chips}${next ? `<span class="ss-next">Bientôt : <b>${esc(next.name)}</b> le ${S.frDate(next.from)}</span>` : ''}</div>` : ''}
    ${avHTML}${dHTML}`;
}
export function bindSeasonBox(box, w, onChange) {
  if (!box) return;
  const render = () => { box.innerHTML = seasonBoxHTML(w); };
  render();
  box.onclick = (e) => {
    if (e.target.closest('[data-snow]')) { setSnow(!snowOn()); render(); return; }
    if (e.target.closest('[data-avent]')) { openAvent(w); render(); onChange && onChange(); }
  };
  return render;
}

/* ------------------------------ Calendrier de l'hiver ------------------------------ */
export function openAvent(w) {
  const av = S.aventToday();
  if (!av || S.aventDone(w.p)) return false;
  w.p.avent = [...(w.p.avent || []), av.d].slice(-40);
  const g = { ...av, id: 'avent-' + av.d };
  applyGift(w, g);
  w.flush();
  sfx.bonus(); coinRain(av.big ? 80 : 30);
  modal({ title: av.big ? 'Joyeux Noël !' : 'Case du jour', html: `<div class="gift-pop"><p class="big">${esc(giftLabel(g))}</p><p class="muted">${av.big ? 'Le plus gros cadeau du calendrier. Bonnes fêtes dans la jungle !' : 'Reviens demain pour la case suivante.'}</p></div>`, buttons: [{ label: 'Merci !', value: true, primary: true }] });
  return true;
}

/* ------------------------------ Succès du jour ------------------------------ */
// Tiré une fois par jour (gardé dans p.dach pour que le choix ne change pas une fois le succès débloqué)
export function dailyAch(w) {
  const d = parisDate();
  if (!w.p.dach || w.p.dach.d !== d) {
    const a = S.dailyAchievement(ACHIEVEMENTS, w.p, w.uid, d);
    w.p.dach = a ? { d, id: a.id, done: false } : { d, id: null, done: false };
  }
  const a = ACHIEVEMENTS.find((x) => x.id === w.p.dach.id);
  if (!a) return null;
  let prog = '';
  if (a.progress && !w.p.dach.done) { try { const [x, y] = a.progress(w, (w.p.ach && w.p.ach.c) || {}); prog = `<div class="q-bar"><i style="width:${Math.min(100, (x / y) * 100)}%"></i></div>`; } catch {} }
  return { a, done: !!w.p.dach.done, prog };
}
// À appeler quand un succès est débloqué : bonus si c'est celui du jour. Renvoie le bonus versé.
export function onAchUnlocked(w, a, post) {
  const d = w.p.dach;
  if (!d || d.d !== parisDate() || d.id !== a.id || d.done) return 0;
  const extra = TIERS[a.tier].reward * (S.DAILY_ACH_MULT - 1);
  w.p.dach = { ...d, done: true };
  w.credit('dailyach', extra, { id: a.id });
  post && post({ kind: 'dach', id: a.id, name: a.name, amount: extra });
  return extra;
}

/* ------------------------------ Nouveaux jeux ------------------------------ */
// routes : ROUTES de app.js (champ added = date d'ajout). Jeux ajoutés depuis moins de 21 jours, puis jeux jamais essayés.
export const NEW_DAYS = 21;
export function isNewRoute(r) { if (!r || !r.added) return false; const age = (Date.parse(parisDate() + 'T12:00:00Z') - Date.parse(r.added + 'T12:00:00Z')) / 86400000; return age >= 0 && age < NEW_DAYS; }
export function newGamesHTML(routes, w, artOf) {
  const fresh = Object.entries(routes).filter(([, r]) => isNewRoute(r));
  const st = w.stats || {}, played = (k, r) => (r.group === 'casino' ? ((st.games[k] && st.games[k].rounds) || 0) > 0 : (st[k + 'Rounds'] || 0) > 0 || (k === 'breaker' && st.breakerLevels > 0));
  const never = Object.entries(routes).filter(([k, r]) => (r.group === 'casino' || r.group === 'free') && !isNewRoute(r) && !played(k, r)).slice(0, 8);
  if (!fresh.length && !never.length) return '';
  const tile = ([k, r], tag) => `<a class="nw-tile" href="#/${k}"><span class="nw-art">${artOf(k) || icon(r.icon)}</span><span class="nw-txt"><b>${esc(r.label)}</b><small>${tag}</small></span></a>`;
  return `${fresh.length ? `<div class="nw-row">${fresh.map((x) => tile(x, `<span class="nw-badge">Nouveau</span> ${x[1].group === 'casino' ? 'Casino' : 'Mini-jeu gratuit'}`)).join('')}</div>` : ''}
    ${never.length ? `<p class="nw-sub muted">Pas encore essayé :</p><div class="nw-chips">${never.map(([k, r]) => `<a class="nw-chip" href="#/${k}">${icon(r.icon)}${esc(r.label)}</a>`).join('')}</div>` : ''}`;
}

/* ------------------------------ Journal de la jungle ------------------------------ */
const midnight = () => Date.now() - (86400000 - msUntilParisMidnight());
export function journalHTML(rows, w) {
  if (!Array.isArray(rows)) return '<p class="muted">Chargement…</p>';
  const t0 = midnight();
  const me = (r) => (r.uid === w.uid ? { ...r, ...w.p } : r);
  const all = rows.map(me).filter((r) => !r.banned);
  const today = all.filter((r) => (r.lastLogin || 0) >= t0 || (r.updatedAt || 0) >= t0).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cur = all.filter((r) => S.inSeason(r));
  const farms = cur.filter((r) => r.farm && r.farm.v).sort((a, b) => ((b.farm.pr || 0) - (a.farm.pr || 0)) || ((b.farm.tot || 0) - (a.farm.tot || 0))).slice(0, 3);
  const rich = [...cur].sort((a, b) => (b.balance + (b.vault || 0)) - (a.balance + (a.vault || 0)))[0];
  const link = (r) => `<button type="button" class="pl-link" data-player="${esc(r.uid)}">${esc(r.pseudo)}</button>`;
  return `<div class="jr-active"><span class="jr-lbl">${today.length} singe${today.length > 1 ? 's' : ''} dans la jungle aujourd'hui</span>
      <div class="jr-avs">${today.slice(0, 14).map((r) => `<button type="button" class="pl-link jr-av" data-player="${esc(r.uid)}" title="${esc(r.pseudo)}">${avatarHTML(r, 'av-sm')}</button>`).join('')}</div></div>
    <ul class="jr-facts">
      ${farms.length ? `<li>${icon('banana')}<span>Fermes de la saison : ${farms.map((r, i) => `${i + 1}. ${link(r)} <small class="muted">(prestige ${r.farm.pr || 0}, ${fmt(Math.round(r.farm.rate || 0))}/h)</small>`).join(' · ')}</span></li>` : `<li>${icon('banana')}<span>Aucune ferme cette saison pour l'instant : <a href="#/farm">sois le premier !</a></span></li>`}
      ${rich ? `<li>${icon('trophy')}<span>Plus grosse fortune de la saison : ${link(rich)} <small class="muted">(${fmt(Math.floor(rich.balance + (rich.vault || 0)))} ${CUR})</small></span></li>` : ''}
      ${(() => { const s1 = S.farmRanking(all, S.current().n - 1)[0]; return s1 ? `<li>${icon('pantheon')}<span>Champion des fermes de l'${esc((S.seasonByN(S.current().n - 1) || {}).name || '')} : ${link(s1.r)} <a class="muted" href="#/ranking">Panthéon</a></span></li>` : ''; })()}
    </ul>`;
}

/* ------------------------------ Panthéon (saisons passées) ------------------------------ */
export function pantheonHTML(rows, w, only = 0) {
  const cur = S.current();
  const me = (r) => (r.uid === w.uid ? { ...r, seasons: w.p.seasons, season: w.p.season } : r);
  const all = rows.map(me);
  let out = '';
  for (let n = cur.n - 1; n >= 1; n--) {
    if (only && n !== only) continue; // une seule saison (onglet de la page Classements)
    const s = S.seasonByN(n);
    const farms = S.farmRanking(all, n), rich = S.fortuneRanking(all, n).slice(0, 10);
    out += `<h3 class="pt-h">${esc(S.seasonLabel(s))} <small class="muted">${S.frDate(s.from)} → ${S.frDate(s.to)}</small>${S.seasonData(me({ uid: w.uid }), n) ? `<button type="button" class="btn btn-ghost btn-sm pt-recap" data-recap="${n}">${icon('trophy')}Mon récap</button>` : ''}</h3>
      <div class="pt-grid"><div><h4>${icon('banana')}Les plus grosses fermes</h4>
      ${farms.length ? `<div class="tbl-scroll"><table class="tbl pt-tbl"><thead><tr><th>#</th><th>Joueur</th><th class="r">Prestige</th><th class="r">Bananes récoltées</th>${n === cur.n - 1 ? '<th class="r">Héritage</th>' : ''}</tr></thead><tbody>
        ${farms.slice(0, 20).map((x, i) => `<tr class="${x.r.uid === w.uid ? 'me' : ''}"><td><span class="rank r${i + 1}">${i + 1}</span></td><td><button type="button" class="pl-link" data-player="${esc(x.r.uid)}">${avatarHTML(x.r, 'av-sm')}${esc(x.r.pseudo)}</button></td><td class="r"><b>${x.d.farm.pr}</b></td><td class="r">${fmt(x.d.farm.tot)}</td>${n === cur.n - 1 ? `<td class="r">${S.heirBonusOf(i + 1, x.d.farm.pr) ? `<b class="gold">${pct(S.heirBonusOf(i + 1, x.d.farm.pr))}</b>` : '—'}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Aucune ferme.</p>'}</div>
      <div><h4>${icon('trophy')}Les plus grosses fortunes</h4>
      ${rich.length ? `<ol class="pt-rich">${rich.map((x, i) => `<li class="${x.r.uid === w.uid ? 'me' : ''}"><span class="rank r${i + 1}">${i + 1}</span><button type="button" class="pl-link" data-player="${esc(x.r.uid)}">${esc(x.r.pseudo)}</button><b>${fmt(x.d.fortune)}</b></li>`).join('')}</ol>` : '<p class="muted">—</p>'}</div></div>
      ${miniPodiumsHTML(all, n, w)}`;
  }
  return out || '<p class="muted">Le Panthéon se remplira à la fin de la première saison.</p>';
}
// Records des mini-jeux d'une saison terminée : podium de chaque jeu et roi des mini-jeux
function miniPodiumsHTML(all, n, w) {
  const pods = seasonPodiums(all, n);
  if (!pods.length) return '';
  const kings = seasonKings(pods), last = n === S.current().n - 1;
  const who = (t) => t ? `<button type="button" class="pl-link ${t.uid === w.uid ? 'me' : ''}" data-player="${esc(t.uid)}">${esc(t.pseudo)}</button><small>${esc(t.txt)}</small>` : '<span class="muted">—</span>';
  return `<div class="pt-mini"><h4>${icon('trophy')}Records des mini-jeux</h4>
    <p class="pt-king">${icon('medal')}<span>Roi des mini-jeux : <b class="gold">${esc(kings[0].pseudo)}</b> avec ${kings[0].n} record${kings[0].n > 1 ? 's' : ''}${kings[1] ? ` · puis ${kings.slice(1, 3).map((k) => `${esc(k.pseudo)} (${k.n})`).join(', ')}` : ''}</span></p>
    ${last ? `<p class="muted pt-mini-note">Le podium de chaque jeu gagne un bonus sur ce jeu toute la ${esc(S.seasonLabel(S.current()))} : +${LEGEND_BONUS.map((b) => Math.round(b * 100)).join(' / +')} % pour le 1er, le 2e et le 3e. Les records de la nouvelle saison repartent de zéro.</p>` : ''}
    <div class="tbl-scroll"><table class="tbl pt-tbl pt-mini-tbl"><thead><tr><th>Jeu</th><th>${ord(1)}</th><th>${ord(2)}</th><th>${ord(3)}</th></tr></thead><tbody>
      ${pods.map((x) => `<tr class="${x.top.some((t) => t.uid === w.uid) ? 'me' : ''}"><td><b>${esc(x.c.name)}</b></td>${[0, 1, 2].map((i) => `<td class="pt-pod pt-pod${i + 1}">${who(x.top[i])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></div>`;
}
export const HEIR_TEXT = `Héritage de la saison 1 : production de la ferme +30 % pour la 1re ferme, +20 % pour la 2e, +15 % pour la 3e, +10 % pour la 4e et la 5e, +5 % pour toutes les autres fermes qui ont fait au moins un prestige. Valable toute la saison. Titres exclusifs selon le rang.`;

/* ------------------------------ Bienvenue dans la nouvelle saison ------------------------------ */
export function welcomeHTML(w, info) {
  const s = S.current(), a = info && info.archive, h = w.p.heir;
  const prev = S.seasonByN(info ? info.from : s.n - 1);
  const recap = a && !(info && info.shown) ? `<div class="ws-recap"><h4>Ta ${esc(prev ? S.seasonLabel(prev) : 'saison passée')}</h4>
      <div class="ws-kpis"><div><span>Fortune finale</span><b>${fmt(a.fortune)}</b></div><div><span>Ferme</span><b>prestige ${a.farm.pr}</b></div><div><span>Succès</span><b>${a.ach}</b></div></div>
      ${h && h.rank ? `<p>Ta ferme finit <b class="gold">${h.rank}${h.rank === 1 ? 're' : 'e'}</b> sur ${h.of}${h.bonus ? ` : <b class="gold">${pct(h.bonus)} de production</b> pour toute la saison` : ''}. Ton titre exclusif t'attend dans la boutique (Titres).</p>` : h ? '<p class="muted">Pas de ferme classée la saison passée.</p>' : '<p class="muted">Calcul de ton classement de ferme…</p>'}
      <p class="muted">Tout est gardé pour toujours dans le Panthéon (page Classements).</p></div>` : '';
  return `<div class="ws-pop">${recap}
    <h4>${icon('snow')} Ce qui change</h4>
    <ul class="ws-list">
      <li>Tout le monde repart avec <b>${fmt(S.SEASON_START_BALANCE)} ${CUR}</b> : solde, coffre, rang VIP, bonus des caisses et <b>ferme</b> remis à zéro.</li>
      <li>Tu gardes pour toujours : cosmétiques, succès, tags et statistiques.</li>
      <li><b>Records des mini-jeux remis à zéro</b> : tout le monde repart pour le titre. Le podium de chaque mini-jeu de la saison passée gagne +25 %, +15 % ou +10 % sur ce jeu toute la saison (palmarès dans le Panthéon).</li>
      <li>Ferme : prestige 3 au plus la première semaine, puis 2 paliers de plus chaque lundi. La course dure toute la saison, jusqu'au ${S.frDate(s.to)}.</li>
      <li>Nouveau : <b>Lac gelé</b> (casino) et <b>Boule de neige</b> (mini-jeu), succès du jour, calendrier de l'hiver jusqu'à Noël et événements tout l'hiver.</li>
      <li>Coffre : 3 % d'intérêts par jour (jusqu'à 6 % avec les bonus). Le jackpot commun de la slot disparaît.</li>
    </ul></div>`;
}
/* ------------------------------ Récap de fin de saison (V42) ------------------------------ */
// Trophée selon le meilleur classement (fermes ou fortunes) : or, argent, bronze, top 10 ou participation
const TROPHY = [
  { max: 1, k: 'gold', name: 'Trophée d\'or', a: '#fff3b0', b: '#f5c542', c: '#a86a00' },
  { max: 2, k: 'silver', name: 'Trophée d\'argent', a: '#ffffff', b: '#c9d3df', c: '#6d7b8c' },
  { max: 3, k: 'bronze', name: 'Trophée de bronze', a: '#ffd9b0', b: '#d98a4a', c: '#7a3f12' },
  { max: 10, k: 'laurel', name: 'Lauriers du top 10', a: '#d8ffd0', b: '#6fcf6a', c: '#24692a' },
  { max: Infinity, k: 'part', name: 'Médaille du pionnier', a: '#e0f2ff', b: '#7fbbe6', c: '#2b5b80' },
];
const trophyOf = (rank) => TROPHY.find((t) => rank >= 1 && rank <= t.max) || TROPHY[TROPHY.length - 1];
function trophySVG(t, rank) {
  const id = 'tr' + t.k;
  const cup = t.k === 'part'
    ? `<path d="M44 14h32l-8 34H52z" fill="#c33"/><path d="M60 14v34" stroke="#fff" stroke-width="4"/><circle cx="60" cy="72" r="28" fill="url(#${id})" stroke="${t.c}" stroke-width="4"/><circle cx="60" cy="72" r="19" fill="none" stroke="${t.c}" stroke-width="2" opacity=".6"/>`
    : `<path d="M34 22c-16 0-18 26 6 30M86 22c16 0 18 26-6 30" fill="none" stroke="${t.c}" stroke-width="6" stroke-linecap="round"/>
       <path d="M30 14h60v18c0 24-13 40-30 40S30 56 30 32z" fill="url(#${id})" stroke="${t.c}" stroke-width="3"/>
       <path d="M40 22c0 18 6 30 14 36" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
       <path d="M53 72h14l3 14H50z" fill="${t.b}" stroke="${t.c}" stroke-width="3"/><rect x="36" y="86" width="48" height="12" rx="3" fill="${t.c}"/><rect x="42" y="98" width="36" height="8" rx="2" fill="#3a2a12"/>`;
  const laurel = t.k === 'laurel' ? `<g fill="#5fbf5a" opacity=".9">${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="${18 + i * 2}" cy="${84 - i * 14}" rx="5" ry="9" transform="rotate(${-35 + i * 8} ${18 + i * 2} ${84 - i * 14})"/><ellipse cx="${102 - i * 2}" cy="${84 - i * 14}" rx="5" ry="9" transform="rotate(${35 - i * 8} ${102 - i * 2} ${84 - i * 14})"/>`).join('')}</g>` : '';
  const num = rank >= 1 && rank <= 99 ? `<text x="60" y="${t.k === 'part' ? 81 : 48}" text-anchor="middle" font-size="${t.k === 'part' ? 24 : 22}" font-weight="900" fill="${t.c}" font-family="system-ui,sans-serif">${rank}</text>` : '';
  return `<svg viewBox="0 0 120 112" class="rc-trophy rc-${t.k}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.a}"/><stop offset=".55" stop-color="${t.b}"/><stop offset="1" stop-color="${t.c}"/></linearGradient></defs>${laurel}${cup}${num}</svg>`;
}
const ord = (r) => (r === 1 ? '1<sup>er</sup>' : `${r}<sup>e</sup>`);
const FARM_TITLE = ['Roi des fermes', 'Prince des fermes', 'Baron des fermes'];

// Rangs et récompenses d'un joueur pour une saison terminée (liste des joueurs déjà chargée)
export function recapData(w, n, rows) {
  const meRow = { uid: w.uid, pseudo: w.pseudo, ...w.p };
  const all = [...(rows || []).filter((r) => r.uid !== w.uid), meRow];
  const a = S.seasonData(meRow, n);
  if (!a) return null;
  const farms = S.farmRanking(all, n), rich = S.fortuneRanking(all, n);
  const fr = farms.findIndex((x) => x.r.uid === w.uid) + 1, rr = rich.findIndex((x) => x.r.uid === w.uid) + 1;
  const best = Math.min(fr || Infinity, rr || Infinity);
  const heir = n === S.current().n - 1 ? S.heirBonusOf(fr, a.farm ? a.farm.pr : 0) : 0;
  // cosmétiques exclusifs gagnés (saison 1 : titres et cadre selon le rang de la ferme)
  const items = n === 1 ? ITEMS.filter((i) => i.unlock && (i.unlock.s1 || (i.unlock.s1farm && fr >= 1 && (i.unlock.exact ? fr === i.unlock.s1farm : fr <= i.unlock.s1farm)))) : [];
  // podiums des mini-jeux (records de la saison) et bonus gagnés pour la saison suivante
  const pods = seasonPodiums(all, n), kings = seasonKings(pods);
  const minis = [];
  for (const x of pods) { const i = x.top.findIndex((t) => t.uid === w.uid); if (i >= 0) minis.push({ c: x.c, rank: i + 1, txt: x.top[i].txt, bonus: x.top[i].bonus }); }
  minis.sort((a, b) => a.rank - b.rank);
  const king = kings[0] && kings[0].uid === w.uid ? kings[0].n : 0;
  return { a, st: a.st || {}, fr, frOf: farms.length, rr, rrOf: rich.length, best, heir, items, minis, king, trophy: trophyOf(best === Infinity ? 0 : best) };
}

export function recapHTML(w, n, d) {
  const s = S.seasonByN(n), a = d.a, st = d.st, t = d.trophy;
  const headline = d.fr >= 1 && d.fr <= 3 ? FARM_TITLE[d.fr - 1] : d.best === 1 ? 'Plus grosse fortune de la saison' : d.king ? 'Roi des mini-jeux' : d.best <= 10 ? 'Dans le top 10' : 'Pionnier de la saison';
  const minis = d.minis || [], recs = minis.filter((m) => m.rank === 1).length;
  const tile = (ic, label, val, sub = '', cls = '') => `<div class="rc-tile ${cls}">${icon(ic)}<span>${label}</span><b ${typeof val === 'number' ? `data-count="${val}"` : ''}>${typeof val === 'number' ? '0' : val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const net = st.net || 0;
  return `<div class="rc-pop">
    <div class="rc-hero">
      <div class="rc-rays"></div>${trophySVG(t, d.best === Infinity ? 0 : d.best)}
      <div class="rc-head"><small>${esc(s ? S.seasonLabel(s) : 'Saison ' + n)} · terminée</small><h3>${esc(headline)}</h3><p>${esc(t.name)} pour <b>${esc(w.pseudo)}</b></p></div>
    </div>
    <div class="rc-ranks">
      <div class="rc-rank ${d.fr >= 1 && d.fr <= 3 ? 'top' : ''}">${icon('banana')}<div><span>Classement des fermes</span><b>${d.fr ? `${ord(d.fr)} <small>sur ${d.frOf}</small>` : 'pas classée'}</b><small>prestige ${a.farm ? a.farm.pr : 0} · ${fmt(a.farm ? a.farm.tot : 0)} bananes récoltées</small></div></div>
      <div class="rc-rank ${d.rr >= 1 && d.rr <= 3 ? 'top' : ''}">${icon('vault')}<div><span>Classement des fortunes</span><b>${d.rr ? `${ord(d.rr)} <small>sur ${d.rrOf}</small>` : '—'}</b><small>${fmt(a.fortune)} ${CUR} à la fin (coffre compris)</small></div></div>
    </div>
    <div class="rc-grid">
      ${tile('vault', 'Fortune finale', a.fortune)}
      ${tile('chart', 'Total misé', a.wagered || 0)}
      ${tile('bolt', 'Bilan des jeux', Math.abs(net), net >= 0 ? 'en ta faveur' : 'pour le casino', net >= 0 ? 'pos' : 'neg')}
      ${tile('dice', 'Parties jouées', st.rounds || 0)}
      ${tile('trophy', 'Plus gros gain', st.bw || 0, st.bwG ? esc(GAME_NAMES[st.bwG] || st.bwG) : '')}
      ${tile('star', 'Jeu préféré', st.fav ? esc(GAME_NAMES[st.fav] || st.fav) : '—', st.favN ? fmt(st.favN) + ' parties' : '')}
      ${tile('gift', 'Gains gratuits', st.free || 0, 'mini-jeux, quêtes, succès, ferme…')}
      ${tile('medal', 'Succès débloqués', st.achS != null ? st.achS : a.ach, `${a.ach} au total`)}
    </div>
    ${minis.length ? `<div class="rc-minis"><h4>${icon('trophy')} Tes podiums de mini-jeux${recs ? ` <small>${recs} record${recs > 1 ? 's' : ''}${d.king ? ' · roi des mini-jeux' : ''}</small>` : ''}</h4>
      <div class="rc-minis-list">${minis.map((m) => `<div class="rc-mini rc-mini${m.rank}"><span class="rank r${m.rank}">${m.rank}</span><div><b>${esc(m.c.name)}</b><small>${esc(m.txt)}</small></div>${m.bonus ? `<em>+${Math.round(m.bonus * 100)} %</em>` : ''}</div>`).join('')}</div></div>` : ''}
    <div class="rc-rewards"><h4>${icon('gift')} Tes récompenses</h4>
      ${d.heir ? `<div class="rc-heir"><b>${pct(d.heir)}</b><span>de production pour ta ferme pendant toute la ${esc(S.seasonLabel(S.current()))}</span></div>` : '<p class="muted">Pas de bonus de ferme cette fois : fais au moins un prestige la saison prochaine !</p>'}
      ${minis.some((m) => m.bonus) ? `<div class="rc-heir rc-heir-mini"><b>${minis.filter((m) => m.bonus).length} jeu${minis.filter((m) => m.bonus).length > 1 ? 'x' : ''}</b><span>avec un bonus de gains toute la saison : ${minis.filter((m) => m.bonus).map((m) => `${esc(m.c.name)} +${Math.round(m.bonus * 100)} %`).join(', ')}</span></div>` : ''}
      ${d.items.length ? `<div class="rc-items">${d.items.map((i) => `<span class="rc-item">${icon(i.cat === 'frame' ? 'star' : 'medal')}<span><small>${i.cat === 'frame' ? 'Cadre exclusif' : 'Titre exclusif'}</small><b>${esc(i.name)}</b></span></span>`).join('')}</div><p class="muted rc-note">À équiper dans la boutique (onglets Titres et Cadres).</p>` : ''}
    </div>
    <p class="muted rc-note">Tout est gardé pour toujours dans le Panthéon (page Classements).</p>
  </div>`;
}
function animateRecap(m) {
  $$('[data-count]', m).forEach((el, i) => setTimeout(() => countUp(el, +el.dataset.count, { ms: 1100, format: (v) => fmt(Math.round(v)) }), 250 + i * 90));
}
// Ouvre le récap d'une saison terminée (aussi depuis le Panthéon) ; renvoie false si le joueur n'y a pas joué
export async function openRecap(w, n, rows, { next = false } = {}) {
  const d = recapData(w, n, rows);
  if (!d) return false;
  sfx.bonus(); if (d.best <= 3) { sfx.win(true); coinRain(120); } else coinRain(50);
  await modal({ title: '', html: recapHTML(w, n, d), cls: 'rc-modal', onOpen: animateRecap,
    buttons: [{ label: next ? `Découvrir la ${esc(S.seasonLabel(S.current()))} →` : 'Fermer', value: true, primary: true }] });
  return true;
}

export async function showWelcome(w, info, rows) {
  if (info && info.archive && await openRecap(w, info.from, rows, { next: true })) info = { ...info, shown: true };
  sfx.bonus(); coinRain(50);
  await modal({ title: `Bienvenue dans la ${esc(S.seasonLabel(S.current()))} !`, html: welcomeHTML(w, info), cls: 'ws-modal', buttons: [{ label: 'C\'est parti !', value: true, primary: true }] });
}

/* ------------------------------ Neige ------------------------------ */
const SNOW_KEY = 'chibouk_snow';
export const snowOn = () => { try { return localStorage.getItem(SNOW_KEY) !== '0'; } catch { return true; } };
let snowStop = null;
export function setSnow(on) { try { localStorage.setItem(SNOW_KEY, on ? '1' : '0'); } catch {} applyTheme(); }
// Habillage de la saison en cours (classe sur <body>) et neige qui tombe
export function applyTheme() {
  const th = S.current().theme;
  [...document.body.classList].filter((c) => c.startsWith('season-')).forEach((c) => document.body.classList.remove(c));
  if (th) document.body.classList.add('season-' + th);
  const want = th === 'winter' && snowOn() && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (want && !snowStop) snowStop = startSnow();
  if (!want && snowStop) { snowStop(); snowStop = null; }
}
function startSnow() {
  const cv = document.createElement('canvas');
  cv.className = 'snow-fx'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, raf = 0, last = 0;
  const N = window.innerWidth < 700 ? 28 : 55;
  const flakes = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.4, s: 0.15 + Math.random() * 0.35, d: Math.random() * Math.PI * 2 }));
  const size = () => { const dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  window.addEventListener('resize', size);
  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(235,245,255,.75)';
    for (const f of flakes) {
      f.y += (f.s * dt) / H * 0.9; f.d += dt * 0.0012; f.x += Math.sin(f.d) * 0.0004;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.beginPath(); ctx.arc(f.x * W, f.y * H, f.r, 0, Math.PI * 2); ctx.fill();
    }
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); cv.remove(); };
}
