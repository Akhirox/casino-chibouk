// Régénère CHANGELOG.md à partir de js/changelog.js (même contenu que la page « Nouveautés » du site).
// Usage : node tools/genlog.mjs   (depuis la racine du projet)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'js/changelog.js'), 'utf8');
// on lit seulement le tableau CHANGELOG (le fichier importe ui.js, qui a besoin d'un navigateur)
const start = src.indexOf('export const CHANGELOG = [');
const end = src.indexOf('\n];\n', start);
if (start < 0 || end < 0) throw new Error('Tableau CHANGELOG introuvable dans js/changelog.js');
const list = new Function(`return ${src.slice(start + 'export const CHANGELOG = '.length, end + 3)};`)();

let md = '# Journal des versions — Casino Chibouk\n\nLe même contenu est visible sur le site, page « Nouveautés » (menu du pseudo ou bas de page).\n';
for (const c of list) {
  md += `\n## V${c.v} — ${c.title} (${c.date})\n`;
  for (const [title, items] of c.groups) md += `\n### ${title}\n\n${items.map((i) => `- ${i}`).join('\n')}\n`;
}
writeFileSync(join(root, 'CHANGELOG.md'), md);
console.log(`CHANGELOG.md : ${list.length} versions (dernière : V${list[0].v})`);
