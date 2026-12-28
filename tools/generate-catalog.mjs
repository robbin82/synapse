#!/usr/bin/env node
/**
 * SYNAPSE Katalog-Generator — das lokale Modell (Ollama) schlägt Lösungen vor und prüft sie in getrennten Durchgängen.
 * Ins Spiel kommt nur, was beide Prüfungen bestätigen und nicht in gesperrt.json steht; geschlossene Listen (Monate, Bundesländer …) stehen fest in katalog.mjs.
 *
 *   node tools/generate-catalog.mjs            # alle Klassiker prüfen und Lücken füllen → tools/catalog.generated.js
 *   node tools/generate-catalog.mjs --embed    # zusätzlich in index.html einbetten
 *   node tools/generate-catalog.mjs --gen 30   # zusätzlich je 30 neue Klassiker und soziale Fragen erfinden
 *   node tools/generate-catalog.mjs --limit 3  # Probelauf → tools/catalog.preview.js, lässt den Katalog unberührt
 *   node tools/generate-catalog.mjs --fresh    # Cache geprüfter Kategorien ignorieren
 *
 * Geprüfte Kategorien liegen in tools/.verified-cache.json, ein abgebrochener Lauf macht dort weiter.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { LETTERS, parseCatalog, renderCatalog, embedCatalog, keepValidWords, keepConfirmed, closedSolutions, withoutBlocked } from './katalog.mjs';

const inTools = name => fileURLToPath(new URL(name, import.meta.url));
const HTML = inTools('../index.html');
const BLOCKED = JSON.parse(fs.readFileSync(inTools('gesperrt.json'), 'utf8')); // Durchsicht von Hand
const CACHE = inTools('.verified-cache.json');
const MODEL = 'lokaleki'; // fester Name am Mac; welches Modell dahintersteckt, entscheidet der Mac
const OLLAMA = 'http://localhost:11434/api/generate';
const MAX_RETRIES = 2;
const FILL_ROUNDS = 2;
const MIN_SOLUTIONS = 4; // darunter ist eine Kategorie nicht spielbar

const { values: args } = parseArgs({ options: {
  gen: { type: 'string', default: '0' }, limit: { type: 'string', default: '0' },
  fresh: { type: 'boolean', default: false }, embed: { type: 'boolean', default: false },
} });
const [GEN_COUNT, LIMIT] = [Number(args.gen), Number(args.limit)];
if (!Number.isInteger(GEN_COUNT) || !Number.isInteger(LIMIT)) throw new Error('--gen und --limit brauchen ganze Zahlen');
if (args.embed && LIMIT) throw new Error('--embed und --limit schließen sich aus: ein Probelauf darf den Katalog nicht ersetzen');

async function askModel(prompt, temperature) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(OLLAMA, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, prompt, stream: false, format: 'json', think: false, options: { temperature } }),
      });
      if (!response.ok) throw new Error(`Ollama antwortet ${response.status}: ${await response.text()}`);
      return JSON.parse((await response.json()).response);
    } catch (error) {
      if (attempt === MAX_RETRIES) throw error;
      console.warn(`  Versuch ${attempt + 1} fehlgeschlagen: ${error.message}`);
    }
  }
}

const proposeWords = (category, letters, rejected) => askModel(
  `Wortspiel wie Stadt-Land-Fluss. Kategorie: „${category}“. Nenne für jeden dieser Anfangsbuchstaben genau ein Beispiel, das eindeutig zur Kategorie gehört und mit diesem Buchstaben beginnt: ${letters.join(' ')}. ` +
  `Nur real existierende, allgemein bekannte Begriffe in korrekter deutscher Schreibweise, nichts erfinden, keine selbst gebauten Zusammensetzungen. ` +
  (rejected.length ? `Diese waren falsch: ${rejected.join(', ')}. ` : '') +
  `Fällt dir kein sicheres Beispiel ein, setze null. Antworte nur als JSON {"A":"…","B":null}.`, 0.3);

const verdictFormat = words => `Antworte nur als JSON mit genau diesen Schlüsseln, Werte true oder false: ${Object.keys(words).join(', ')}.`;
async function verifyWords(category, words) {
  if (!Object.keys(words).length) return {};
  const reversed = Object.fromEntries(Object.entries(words).reverse());
  const verdicts = [
    await askModel(`Du bist strenger Schiedsrichter bei Stadt-Land-Fluss. Kategorie: „${category}“. Ist das Wort wirklich ein richtiges, reales Beispiel dafür, das deutsche Mitspieler sofort gelten lassen, in korrekter deutscher Schreibweise? Im Zweifel false. Wörter: ${JSON.stringify(words)}. ${verdictFormat(words)}`, 0),
    await askModel(`Einige dieser Antworten sind falsch, erfunden, falsch geschrieben oder passen nicht zur Frage. Frage: „Nenne ${category}.“ Antworten: ${JSON.stringify(reversed)}. Bewerte jede einzeln: true nur, wenn das Ding existiert UND die Frage genau trifft. ${verdictFormat(reversed)}`, 0),
  ];
  return keepConfirmed(words, verdicts);
}

async function solutionsFor(category, existing) {
  const closed = closedSolutions(category);
  if (closed) return closed;
  let candidates = withoutBlocked(category, keepValidWords(existing), BLOCKED);
  let confirmed = await verifyWords(category, candidates);
  const rejected = (BLOCKED[category] ?? []).concat(Object.values(candidates).filter(w => !Object.values(confirmed).includes(w)));
  for (let round = 0; round < FILL_ROUNDS; round++) {
    const missing = LETTERS.filter(l => !confirmed[l]);
    if (!missing.length) break;
    const proposed = keepValidWords(await proposeWords(category, missing, rejected));
    candidates = Object.fromEntries(Object.entries(proposed).filter(([l, w]) => missing.includes(l) && !rejected.includes(w)));
    const accepted = await verifyWords(category, candidates);
    rejected.push(...Object.entries(candidates).filter(([l]) => !accepted[l]).map(([, w]) => w));
    confirmed = { ...confirmed, ...accepted };
  }
  return confirmed;
}

async function inventCategories(kind, count, known) {
  const style = kind === 'classic'
    ? 'objektiv lösbare Kategorien wie bei Stadt-Land-Fluss (z. B. „eine Stadt“, „ein Tier“)'
    : 'witzige oder soziale Partyfragen ohne feste Lösung (z. B. „eine Ausrede, um zu spät zu kommen“)';
  const answer = await askModel(`Deutsches Party-Wortspiel. Erfinde ${count} neue ${style}. Beginn klein mit „ein/eine/einen/etwas“ (Akkusativ, passend zu „Nenne …“), Substantive groß. Nicht verwenden: ${known.join('; ')}. Antworte nur als JSON {"categories":["…"]}.`, 0.9);
  const lowerKnown = new Set(known.map(c => c.toLowerCase()));
  return [...new Set(answer.categories)].filter(c => typeof c === 'string' && !lowerKnown.has(c.toLowerCase())).slice(0, count);
}

async function main() {
  const html = fs.readFileSync(HTML, 'utf8');
  let entries = parseCatalog(html);
  if (GEN_COUNT) {
    const known = entries.map(e => e.c);
    const classic = await inventCategories('classic', GEN_COUNT, known);
    const social = await inventCategories('social', GEN_COUNT, [...known, ...classic]);
    entries = [...entries, ...classic.map(c => ({ c, s: {} })), ...social.map(c => ({ c }))];
  }
  if (LIMIT) entries = entries.filter(e => e.s).slice(0, LIMIT);

  const cache = !args.fresh && fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  const classics = entries.filter(e => e.s);
  for (const [index, entry] of classics.entries()) {
    if (!cache[entry.c]) {
      cache[entry.c] = await solutionsFor(entry.c, entry.s);
      fs.writeFileSync(CACHE, JSON.stringify(cache));
      console.log(`${index + 1}/${classics.length}  ${Object.keys(cache[entry.c]).length}/${LETTERS.length}  ${entry.c}`);
    }
    entry.s = withoutBlocked(entry.c, keepValidWords(cache[entry.c]), BLOCKED);
  }

  const isPlayable = e => !e.s || closedSolutions(e.c) !== null || Object.keys(e.s).length >= MIN_SOLUTIONS;
  const dropped = entries.filter(e => !isPlayable(e));
  if (dropped.length) console.warn(`Nicht spielbar, entfernt: ${dropped.map(e => e.c).join('; ')}`);
  const block = renderCatalog(entries.filter(isPlayable));
  const out = inTools(LIMIT ? 'catalog.preview.js' : 'catalog.generated.js');
  fs.writeFileSync(out, `${block}\n`);
  if (args.embed) fs.writeFileSync(HTML, embedCatalog(fs.readFileSync(HTML, 'utf8'), block));
  console.log(`Fertig: ${out}${args.embed ? ' und index.html' : ''}`);
}

await main();
