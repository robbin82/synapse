import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, startOpenRound, answer } from './spiel-attrappe.mjs';

/* ---------- Regressionen ---------- */
test('Ziel im Menü gesenkt: der Führende gewinnt, nicht immer Spieler 1', () => {
  const app = startOpenRound();
  Object.assign(app.state, { score1: 12, score2: 18, goal: 10 });
  app.el('closeSettings').fire('click');
  assert.equal(app.el('category').textContent, 'Pink gewinnt!');
});

test('Auto-Timer steht, solange das Menü offen ist', () => {
  const app = startOpenRound({ timerOn: true });
  app.el('openSettings').fire('click');
  app.advance(60000);
  assert.equal(app.state.round, 1);
});

test('Auto-Timer im Menü ausgeschaltet: die Runde springt nicht mehr weiter', () => {
  const app = startOpenRound({ timerOn: true });
  app.el('openSettings').fire('click');
  app.el('timerToggleLive').fire('change', { target: { checked: false } });
  app.el('closeSettings').fire('click');
  app.advance(60000);
  assert.equal(app.state.round, 1);
});

test('Auto-Timer im Menü eingeschaltet: gilt schon für die laufende Runde', () => {
  const app = startOpenRound();
  app.el('openSettings').fire('click');
  app.el('timerToggleLive').fire('change', { target: { checked: true } });
  app.el('closeSettings').fire('click');
  app.advance((app.state.seconds + 3) * 1000); // bei Klassikern steht vorher 3 s die Lösung
  assert.equal(app.state.round, 2);
});

test('Drücken kurz vor Timer-Ablauf: trotzdem volle Zeit und 2 s bis zur nächsten Frage', () => {
  const app = startOpenRound({ timerOn: true });
  app.advance(app.state.seconds * 1000 - 100);
  answer(app, 1);
  app.advance(1900);
  assert.equal(app.state.round, 1);
  app.advance(100);
  assert.equal(app.state.round, 2);
});


test('Abbruch direkt nach dem Siegpunkt: „Neue Runde“ taucht nicht im nächsten Spiel auf', () => {
  const app = startOpenRound();
  app.state.score1 = app.state.goal - 1;
  answer(app, 1);
  app.el('homeBtn').fire('click'); app.startGame(); app.newRound();
  app.advance(1600);
  assert.equal(app.el('nextBtn').disabled, true);
});

test('Kategorien wiederholen sich erst, wenn alle dran waren', () => {
  const app = startApp();
  app.startGame();
  const seen = new Set();
  for (let i = 0; i < app.CATEGORIES.length; i++) { app.newRound(); seen.add(app.state.curCat.c); }
  assert.equal(seen.size, app.CATEGORIES.length);
});

/* ---------- Regeln ---------- */
test('ein Punkt pro Frage, Abziehen gibt die Runde wieder frei', () => {
  const app = startOpenRound();
  answer(app, 1); answer(app, 2);
  assert.deepEqual([app.state.score1, app.state.score2], [1, 0]);
  app.removePoint(1); answer(app, 2);
  assert.deepEqual([app.state.score1, app.state.score2], [0, 1]);
});

test('kein Buzzern, bevor der Buchstabe da ist', () => {
  const app = startApp();
  app.startGame(); app.newRound(); app.tap(1);
  assert.deepEqual([app.state.phase, app.state.buzzer], ['showing-cat', null]);
});

/* ---------- Zu zweit: gleicher Ablauf wie zu dritt und zu viert ---------- */
for (const seating of ['side', 'facing']) {
  test(`zu zweit (${seating}): drücken, 3 s aussprechen, der andere entscheidet`, () => {
    const app = startOpenRound({ stored: { 'synapse.settings': JSON.stringify({ seating }) } });
    app.tap(1); app.tap(2);
    assert.deepEqual([app.state.phase, app.state.buzzer], ['speaking', 1]);
    app.advance(3000); app.vote(1, true);
    assert.equal(app.state.phase, 'voting', 'über das eigene Wort stimmt man nicht ab');
    app.vote(2, true);
    assert.deepEqual([app.state.score1, app.state.awardedTo], [1, 1]);
    app.advance(600000); assert.equal(app.state.round, 1, 'wartet auf „Weiter“');
    app.el('nextBtn').fire('click'); assert.equal(app.state.round, 2);
  });
}

test('zu zweit abgelehnt: Minuspunkt und grau, der andere darf noch, danach kommt die Lösung', () => {
  const app = startOpenRound();
  app.state.score1 = 5;
  answer(app, 1, false); app.advance(1000);
  assert.deepEqual([app.state.score1, app.state.out, app.state.phase], [4, [1], 'showing-letter']);
  app.tap(1); assert.equal(app.state.phase, 'showing-letter');
  answer(app, 2, false); app.advance(1000);
  assert.equal(app.state.phase, 'solution');
});

test('winnerOf: Gleichstand über dem Ziel entscheidet der nächste Punkt', () => {
  const { winnerOf } = startApp();
  assert.equal(winnerOf([9, 3], 10), null);
  assert.equal(winnerOf([10, 9], 10), 1);
  assert.equal(winnerOf([12, 12], 10), null);
  assert.equal(winnerOf([12, 13], 10), 2);
  assert.equal(winnerOf([3, 9, 10, 10], 10), null);
  assert.equal(winnerOf([3, 9, 11, 10], 10), 3);
});

test('Klassiker ziehen nur Buchstaben mit Lösung, soziale Fragen alle', () => {
  const { lettersFor, LETTERS } = startApp();
  assert.deepEqual(lettersFor({ c: 'x', s: { A: 'Affe', B: null, C: 'Chamäleon' } }), ['A', 'C']);
  assert.deepEqual(lettersFor({ c: 'x' }), LETTERS);
});

test('nach einem vollen Durchgang kommt die letzte Kategorie nicht sofort wieder', () => {
  const app = startApp();
  for (let i = 0; i < app.CATEGORIES.length; i++) app.newRound();
  const last = app.state.curCat;
  app.newRound();
  assert.notEqual(app.state.curCat, last);
});

/* ---------- 3–4 Spieler ---------- */
const TABLE = { stored: { 'synapse.settings': '{"players":4}' } };

test('zu viert: beide Hälften zeigen dieselbe Frage im selben Moment', () => {
  const app = startApp(TABLE);
  app.startGame(); app.newRound();
  const letters = () => ['letter', 'letterMirror'].map(id => app.el(id));
  assert.ok(app.el('category').textContent);
  assert.equal(app.el('categoryMirror').textContent, app.el('category').textContent);
  app.advance(2999);
  assert.ok(letters().every(el => el.classList.contains('hidden')));
  app.advance(1);
  assert.ok(letters().every(el => !el.classList.contains('hidden') && el.textContent === app.state.curLetter));
});

function buzzedTable(player, players = 4) {
  const app = startApp({ stored: { 'synapse.settings': JSON.stringify({ players }) } });
  app.startGame(); app.newRound(); app.advance(3000);
  app.state.score1 = 5;
  app.tap(player);
  return app;
}

test('Drücken hält das Spiel an: nur dieses Feld ist dran, abgestimmt wird erst nach 3 s', () => {
  const app = buzzedTable(1);
  app.tap(2); app.vote(2, false);
  assert.deepEqual([app.state.buzzer, app.state.phase, app.state.votes], [1, 'speaking', {}]);
  app.advance(2999); assert.equal(app.state.phase, 'speaking');
  app.advance(1); assert.equal(app.state.phase, 'voting');
});

test('Mehrheit ✓: Punkt, danach wartet das Spiel auf „Weiter“', () => {
  const app = buzzedTable(1);
  app.advance(3000);
  app.vote(2, false); app.vote(3, true); app.vote(4, true);
  assert.deepEqual([app.state.score1, app.state.awardedTo], [6, 1]);
  app.advance(600000); assert.equal(app.state.round, 1, 'Zeit zum Quatschen');
  assert.match(app.el('nextBtn').innerHTML, /<span>Weiter<\/span><span class="next-mirror"[^>]*>Weiter</);
  app.el('nextBtn').fire('click'); assert.equal(app.state.round, 2);
});

test('mit Auto-Timer geht es zu viert von allein weiter', () => {
  const app = buzzedTable(1);
  app.state.timerOn = true;
  app.advance(3000); app.vote(2, true); app.vote(3, true);
  app.advance(2000); assert.equal(app.state.round, 2);
});

function crowned(app) {
  return [1, 2, 3, 4].filter(p => app.el(`field${p}`).classList.contains('champion'));
}

test('Sieg zu viert: Krone auf dem Buzzer, „Neue Runde“ behält sie, bis jemand anders gewinnt', () => {
  const app = buzzedTable(1);
  app.state.score1 = app.state.goal - 1;
  app.advance(3000); app.vote(2, true); app.vote(3, true);
  assert.deepEqual([app.state.phase, crowned(app), app.el('game').classList.contains('finished')], ['done', [1], true]);
  assert.equal(app.el('categoryMirror').textContent, 'Blau gewinnt!');
  assert.equal(app.el('nextBtn').disabled, true, 'kein versehentliches Weiterdrücken');
  app.advance(1500); app.el('nextBtn').fire('click');
  assert.deepEqual([app.state.phase, app.state.score1, crowned(app), app.el('game').classList.contains('finished')], ['idle', 0, [1], false]);
  app.newRound(); app.advance(3000);
  app.state.score3 = app.state.goal - 1;
  app.tap(3); app.advance(3000); app.vote(1, true); app.vote(2, true);
  assert.deepEqual(crowned(app), [3]);
  app.el('homeBtn').fire('click'); app.el('startBtn').fire('click');
  assert.deepEqual(crowned(app), [], 'neues Spiel vom Startbildschirm beginnt ohne Krone');
});

test('Sieg zu zweit: gleiche Krone auf dem Buzzer, bleibt bei „Neue Runde“', () => {
  const app = startOpenRound();
  app.state.score2 = app.state.goal - 1;
  answer(app, 2); app.advance(1500);
  assert.equal(app.state.phase, 'done');
  app.el('nextBtn').fire('click');
  assert.deepEqual([app.state.phase, app.state.score2, crowned(app)], ['idle', 0, [2]]);
});

test('Mehrheit ✗: Minuspunkt, raus für diese Frage, die anderen spielen weiter', () => {
  const app = buzzedTable(1);
  app.advance(3000);
  app.vote(2, false); app.vote(2, false);
  assert.equal(app.state.phase, 'voting', 'doppelte Stimme zählt nicht');
  app.vote(3, false);
  app.tap(4); assert.equal(app.state.phase, 'rejected', 'späte Stimme löst kein „Ich hab\'s!“ aus');
  app.advance(1000);
  assert.deepEqual([app.state.score1, app.state.out, app.state.phase, app.state.round], [4, [1], 'showing-letter', 1]);
  app.tap(1); assert.equal(app.state.phase, 'showing-letter');
  app.tap(2); assert.deepEqual([app.state.phase, app.state.buzzer], ['speaking', 2]);
});

test('Punktestand fällt nie unter 0; sind alle raus, kommt nach „Weiter“ die nächste Frage', () => {
  const app = buzzedTable(2, 3);
  for (const p of [2, 3, 1]) {
    app.tap(p); app.advance(3000);
    [1, 2, 3].filter(v => v !== p).forEach(v => app.vote(v, false));
    if (p !== 1) app.advance(1000);
  }
  assert.deepEqual([app.state.score1, app.state.score2, app.state.score3], [4, 0, 0]);
  app.advance(60000); assert.deepEqual([app.state.phase, app.state.round], ['solution', 1]);
  app.el('nextBtn').fire('click');
  assert.deepEqual([app.state.round, app.state.out], [2, []]);
});

test('Klänge: Zonk nur bei Ablehnung, Bing nur bei Punkt, bei „Ton aus“ nichts', t => {
  const tones = [];
  const param = () => ({ setValueAtTime(v) { this.first ??= v; }, exponentialRampToValueAtTime() {} });
  const node = extra => ({ connect: target => target, start() {}, stop() {}, ...extra });
  globalThis.AudioContext = class {
    state = 'running'; currentTime = 0; destination = {};
    createOscillator() { const osc = node({ frequency: param() }); tones.push(osc); return osc; }
    createGain() { return node({ gain: param() }); }
  };
  t.after(() => { delete globalThis.AudioContext; });
  const typesAfter = (accepts, sound = true) => {
    const app = buzzedTable(1, 3);
    app.advance(3000);
    app.state.sound = sound;
    tones.length = 0;
    app.vote(2, accepts); app.vote(3, accepts);
    return new Set(tones.map(o => o.type).filter(Boolean));
  };
  assert.deepEqual(typesAfter(false), new Set(['sawtooth']));
  assert.deepEqual(typesAfter(true), new Set(['sine']));
  assert.deepEqual(typesAfter(true, false), new Set());
});

test('voteResult: Gleichstand gilt, sonst entscheidet die Mehrheit, sobald sie feststeht', () => {
  const { voteResult } = startApp(TABLE);
  assert.equal(voteResult([false], 2), null);
  assert.equal(voteResult([false, true], 2), true);
  assert.equal(voteResult([false, false], 2), false);
  assert.equal(voteResult([true], 3), null);
  assert.equal(voteResult([false, false], 3), false);
});

test('wer nicht abstimmt, stimmt zu: nach 5 s gilt das Wort', () => {
  const app = buzzedTable(4);
  app.advance(3000); app.vote(1, false); app.advance(5000);
  assert.equal(app.state.score4, 1);
});

test('Menü während Aussprache und Abstimmung hält beides an', () => {
  const app = buzzedTable(1);
  app.el('openSettings').fire('click'); app.advance(60000);
  assert.equal(app.state.phase, 'speaking');
  app.el('closeSettings').fire('click'); app.advance(3000);
  assert.equal(app.state.phase, 'voting');
  app.el('openSettings').fire('click'); app.advance(60000);
  assert.equal(app.state.phase, 'voting');
});

test('Spieler 4 gewinnt als Lila', () => {
  const app = buzzedTable(4);
  app.state.score4 = app.state.goal - 1;
  app.advance(3000); app.vote(1, true); app.vote(2, true);
  assert.equal(app.el('category').textContent, 'Lila gewinnt!');
});

test('gedrückter Buzzer leuchtet, nur bei diesem Spieler', () => {
  const app = buzzedTable(3);
  const lit = () => [1, 2, 3, 4].filter(p => app.el(`field${p}`).classList.contains('buzzer'));
  assert.deepEqual(lit(), [3]);
  app.advance(3000); assert.deepEqual(lit(), [3], 'auch während der Abstimmung');
  app.vote(1, true); app.vote(2, true); assert.deepEqual(lit(), []);
});

test('wer falsch liegt, ist grau bis zur nächsten Frage', () => {
  const app = buzzedTable(1);
  const grey = () => [1, 2, 3, 4].filter(p => app.el(`field${p}`).classList.contains('out'));
  app.advance(3000); app.vote(2, false); app.vote(3, false);
  assert.deepEqual(grey(), [1]);
  app.advance(1000); assert.deepEqual(grey(), [1], 'bleibt grau, während die anderen weiterspielen');
  app.newRound(); assert.deepEqual(grey(), []);
});

function openTable(category) {
  const app = startApp(TABLE);
  app.startGame(); app.newRound(); app.advance(2999);
  Object.assign(app.state, { curCat: category, curLetter: 'A' });
  app.advance(1);
  return app;
}

const nextLabel = app => (app.el('nextBtn').disabled ? null : app.el('nextBtn').innerHTML.match(/<span>(.*?)</)[1]);

test('drückt 5 s niemand: „Lösen“ erscheint, zeigt die Lösung und wird zu „Weiter“', () => {
  const app = openTable({ c: 'eine Stadt', s: { A: 'Aachen' } });
  app.advance(4999); assert.equal(nextLabel(app), null);
  app.advance(1); assert.equal(nextLabel(app), 'Lösen');
  app.advance(60000); assert.equal(app.state.phase, 'showing-letter', 'ohne Tippen kommt keine Lösung');
  app.el('nextBtn').fire('click');
  assert.deepEqual([app.state.phase, nextLabel(app)], ['solution', 'Weiter']);
  for (const id of ['solveAnswer', 'solveAnswerMirror']) {
    assert.deepEqual([app.el(id).textContent, app.el(id).classList.contains('hidden')], ['💡 Aachen', false]);
  }
  app.tap(2);
  assert.equal(app.state.phase, 'solution', 'Buzzer sind gesperrt');
  app.advance(60000); assert.equal(app.state.round, 1);
  app.el('nextBtn').fire('click'); assert.equal(app.state.round, 2);
});

test('auch wenn „Lösen“ schon da ist, kann man noch drücken und hat 3 s zum Aussprechen', () => {
  const app = openTable({ c: 'eine Stadt', s: { A: 'Aachen' } });
  app.advance(8000); app.tap(1);
  assert.deepEqual([app.state.phase, nextLabel(app)], ['speaking', null]);
  app.advance(2999); assert.equal(app.state.phase, 'speaking');
  app.advance(1); assert.equal(app.state.phase, 'voting');
});

test('Drücken kurz vor Ablauf: „Lösen“ taucht nicht mitten in der Abstimmung auf', () => {
  const app = openTable({ c: 'eine Stadt', s: { A: 'Aachen' } });
  app.advance(4500); app.tap(1);
  app.advance(4000); assert.deepEqual([app.state.phase, nextLabel(app)], ['voting', null]);
  app.el('voteNo2').fire('click'); app.el('voteNo3').fire('click');
  app.advance(1000 + 4999); assert.equal(nextLabel(app), null, 'nach der Ablehnung wieder volle 5 s');
  app.advance(1); assert.equal(nextLabel(app), 'Lösen');
});

test('mit Auto-Timer kommt die Lösung nach der eingestellten Zeit von allein', () => {
  const app = startApp({ stored: { 'synapse.settings': '{"players":4,"timerOn":true,"seconds":8}' } });
  app.startGame(); app.newRound(); app.advance(2999);
  Object.assign(app.state, { curCat: { c: 'eine Stadt', s: { A: 'Aachen' } }, curLetter: 'A' });
  app.advance(1 + 8000); assert.equal(app.state.phase, 'solution');
  app.advance(3000); assert.equal(app.state.round, 2);
});

test('soziale Frage hat keine Lösung: bleibt offen, „Weiter“ ist sofort da', () => {
  const app = openTable({ c: 'eine Ausrede' });
  app.advance(60000);
  assert.deepEqual([app.state.phase, app.el('nextBtn').disabled], ['showing-letter', false]);
  app.el('nextBtn').fire('click'); assert.equal(app.state.round, 2);
});

test('Punkt im Menü abziehen startet den Auto-Timer nicht hinter dem Menü', () => {
  const app = buzzedTable(1);
  app.state.timerOn = true;
  app.advance(3000); app.vote(2, true); app.vote(3, true);
  app.el('openSettings').fire('click'); app.el('fix1').fire('click'); app.advance(60000);
  assert.deepEqual([app.state.score1, app.state.awardedTo, app.state.round], [5, null, 1]);
});

/* ---------- Sitzposition, gemerkte Einstellungen ---------- */
test('gegenüber: beide Hälften zeigen dasselbe, Sieger heißt Blau oder Pink', () => {
  const app = startOpenRound({ stored: { 'synapse.settings': '{"seating":"facing"}' } });
  assert.equal(app.el('game').classList.contains('facing'), true);
  assert.equal(app.el('categoryMirror').textContent, app.el('category').textContent);
  assert.equal(app.el('letterMirror').textContent, app.state.curLetter);
  app.state.score2 = app.state.goal - 1;
  answer(app, 2);
  assert.equal(app.el('categoryMirror').textContent, 'Pink gewinnt!');
});

test('Punkteziel: 5 bis 50 in Fünferschritten, wird gemerkt, bleibt in den Grenzen', () => {
  const app = startApp();
  app.el('goalUp').fire('click');
  assert.equal(JSON.parse(app.storage['synapse.settings']).goal, 25);
  for (let i = 0; i < 20; i++) app.el('goalUpLive').fire('click');
  assert.deepEqual([app.state.goal, app.el('goalUp').disabled], [50, true]);
  for (let i = 0; i < 20; i++) app.el('goalDown').fire('click');
  assert.deepEqual([app.state.goal, app.el('goalDownLive').disabled], [5, true]);
});

test('defekte oder fremde gespeicherte Werte fallen auf die Vorgaben zurück', () => {
  for (const raw of ['kaputt{', 'null', '{"goal":-5,"seconds":"x","seating":"kopfstand","timerOn":"ja"}']) {
    const { state } = startApp({ stored: { 'synapse.settings': raw } });
    assert.deepEqual([state.goal, state.seconds, state.seating, state.timerOn], [20, 10, 'side', false]);
  }
});

/* ---------- Zufallstest: wildes Tippen darf das Spiel nie hängen lassen ---------- */
function seededRandom(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

for (const settings of [{ players: 2 }, { players: 2, seating: 'facing', timerOn: true }, { players: 3 }, { players: 4, timerOn: true, seconds: 8 }]) {
  test(`Zufallstest ${JSON.stringify(settings)}`, () => {
    const app = startApp({ stored: { 'synapse.settings': JSON.stringify(settings) } });
    const random = seededRandom(42);
    const pick = list => list[Math.floor(random() * list.length)];
    const click = id => () => app.el(id).fire('click', { target: app.el(id) });
    const players = [1, 2, 3, 4].slice(0, settings.players);
    const actions = [
      ...players.map(p => () => app.tap(p)),
      ...players.flatMap(p => [click(`voteYes${p}`), click(`voteNo${p}`), () => app.removePoint(p)]),
      click('nextBtn'),
      () => { click('openSettings')(); app.advance(random() * 9000); click('closeSettings')(); },
      ...[50, 400, 1000, 2500, 4000].map(ms => () => app.advance(ms)),
    ];
    const rare = [click('homeBtn'), app.startGame];
    app.startGame();
    for (let step = 0; step < 20000; step++) {
      (random() < 0.002 ? pick(rare) : pick(actions))();
      if (['idle', 'done'].includes(app.state.phase)) { app.advance(1000); app.startGame(); app.newRound(); }
      const scores = players.map(p => app.state[`score${p}`]);
      assert.ok(scores.every(s => Number.isInteger(s) && s >= 0 && s <= app.state.goal), `Schritt ${step}: ${scores}`);
      assert.ok(app.state.out.length <= settings.players);
      if (step % 50 === 0) {
        const { round, timerOn } = app.state;
        app.advance(30000); // ohne Zutun muss jede Zwischenphase enden
        const { phase, awardedTo } = app.state;
        if (phase === 'done') continue;
        if (timerOn) { assert.ok(app.state.round > round, `Auto-Timer hängt in ${phase}`); continue; }
        if (phase === 'solution' || awardedTo !== null) {
          assert.equal(app.el('nextBtn').disabled, false, '„Weiter“ fehlt');
          app.el('nextBtn').fire('click');
          assert.equal(app.state.phase, 'showing-cat');
        } else assert.equal(phase, 'showing-letter');
      }
    }
    assert.ok(app.state.round > 0);
  });
}

test('Urheber: Rob O’Liva mit Website auf dem Startbildschirm, nirgends nexus-void', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /© 2026 Rob O’Liva · <a href="https:\/\/roboliva\.com" target="_blank" rel="noopener">RobOLiva\.com<\/a>/);
  assert.doesNotMatch(html, /nexus-void/);
});
