/** Reine Funktionen rund um den Fragenkatalog: lesen, prüfen, schreiben. Kein Netz, keine Dateien. */

export const LETTERS = 'ABCDEFGHIKLMNOPRSTUVWZ'.split('');
const BLOCK = /const CATEGORIES = \[[\s\S]*?\n\];/;
const UMLAUTS = { Ä: 'A', Ö: 'O', Ü: 'U' };

export function startsWithLetter(word, letter) {
  if (typeof word !== 'string') return false;
  const first = word.trim().charAt(0).toUpperCase();
  return (UMLAUTS[first] || first) === letter;
}

/** Ein Wort, keine Erklärung: Modelle schreiben gelegentlich Begründungen in das Feld („X? Nein — B: Y“). */
const MAX_WORD_LENGTH = 40;
const looksLikeWord = word => word.trim().length <= MAX_WORD_LENGTH && !/[—(){}:;]|\bnein\b/i.test(word);

/** Katalog aus index.html als Daten: [{ c, s? }]. Der Block ist eigener, eingecheckter Code. */
export function parseCatalog(html) {
  const block = html.match(BLOCK);
  if (!block) throw new Error('CATEGORIES-Block nicht gefunden');
  return new Function(`${block[0]}\nreturn CATEGORIES;`)();
}

export function renderCatalog(entries) {
  const line = ({ c, s }) => {
    if (!s) return `  {c:${JSON.stringify(c)}},`;
    const words = LETTERS.filter(l => s[l]).map(l => `${l}:${JSON.stringify(s[l])}`);
    return `  {c:${JSON.stringify(c)},s:{${words.join(',')}}},`;
  };
  return `const CATEGORIES = [\n${entries.map(line).join('\n')}\n];`;
}

export function embedCatalog(html, block) {
  if (!BLOCK.test(html)) throw new Error('CATEGORIES-Block nicht gefunden');
  return html.replace(BLOCK, () => block);
}

/** Nur echte Wörter behalten, die mit ihrem Buchstaben beginnen. */
export function keepValidWords(raw) {
  return Object.fromEntries(LETTERS
    .filter(l => startsWithLetter(raw?.[l], l) && looksLikeWord(raw[l]))
    .map(l => [l, raw[l].trim()]));
}

/** Nur Wörter behalten, die JEDES Prüfurteil ausdrücklich mit true bestätigt. */
export function keepConfirmed(words, verdicts) {
  return Object.fromEntries(Object.entries(words).filter(([l]) => verdicts.every(v => v?.[l] === true)));
}

/** Von Hand gesperrte Wörter entfernen (tools/gesperrt.json: { Kategorie: [Wort, …] }). */
export function withoutBlocked(category, words, blocked) {
  const blockedWords = new Set(blocked[category] ?? []);
  return Object.fromEntries(Object.entries(words).filter(([, word]) => !blockedWords.has(word)));
}

/* ---------- Geschlossene Listen: hier entscheidet nie ein Modell ---------- */
const germanNames = (options, dates) => dates.map(d => new Intl.DateTimeFormat('de-DE', { ...options, timeZone: 'UTC' }).format(d));
const utcDays = (count, toDate) => Array.from({ length: count }, (_, i) => toDate(i));

/** Quellen: Intl (Kalender) und de.wikipedia.org, abgerufen 28.12.2026. */
export const CLOSED_LISTS = {
  'ein Wochentag': germanNames({ weekday: 'long' }, utcDays(7, i => new Date(Date.UTC(2026, 0, 5 + i)))),
  'ein Monat': germanNames({ month: 'long' }, utcDays(12, i => new Date(Date.UTC(2026, i, 1)))),
  'eine Jahreszeit': ['Frühling', 'Sommer', 'Herbst', 'Winter'],
  'ein Bundesland': ['Niedersachsen', 'Bremen', 'Hamburg', 'Mecklenburg-Vorpommern', 'Sachsen-Anhalt', 'Sachsen', 'Brandenburg', 'Berlin',
    'Thüringen', 'Hessen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Bayern', 'Baden-Württemberg', 'Saarland', 'Schleswig-Holstein'],
  'ein Sternzeichen': ['Widder', 'Stier', 'Zwillinge', 'Krebs', 'Löwe', 'Jungfrau', 'Waage', 'Skorpion', 'Schütze', 'Steinbock', 'Wassermann', 'Fische'],
  'ein Kontinent': ['Asien', 'Afrika', 'Nordamerika', 'Südamerika', 'Antarktika', 'Europa', 'Australien', 'Ozeanien'],
  'ein Planet': ['Merkur', 'Venus', 'Erde', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptun'],
  'ein Land in Südamerika': ['Argentinien', 'Bolivien', 'Brasilien', 'Chile', 'Ecuador', 'Guyana', 'Kolumbien', 'Paraguay', 'Peru', 'Suriname', 'Uruguay', 'Venezuela'],
  'ein Land in Nordamerika': ['Kanada', 'Mexiko', 'Vereinigte Staaten', 'Belize', 'Costa Rica', 'El Salvador', 'Guatemala', 'Honduras', 'Nicaragua',
    'Panama', 'Antigua und Barbuda', 'Bahamas', 'Barbados', 'Dominica', 'Dominikanische Republik', 'Grenada', 'Haiti', 'Jamaika', 'Kuba',
    'St. Kitts und Nevis', 'St. Lucia', 'St. Vincent und die Grenadinen', 'Trinidad und Tobago'],
};

export function closedSolutions(category) {
  const list = CLOSED_LISTS[category];
  if (!list) return null;
  return keepValidWords(Object.fromEntries(LETTERS.map(l => [l, list.find(word => startsWithLetter(word, l))])));
}
