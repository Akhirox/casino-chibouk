// Lac gelé — règles et maths (sans DOM, testable avec node)
// Le singe traverse le lac en 10 pas. À chaque pas, la glace peut craquer, et elle s'amincit :
// la chance de craquer augmente pas après pas. Multiplicateur après k pas = 0,99 / Π (1 − p_i),
// arrondi au centième inférieur comme la Tower → RTP 99 % quel que soit le moment où on encaisse.
import { randInt } from './slots-math.js';

export const LAKE_STEPS = 10;

// crack[i] = chance (en %) que la glace craque au pas i + 1
export const LAKE_LEVELS = {
  easy: { name: 'Facile', crack: [3, 5, 7, 9, 12, 15, 18, 22, 25, 29] },
  medium: { name: 'Moyen', crack: [8, 10, 14, 18, 23, 28, 34, 40, 46, 52] },
  hard: { name: 'Difficile', crack: [15, 18, 23, 29, 35, 41, 48, 56, 64, 72] },
  extreme: { name: 'Extrême', crack: [25, 28, 34, 40, 46, 53, 61, 69, 78, 86] },
};

// Chance (entre 0 et 1) que la glace craque au pas n (1 à 10)
export function lakeCrackChance(level, n) {
  const p = LAKE_LEVELS[level].crack[n - 1];
  return p === undefined ? 0 : p / 100;
}

// Probabilité d'avoir franchi les k premiers pas sans tomber à l'eau
export function lakeSurvival(level, k) {
  let s = 1;
  for (let i = 1; i <= Math.min(k, LAKE_STEPS); i++) s *= 1 - lakeCrackChance(level, i);
  return s;
}

// Multiplicateur encaissé après k pas réussis (arrondi au centième inférieur)
export function lakeMult(level, k) {
  if (k <= 0) return 1;
  return Math.floor((0.99 / lakeSurvival(level, k)) * 100) / 100;
}

// RTP exact si on encaisse toujours après k pas (arrondi du multiplicateur compris)
export function lakeRTP(level, k) {
  return lakeSurvival(level, k) * lakeMult(level, k);
}

// Tirage de la partie dès la mise : pas où la glace craque (1 à 10), ou 0 si le singe peut traverser tout le lac.
// Un tirage indépendant par pas, avec la même source aléatoire que les autres jeux.
export function lakeDraw(level, rnd = randInt) {
  const crack = LAKE_LEVELS[level].crack;
  for (let i = 0; i < LAKE_STEPS; i++) if (rnd(100) < crack[i]) return i + 1;
  return 0;
}
