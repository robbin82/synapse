import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LETTERS, CLOSED_LISTS, startsWithLetter, parseCatalog, renderCatalog, embedCatalog, keepValidWords, keepConfirmed, closedSolutions, withoutBlocked } from '../tools/katalog.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const catalog = parseCatalog(html);

test('Regression: Lösungswörter werden nicht als Kategorien eingelesen', () => {
  const parsed = parseCatalog('const CATEGORIES = [\n  {c:"eine Sprache",s:{A:"Albanisch"}},\n  {c:"eine Ausrede"},\n];');
  assert.deepEqual(parsed, [{ c: 'eine Sprache', s: { A: 'Albanisch' } }, { c: 'eine Ausrede' }]);
});

test('Lesen und Schreiben ergeben wieder denselben Katalog, auch mit $ im Text', () => {
  const entries = [{ c: 'etwas für 5 $& mehr', s: { A: 'Apfel', Z: 'Zange' } }, { c: 'ein "Zitat"' }];
  assert.deepEqual(parseCatalog(embedCatalog(html, renderCatalog(entries))), entries);
});

test('Anfangsbuchstabe: Umlaute zählen zum Grundbuchstaben', () => {
  assert.equal(startsWithLetter('Österreich', 'O'), true);
  assert.equal(startsWithLetter('Zebra', 'W'), false);
  assert.equal(startsWithLetter(null, 'A'), false);
  assert.deepEqual(keepValidWords({ A: ' Affe ', B: 'Zebra', C: null }), { A: 'Affe' });
});

test('Regression: Modellgeschwätz ist keine Lösung, ein Titel mit Satzzeichen schon', () => {
  assert.deepEqual(keepValidWords({ B: 'Brandenburger Tor? Nein — B: Brahmaputra', G: 'Gimme! Gimme! Gimme!' }), { G: 'Gimme! Gimme! Gimme!' });
});

test('gesperrte Wörter gelten nur für ihre Kategorie', () => {
  const blocked = { 'ein Tier mit Streifen': ['Leopard'] };
  assert.deepEqual(withoutBlocked('ein Tier mit Streifen', { L: 'Leopard', Z: 'Zebra' }, blocked), { Z: 'Zebra' });
  assert.deepEqual(withoutBlocked('ein Raubtier', { L: 'Leopard' }, blocked), { L: 'Leopard' });
});

test('eingebetteter Katalog enthält nichts Gesperrtes', () => {
  const blocked = JSON.parse(fs.readFileSync(new URL('../tools/gesperrt.json', import.meta.url), 'utf8'));
  for (const { c, s } of catalog.filter(e => e.s)) assert.deepEqual(withoutBlocked(c, s, blocked), s, c);
});

test('nur einstimmig bestätigte Wörter bleiben', () => {
  assert.deepEqual(keepConfirmed({ A: 'a', B: 'b', C: 'c' }, [{ A: true, B: true, C: 'true' }, { A: true, B: false, C: true }]), { A: 'a' });
});

test('Kalender-Listen sind vollständig und deutsch', () => {
  assert.deepEqual(CLOSED_LISTS['ein Wochentag'], ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']);
  assert.equal(CLOSED_LISTS['ein Monat'].join(), 'Januar,Februar,März,April,Mai,Juni,Juli,August,September,Oktober,November,Dezember');
});

/* ---------- Eingebetteter Katalog ---------- */
test('geschlossene Kategorien stimmen exakt mit der Referenz überein', () => {
  for (const category of Object.keys(CLOSED_LISTS)) {
    assert.deepEqual(catalog.find(e => e.c === category)?.s, closedSolutions(category), category);
  }
});

test('Katalog: keine Doppelten, jedes Wort passt zum Buchstaben, jeder Klassiker ist spielbar', () => {
  assert.equal(new Set(catalog.map(e => e.c.toLowerCase())).size, catalog.length);
  for (const { c, s } of catalog.filter(e => e.s)) {
    const words = Object.entries(s);
    assert.ok(words.length >= 4, `${c}: zu wenige Lösungen`);
    for (const [letter, word] of words) assert.ok(LETTERS.includes(letter) && startsWithLetter(word, letter), `${c}: ${letter} → ${word}`);
  }
});
