/**
 * Fremdsprachige Kataloge: liest tools/sprachen/<kürzel>.txt, prüft und bettet sie in index.html ein.
 *   node tools/sprachen.mjs en      nur prüfen
 *   node tools/sprachen.mjs --embed alle prüfen und einbetten
 * Format je Zeile:  Kategorie | Wort, Wort, Wort     (ohne „|“: soziale Frage ohne Lösung)
 * Der Buchstabe ergibt sich aus dem Wortanfang (É zählt als E, im Türkischen bleiben Ç, İ, Ö, Ş, Ü eigene Buchstaben).
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Spielbare Buchstaben je Sprache; seltene fehlen, weil soziale Fragen aus dem ganzen Vorrat ziehen. */
export const LETTER_POOLS = {
  en: 'ABCDEFGHIKLMNOPRSTUVW',
  es: 'ABCDEFGHILMNOPRSTUV',
  fr: 'ABCDEFGHILMNOPRSTUV',
  it: 'ABCDEFGILMNOPRSTUV',
  tr: 'ABCÇDEFGHİKLMNOPRSŞTUVYZ',
};
const LIMITS = { category: 58, word: 26, minWords: 5, minCategories: 430 };

/** Anfangsbuchstabe, wie ihn das Spiel anzeigt. */
export function initialOf(word, lang) {
  const first = word.charAt(0).toLocaleUpperCase(lang);
  return lang === 'tr' ? first : first.normalize('NFD').charAt(0);
}

export function parseCatalog(text, lang) {
  return text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).map(line => {
    const [c, list] = line.split('|').map(part => part.trim());
    if (list === undefined) return { c };
    const words = list.split(',').map(w => w.trim()).filter(Boolean);
    return { c, words, s: Object.fromEntries(words.map(w => [initialOf(w, lang), w])) };
  });
}

/** Liste der Verstöße, leer = in Ordnung. */
export function findProblems(catalog, lang) {
  const problems = [];
  const seen = new Set();
  for (const { c, words } of catalog) {
    const key = c.toLocaleLowerCase(lang);
    if (seen.has(key)) problems.push(`doppelte Kategorie: ${c}`);
    seen.add(key);
    if (c.length > LIMITS.category) problems.push(`Kategorie zu lang (${c.length} > ${LIMITS.category}): ${c}`);
    if (!words) continue;
    if (words.length < LIMITS.minWords) problems.push(`nur ${words.length} Wörter: ${c}`);
    const letters = words.map(w => initialOf(w, lang));
    letters.filter((l, i) => letters.indexOf(l) !== i).forEach(l => problems.push(`zweimal ${l}: ${c}`));
    words.filter(w => !LETTER_POOLS[lang].includes(initialOf(w, lang))).forEach(w => problems.push(`Buchstabe nicht spielbar: ${c} → ${w}`));
    words.filter(w => w.length > LIMITS.word).forEach(w => problems.push(`Wort zu lang: ${c} → ${w}`));
  }
  if (catalog.length < LIMITS.minCategories) problems.push(`nur ${catalog.length} Kategorien, mindestens ${LIMITS.minCategories}`);
  return problems;
}

const DIR = fileURLToPath(new URL('./sprachen/', import.meta.url));
const INDEX = fileURLToPath(new URL('../index.html', import.meta.url));
const load = lang => parseCatalog(fs.readFileSync(`${DIR}${lang}.txt`, 'utf8'), lang);

function report(lang) {
  const catalog = load(lang), problems = findProblems(catalog, lang);
  const classics = catalog.filter(e => e.words);
  const words = classics.reduce((n, e) => n + e.words.length, 0);
  console.log(`${lang}: ${catalog.length} Kategorien, ${classics.length} mit Lösungen, ${words} Wörter (Ø ${(words / (classics.length || 1)).toFixed(1)}), ${problems.length} Probleme`);
  problems.forEach(p => console.log('  ' + p));
  return problems.length === 0;
}

function embed() {
  const langs = Object.keys(LETTER_POOLS);
  if (!langs.map(report).every(Boolean)) throw new Error('Nicht eingebettet: erst Probleme beheben.');
  const blocks = langs.map(lang => {
    const lines = load(lang).map(({ c, s }) => JSON.stringify(s ? { c, s } : { c }));
    return `  ${lang}: { letters:${JSON.stringify(LETTER_POOLS[lang])}, categories:[\n${lines.join(',\n')}\n  ]},`;
  });
  const html = fs.readFileSync(INDEX, 'utf8');
  const marked = /(\/\* SPRACHEN:START[^\n]*\n)[\s\S]*?(\/\* SPRACHEN:END \*\/)/;
  if (!marked.test(html)) throw new Error('Marken SPRACHEN:START/END fehlen in index.html');
  fs.writeFileSync(INDEX, html.replace(marked, (_, start, end) => `${start}const FOREIGN = {\n${blocks.join('\n')}\n};\n${end}`));
  console.log('eingebettet');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === '--embed') embed();
  else if (arg in LETTER_POOLS) process.exitCode = report(arg) ? 0 : 1;
  else console.log('Aufruf: node tools/sprachen.mjs <en|es|fr|it|tr> oder --embed');
}
