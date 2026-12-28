import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './spiel-attrappe.mjs';
import { initialOf, parseCatalog, findProblems, LETTER_POOLS } from '../tools/sprachen.mjs';

const settings = values => ({ stored: { 'synapse.settings': JSON.stringify(values) } });
const LANGS = Object.keys(LETTER_POOLS);

test('Anfangsbuchstabe: Akzente zählen als Grundbuchstabe, Türkisch behält seine eigenen', () => {
  assert.deepEqual([initialOf('école', 'fr'), initialOf('África', 'es')], ['E', 'A']);
  assert.deepEqual([initialOf('incir', 'tr'), initialOf('ıspanak', 'tr'), initialOf('çay', 'tr'), initialOf('şeker', 'tr')], ['İ', 'I', 'Ç', 'Ş']);
});

test('Katalogzeilen: mit Lösungen, ohne Lösungen, Kommentar', () => {
  assert.deepEqual(parseCatalog('# Kommentar\na city | Amsterdam, Berlin\nan excuse\n', 'en'),
    [{ c: 'a city', words: ['Amsterdam', 'Berlin'], s: { A: 'Amsterdam', B: 'Berlin' } }, { c: 'an excuse' }]);
});

test('Prüfung meldet doppelte Buchstaben, doppelte Kategorien und nicht spielbare Buchstaben', () => {
  const problems = findProblems(parseCatalog('a city | Amsterdam, Athens, Berlin, Cairo, Xian\nA city', 'en'), 'en').join('\n');
  for (const expected of ['zweimal A', 'doppelte Kategorie', 'nicht spielbar']) assert.match(problems, new RegExp(expected));
});

test('jede Sprache hat alle Texte mit denselben Platzhaltern', () => {
  const { TEXTS } = startApp();
  assert.deepEqual(Object.keys(TEXTS), ['de', ...LANGS]);
  const holders = value => [...String(value).matchAll(/\{\w\}/g)].map(m => m[0]).sort();
  for (const [lang, texts] of Object.entries(TEXTS)) {
    assert.deepEqual(Object.keys(texts), Object.keys(TEXTS.de), lang);
    for (const key of Object.keys(texts)) {
      assert.ok(texts[key].length, `${lang}.${key} ist leer`);
      assert.deepEqual(holders(texts[key]), holders(TEXTS.de[key]), `${lang}.${key}`);
    }
    assert.deepEqual([texts.colors.length, texts.sides.length], [4, 2]);
  }
});

test('erste Sprache kommt vom Gerät, unbekannte fallen auf Deutsch zurück, die Wahl bleibt gemerkt', () => {
  assert.equal(startApp({ language: 'fr-CA' }).state.lang, 'fr');
  assert.equal(startApp({ language: 'nl-NL' }).state.lang, 'de');
  assert.equal(startApp({ language: 'fr-FR', ...settings({ lang: 'tr' }) }).state.lang, 'tr');
  const app = startApp();
  app.changeSetting('lang', 'es');
  assert.equal(JSON.parse(app.storage['synapse.settings']).lang, 'es');
});

for (const lang of LANGS) {
  test(`${lang}: eingebetteter Katalog ist in Ordnung und wird gespielt`, () => {
    const app = startApp(settings({ lang, players: 4 }));
    const { categories, letters } = app.currentCatalog();
    assert.notEqual(categories, app.CATEGORIES);
    const asParsed = categories.map(({ c, s }) => (s ? { c, s, words: Object.values(s) } : { c }));
    assert.deepEqual(findProblems(asParsed, lang), []);
    for (const { s } of categories) for (const [letter, word] of Object.entries(s ?? {})) assert.equal(initialOf(word, lang), letter);
    app.startGame();
    for (let i = 0; i < 300; i++) {
      app.newRound();
      const { curCat, curLetter } = app.state;
      assert.ok(letters.includes(curLetter) && (!curCat.s || curCat.s[curLetter]), `${curCat.c} mit ${curLetter}`);
    }
  });
}

test('gespielte Fragen werden je Sprache gemerkt', () => {
  const app = startApp();
  app.startGame(); app.newRound();
  app.changeSetting('lang', 'it'); app.startGame(); app.newRound();
  assert.equal(JSON.parse(app.storage['synapse.seen']).length, 1);
  assert.equal(JSON.parse(app.storage['synapse.seen.it']).length, 1);
});
