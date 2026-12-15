// RTP du Lac gelé : calcul exact pour chaque niveau et chaque nombre de pas avant d'encaisser,
// puis vérification par simulation Monte Carlo du tirage réel (lakeDraw). La simulation est bruitée
// pour les gros multiplicateurs (événements rares) : c'est le RTP exact qui fait foi.
// Usage (depuis la racine du projet) : node tools/lake-rtp.mjs [parties simulées par cas]
import { LAKE_LEVELS, LAKE_STEPS, lakeMult, lakeRTP, lakeSurvival, lakeDraw } from '../js/games/lake-math.js';

const N = +process.argv[2] || 200_000;
const pct = (x) => (x * 100).toFixed(3).replace('.', ',') + ' %';
const rand = (n) => Math.floor(Math.random() * n);

for (const [key, L] of Object.entries(LAKE_LEVELS)) {
  console.log(`\n${L.name} (${key}) — craque : ${L.crack.join(', ')} %`);
  console.log('pas'.padStart(4), 'chance de réussite'.padStart(19), 'multi'.padStart(10), 'RTP exact'.padStart(11), 'RTP simulé'.padStart(11));
  let minR = 1, maxR = 0;
  for (let k = 1; k <= LAKE_STEPS; k++) {
    const r = lakeRTP(key, k);
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    // simulation avec la mise de 1 000 (paiement arrondi au Brundle inférieur, comme dans le jeu)
    let paid = 0, won = 0;
    const m = lakeMult(key, k);
    for (let i = 0; i < N; i++) {
      paid += 1000;
      const at = lakeDraw(key, rand);
      if (at === 0 || at > k) won += Math.floor(1000 * m);
    }
    console.log(String(k).padStart(4), pct(lakeSurvival(key, k)).padStart(19), ('×' + m.toFixed(2).replace('.', ',')).padStart(10), pct(r).padStart(11), pct(won / paid).padStart(11));
  }
  console.log(`  → RTP exact entre ${pct(minR)} et ${pct(maxR)}`);
}
