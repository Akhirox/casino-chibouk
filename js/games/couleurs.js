// Jetons de couleur partagés par Gelées et Billes du temple (V45).
// Chaque couleur a aussi son symbole : on reconnaît un jeton à sa forme, même sans bien distinguer les couleurs.
export const TOKENS = [null,
  { name: 'rouge', c: '#ff5a68', c2: '#a8102a', s: '#7a0618', sym: 'coeur' },
  { name: 'vert', c: '#5fe07a', c2: '#1d7a32', s: '#0f4a1c', sym: 'feuille' },
  { name: 'bleu', c: '#5cb4ff', c2: '#1747a8', s: '#0c2a6e', sym: 'goutte' },
  { name: 'jaune', c: '#ffe066', c2: '#c48a00', s: '#7a4f00', sym: 'soleil' },
  { name: 'violet', c: '#c18aff', c2: '#5a24a8', s: '#36106e', sym: 'etoile' },
  { name: 'ivoire', c: '#fbf6ea', c2: '#a99f84', s: '#5e5540', sym: 'lune' },
];

// symbole centré en (0, 0), taille R (rayon du jeton)
export function paintSymbol(x, k, R, col = TOKENS[k].s) {
  const s = R * 0.5;
  x.fillStyle = col; x.strokeStyle = col; x.lineJoin = 'round'; x.lineCap = 'round';
  x.beginPath();
  switch (TOKENS[k].sym) {
    case 'coeur':
      x.moveTo(0, s * 0.9);
      x.bezierCurveTo(-s * 1.25, s * 0.05, -s * 0.85, -s * 1.05, 0, -s * 0.4);
      x.bezierCurveTo(s * 0.85, -s * 1.05, s * 1.25, s * 0.05, 0, s * 0.9);
      x.fill(); break;
    case 'feuille':
      x.moveTo(-s * 0.85, s * 0.85); x.quadraticCurveTo(-s * 0.95, -s * 0.75, s * 0.9, -s * 0.9); x.quadraticCurveTo(s * 0.75, s * 0.95, -s * 0.85, s * 0.85); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = Math.max(0.8, R * 0.07); x.beginPath(); x.moveTo(-s * 0.6, s * 0.6); x.lineTo(s * 0.55, -s * 0.55); x.stroke(); break;
    case 'goutte':
      x.moveTo(0, -s * 1.05); x.bezierCurveTo(s * 0.35, -s * 0.45, s * 0.85, 0, s * 0.85, s * 0.35);
      x.arc(0, s * 0.35, s * 0.85, 0, Math.PI); x.bezierCurveTo(-s * 0.85, 0, -s * 0.35, -s * 0.45, 0, -s * 1.05); x.fill(); break;
    case 'soleil':
      x.arc(0, 0, s * 0.5, 0, Math.PI * 2); x.fill();
      x.lineWidth = Math.max(1, R * 0.11);
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; x.beginPath(); x.moveTo(Math.cos(a) * s * 0.75, Math.sin(a) * s * 0.75); x.lineTo(Math.cos(a) * s * 1.1, Math.sin(a) * s * 1.1); x.stroke(); }
      break;
    case 'etoile':
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? s * 0.45 : s * 1.05; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
      x.closePath(); x.fill(); break;
    case 'lune':
      x.arc(0, 0, s * 0.95, 0, Math.PI * 2); x.arc(s * 0.42, -s * 0.28, s * 0.78, 0, Math.PI * 2, true); x.fill('evenodd'); break;
  }
}
// bille ronde (Billes du temple, aperçus)
export function paintBall(x, k, R) {
  const T = TOKENS[k], g = x.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
  g.addColorStop(0, T.c); g.addColorStop(1, T.c2);
  x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fillStyle = g; x.fill();
  paintSymbol(x, k, R);
  x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(-R * 0.38, -R * 0.45, R * 0.3, R * 0.16, -0.6, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = Math.max(1, R * 0.08); x.beginPath(); x.arc(0, 0, R - x.lineWidth / 2, 0, Math.PI * 2); x.stroke();
}
