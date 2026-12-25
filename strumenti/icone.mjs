/* Rigenera icone.css con le sole icone usate dall'app.
   Uso:  npm i @phosphor-icons/core --prefix /tmp/ph && node strumenti/icone.mjs /tmp/ph
   Phosphor Icons, licenza MIT: https://phosphoricons.com */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(process.argv[2] || '/tmp/ph', 'node_modules/@phosphor-icons/core/assets');
const file = (name, w) => join(assets, w, `${name}${w === 'regular' ? '' : '-' + w}.svg`);
const src = [join(root, 'index.html'), ...readdirSync(join(root, 'js')).map(f => join(root, 'js', f))]
  .map(f => readFileSync(f, 'utf8')).join('\n');

// Ogni parola tra apici o dopo «ic-» che corrisponde a un'icona Phosphor
const words = new Set([...src.matchAll(/\bic-([a-z0-9-]+)/g), ...src.matchAll(/['"`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"`]/g)].map(m => m[1]));
const explicit = new Set([...src.matchAll(/\bic-([a-z0-9-]+)\b(?!\$)/g), ...src.matchAll(/(?:_si\(|icon: ?|okIcon: ?|emptyState\()'([a-z0-9-]+)'/g)].map(m => m[1]));
const missing = [...explicit].filter(n => !existsSync(file(n.replace(/-fill$/, ''), 'bold')));
if (missing.length) { console.error('Icone inesistenti in Phosphor:', missing.join(', ')); process.exit(1); }

const uri = (name, w) => {
  const d = [...readFileSync(file(name, w), 'utf8').matchAll(/ d="([^"]+)"/g)].map(m => `<path d='${m[1]}'/>`).join('');
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E${d.replace(/</g, '%3C').replace(/>/g, '%3E')}%3C/svg%3E")`;
};
// Voci della barra in basso: linea regolare a riposo, piena quando la voce è attiva
const dock = [...src.match(/<nav class="bottom-nav"[\s\S]*?<\/nav>/)[0].matchAll(/\bic-([a-z0-9-]+)/g)].map(m => m[1]);

// Materie e traguardi stanno sempre in una tessera colorata: lì serve la versione piena
const base = readFileSync(join(root, 'js/01-base.js'), 'utf8');
const tiles = new Set([...base.matchAll(/icon:'([a-z-]+)'/g), ...base.matchAll(/^\s*\[['"].*'([a-z-]+)'\],$/gm)].map(m => m[1]));
// Parole del codice che sono anche nomi di icone
const notIcons = new Set(['circle', 'drop', 'empty', 'file', 'function', 'list', 'option', 'polygon', 'radio', 'resize', 'textbox', 'gauge-fill', 'timer-fill', 'placeholder', 'path', 'link', 'cursor', 'code', 'text', 'article', 'dot', 'note', 'column', 'columns']);

// Solo traguardo o materia: la versione in linea non serve
const rest = src.replace(base, '');
const uiNames = new Set([...rest.matchAll(/(?:\bic-|['"`])([a-z][a-z0-9-]*)/g)].map(m => m[1]));

const names = [...words].filter(n => explicit.has(n) || !notIcons.has(n)).filter(n => existsSync(file(n.replace(/-fill$/, ''), 'bold'))).sort();
const css = [`/* Icone Phosphor (MIT, © Phosphor Icons). File generato da strumenti/icone.mjs: non modificarlo a mano.
   Ogni icona è una maschera: prende il colore del testo che la contiene. */`,
  ...names.filter(n => !tiles.has(n) || uiNames.has(n)).map(n => `.ic-${n}{--i:${n.endsWith('-fill') ? uri(n.slice(0, -5), 'fill') : uri(n, 'bold')}}`),
  ...[...tiles].sort().map(n => `.tile .ic-${n}{--i:${uri(n, 'fill')}}`),
  ...dock.map(n => `.bnav-btn .ic-${n}{--i:${uri(n, 'regular')}}\n.bnav-btn.active .ic-${n}{--i:${uri(n, 'fill')}}`)].join('\n');
writeFileSync(join(root, 'icone.css'), css + '\n');
console.log(`${names.length} icone, ${(css.length / 1024).toFixed(0)} KB`);
