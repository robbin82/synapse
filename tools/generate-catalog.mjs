#!/usr/bin/env node
/**
 * SYNAPSE Katalog-Generator — lokales Qwen (Ollama) erstellt Kategorien + Lösungen.
 *
 * Ausgabe: tools/catalog.generated.js  (ein `const CATEGORIES = [...]`-Block).
 * Diesen Block bettet man dann in index.html ein (zwischen den CATALOG-Markern).
 *
 * Datenformat pro Eintrag:
 *   { c:"eine Stadt", s:{A:"Aachen", B:"Berlin", ...} }   // s vorhanden = lösbar (Klassiker)
 *   { c:"eine Ausrede, um zu spät zu kommen" }            // kein s = witzig/sozial, kein Lösungs-Button
 *
 * Aufruf:
 *   node tools/generate-catalog.mjs                 # bestehende Kategorien + Qwen-Lösungen (+ etwas Neues)
 *   node tools/generate-catalog.mjs --gen 0         # keine neuen Kategorien generieren, nur Lösungen
 *   node tools/generate-catalog.mjs --gen 40        # zusätzlich 40 classic + 40 social von Qwen erfinden
 *   node tools/generate-catalog.mjs --fresh         # Lösungs-Cache ignorieren (alles neu holen)
 *
 * Der Fortschritt wird in tools/.solutions-cache.json zwischengespeichert → Re-Run macht dort weiter.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR   = path.dirname(fileURLToPath(import.meta.url));
const ROOT  = path.resolve(DIR, '..');
const HTML  = path.join(ROOT, 'index.html');
const OUT   = path.join(DIR, 'catalog.generated.js');
const CACHE = path.join(DIR, '.solutions-cache.json');

const MODEL   = 'qwen3.6:35b-mlx';
const OLLAMA  = 'http://localhost:11434/api/generate';
const LETTERS = 'ABCDEFGHIKLMNOPRSTUVWZ'.split('');

const args = process.argv.slice(2);
const argVal = (name, def) => { const i = args.indexOf(name); return i >= 0 && args[i+1] ? args[i+1] : def; };
const GEN_N = parseInt(argVal('--gen', '30'), 10);   // neue Kategorien je Sorte von Qwen
const LIMIT = parseInt(argVal('--limit', '0'), 10);  // >0: nur so viele Klassiker verarbeiten (Test)
const FRESH = args.includes('--fresh');

/* ---------- Ollama ---------- */
async function ollama(prompt, { temp = 0.5, retries = 2 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(OLLAMA, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL, prompt, stream: false, format: 'json',
          think: false, options: { temperature: temp },
        }),
      });
      const j = await r.json();
      return JSON.parse(j.response);
    } catch (e) {
      if (attempt === retries) throw e;
      await new Promise(res => setTimeout(res, 800));
    }
  }
}

/* ---------- Buchstaben-Validierung ---------- */
const UML = { 'Ä': 'A', 'Ö': 'O', 'Ü': 'U' };
function firstLetterOk(word, letter) {
  if (!word || typeof word !== 'string') return false;
  let c = word.trim().charAt(0).toUpperCase();
  c = UML[c] || c;
  return c === letter;
}

/* ---------- Bestehende Kategorien aus index.html parsen ---------- */
function parseExisting() {
  const html = fs.readFileSync(HTML, 'utf8');
  const m = html.match(/const CATEGORIES = \[([\s\S]*?)\n\];/);
  if (!m) throw new Error('CATEGORIES-Block in index.html nicht gefunden');
  const body = m[1];
  const classic = [], social = [];
  let mode = 'classic'; // vor dem ersten Kommentar sind es Klassiker
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    const cmt = line.match(/^\/\*(.*)\*\/$/);
    if (cmt) {
      const t = cmt[1].toLowerCase();
      if (t.includes('sozial') || t.includes('witzig')) mode = 'social';
      else if (t.includes('klassiker')) mode = 'classic';
      continue;
    }
    // Strings der Zeile einsammeln (Zeilen enthalten mehrere "..." Einträge)
    const strs = line.match(/"((?:[^"\\]|\\.)*)"/g);
    if (strs) for (const s of strs) {
      const val = JSON.parse(s);
      (mode === 'classic' ? classic : social).push(val);
    }
  }
  return { classic: dedupe(classic), social: dedupe(social) };
}
const dedupe = arr => [...new Set(arr)];
const shuffle = arr => { const a = arr.slice(); for (let i = a.length-1; i>0; i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };

/* ---------- Qwen erfindet neue Kategorien ---------- */
async function genCategories(kind, count, seeds) {
  if (count <= 0) return [];
  const seedSample = shuffle(seeds).slice(0, 18).map(s => `"${s}"`).join(', ');
  const desc = kind === 'classic'
    ? 'objektiv lösbare Kategorien wie bei Stadt-Land-Fluss — Dinge, zu denen man ein konkretes Wort mit einem bestimmten Anfangsbuchstaben nennen kann (z.B. eine Stadt, ein Tier, ein Beruf, ein Getränk)'
    : 'witzige, kreative oder soziale Partyfragen OHNE feste Lösung (z.B. "eine Ausrede, um zu spät zu kommen", "etwas, das immer verloren geht")';
  const out = [];
  const batches = Math.ceil(count / 20);
  for (let b = 0; b < batches; b++) {
    const n = Math.min(20, count - out.length);
    const prompt = `Wir bauen ein deutsches Party-Wortspiel. Erzeuge ${n} NEUE ${desc}. Gleicher Stil, kleingeschrieben beginnend mit "ein/eine/etwas ...", wie diese Beispiele: ${seedSample}. Vermeide exakt diese Beispiele und Dubletten. Antworte NUR als JSON der Form {"categories":["...","..."]}.`;
    try {
      const res = await ollama(prompt, { temp: 0.9 });
      const arr = Array.isArray(res) ? res : (res.categories || res.items || res.list || []);
      for (const c of arr) if (typeof c === 'string' && c.trim()) out.push(c.trim().toLowerCase());
      process.stdout.write(`  [${kind}] Batch ${b+1}/${batches}: +${arr.length}\n`);
    } catch (e) {
      process.stdout.write(`  [${kind}] Batch ${b+1} Fehler: ${e.message}\n`);
    }
  }
  return dedupe(out);
}

/* ---------- Qwen erzeugt Lösungen für eine Klassiker-Kategorie ---------- */
async function solutionsFor(cat) {
  const prompt = `Party-Wortspiel wie Stadt-Land-Fluss. Kategorie: "${cat}". Gib für JEDEN dieser Anfangsbuchstaben genau EIN Beispiel, das eindeutig zur Kategorie passt und mit genau diesem Buchstaben beginnt: ${LETTERS.join(' ')}. Regeln: nur real existierende, allgemein bekannte deutsche Begriffe; erfinde nichts; keine englischen Namen wenn ein deutscher existiert. Wenn dir für einen Buchstaben kein passendes, bekanntes Beispiel einfällt, setze den Wert auf null (nicht raten). Antworte NUR als JSON-Objekt {"A":"...","B":"..."}.`;
  let raw = {};
  try { raw = await ollama(prompt, { temp: 0.35 }); } catch { raw = {}; }
  const s = {};
  let ok = 0;
  for (const L of LETTERS) {
    const w = raw[L];
    if (firstLetterOk(w, L)) { s[L] = String(w).trim(); ok++; }
    else s[L] = null;
  }
  return { s, ok };
}

/* ---------- Main ---------- */
(async () => {
  console.log(`Modell: ${MODEL} · Buchstaben: ${LETTERS.length}\n`);
  const existing = parseExisting();
  console.log(`Bestehend: ${existing.classic.length} Klassiker, ${existing.social.length} witzig/sozial`);

  // 1) Qwen erfindet zusätzliche Kategorien
  let newClassic = [], newSocial = [];
  if (GEN_N > 0) {
    console.log(`\nQwen erstellt neue Kategorien (${GEN_N} je Sorte) …`);
    newClassic = await genCategories('classic', GEN_N, existing.classic);
    newSocial  = await genCategories('social',  GEN_N, existing.social);
  }

  let classic = dedupe([...existing.classic, ...newClassic]);
  let social  = dedupe([...existing.social,  ...newSocial]).filter(c => !classic.includes(c));
  if (LIMIT > 0) { classic = classic.slice(0, LIMIT); social = social.slice(0, LIMIT); console.log(`\n[TEST] auf je ${LIMIT} begrenzt`); }
  console.log(`\nGesamt: ${classic.length} Klassiker (→ Lösungen), ${social.length} witzig/sozial`);

  // 2) Lösungen für alle Klassiker (mit Resume-Cache)
  const cache = (!FRESH && fs.existsSync(CACHE)) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
  let done = 0;
  const t0 = Date.now();
  for (const cat of classic) {
    done++;
    if (cache[cat]) continue;
    const { s, ok } = await solutionsFor(cat);
    cache[cat] = s;
    fs.writeFileSync(CACHE, JSON.stringify(cache));
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    process.stdout.write(`  ${done}/${classic.length}  ${ok}/${LETTERS.length} ok  "${cat}"  [${secs}s]\n`);
  }

  // 3) CATEGORIES-Array bauen (Klassiker gemischt mit sozial durchmischt für Abwechslung)
  const entries = [
    ...classic.map(c => ({ c, s: cache[c] })),
    ...social.map(c => ({ c })),
  ];
  const mixed = shuffle(entries);

  // 4) als kompakten JS-Block schreiben
  const lines = mixed.map(e => {
    if (e.s) {
      const sol = LETTERS.map(L => `${L}:${JSON.stringify(e.s[L])}`).join(',');
      return `  {c:${JSON.stringify(e.c)},s:{${sol}}},`;
    }
    return `  {c:${JSON.stringify(e.c)}},`;
  });
  const block = `const CATEGORIES = [\n${lines.join('\n')}\n];`;
  fs.writeFileSync(OUT, block + '\n');

  const solvable = mixed.filter(e => e.s).length;
  console.log(`\nFertig → ${OUT}`);
  console.log(`${mixed.length} Kategorien gesamt, davon ${solvable} mit Lösungen.`);
  console.log(`Einbetten: CATEGORIES-Block in index.html durch den Inhalt von catalog.generated.js ersetzen.`);
})();
