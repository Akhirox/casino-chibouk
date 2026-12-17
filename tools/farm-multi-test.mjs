// Test de l'amélioration multi-niveaux de la ferme : `node tools/farm-multi-test.mjs`
// Le prix de N niveaux d'un coup doit être égal à N améliorations successives accélérées une par une.
import * as F from '../js/farm-core.js';
import assert from 'node:assert/strict';

const now = 1.7e12;
// une ferme avec un peu de tout : vitesse de construction, prestiges (prix ×1,3ⁿ), Ascension
function farm(pr = 0, spd = 0) {
  const f = F.newFarm(now);
  f.pr = pr; f.spd = spd;
  return f;
}
// N améliorations normales, chacune terminée tout de suite au tarif d'accélération (comme le bouton « Terminer maintenant »)
function oneByOne(f, i, n) {
  let paid = 0;
  for (let k = 0; k < n; k++) {
    const x = F.tile(f, i), cost = F.costOf(f, x.t, x.l + 1);
    assert.equal(F.upgrade(f, i, now), null);
    const q = f.q.find((y) => y.i === i);
    const rush = F.rushCost(q.end - now, q.c, q.end - q.start);
    q.end = now;
    F.tick(f, now);
    paid += cost + rush;
  }
  return paid;
}

let cases = 0;
for (const [pr, spd] of [[0, 0], [2, 0.15], [5, 0.6]]) {
  for (const i of [24, 17, 31]) {
    const x0 = F.tile(farm(pr, spd), i);
    const room = F.maxLevel(farm(pr, spd), x0.t) - x0.l;
    for (const n of [1, 2, 5, 10, room]) {
      if (n > room) continue;
      const a = farm(pr, spd), b = farm(pr, spd);
      const quote = F.upgradeQuote(a, i, n);
      const res = F.upgradeMulti(a, i, n);
      assert.ok(!res.err, res.err);
      assert.equal(res.total, quote.total);
      assert.equal(res.total, res.build + res.rush);
      const paid = oneByOne(b, i, n);
      assert.equal(res.total, paid, `prix (pr ${pr}, case ${i}, ${n} niveaux)`);
      assert.deepEqual(F.tile(a, i), F.tile(b, i), 'même bâtiment à la fin (niveau et prix payé)');
      assert.equal(a.q.length, 0, 'aucun chantier en attente');
      cases++;
    }
  }
}

// « max abordable » : le plus de niveaux possible sans dépasser l'argent disponible
{
  const f = farm(), one = F.upgradeQuote(f, 24, 1).total, three = F.upgradeQuote(f, 24, 3).total, four = F.upgradeQuote(f, 24, 4).total;
  assert.equal(F.upgradeQuote(f, 24, 'max', three).n, 3);
  assert.equal(F.upgradeQuote(f, 24, 'max', four - 1).n, 3);
  assert.equal(F.upgradeQuote(f, 24, 'max', one - 1).err, 'Pas assez de Brundles');
  assert.equal(F.upgradeQuote(f, 24, 'max').to, F.maxLevel(f, 'F'));
  // pas assez pour n niveaux : refusé, rien ne change
  assert.equal(F.upgradeMulti(f, 24, 5, three).err, 'Pas assez de Brundles');
  assert.equal(F.tile(f, 24).l, 1);
  // plus de niveaux que le maximum : ramené au maximum
  assert.equal(F.upgradeQuote(f, 24, 99).to, F.maxLevel(f, 'F'));
  // bâtiment déjà en travaux ou bâtisseurs occupés : mêmes refus qu'une amélioration normale
  F.upgrade(f, 24, now);
  assert.equal(F.upgradeQuote(f, 24, 2).err, 'Déjà en travaux');
  assert.equal(F.upgradeQuote(f, 17, 2).err, 'Tous tes bâtisseurs sont occupés');
}
console.log(`OK : ${cases} cas comparés à des améliorations accélérées une par une, et le « max abordable ».`);
