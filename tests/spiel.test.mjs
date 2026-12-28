import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, startOpenRound } from './spiel-attrappe.mjs';

/* ---------- Regressionen ---------- */
test('Ziel im Menü gesenkt: der Führende gewinnt, nicht immer Links', () => {
  const app = startOpenRound();
  Object.assign(app.state, { score1: 12, score2: 18, goal: 10 });
  app.el('closeSettings').fire('click');
  assert.match(app.el('winTitle').textContent, /^Rechts gewinnt/);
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
  app.advance(app.state.seconds * 1000);
  assert.equal(app.state.round, 2);
});

test('Punkt kurz vor Timer-Ablauf: trotzdem volle 2 s bis zur nächsten Frage', () => {
  const app = startOpenRound({ timerOn: true });
  app.advance(app.state.seconds * 1000 - 100);
  app.addPoint(1);
  app.advance(1900);
  assert.equal(app.state.round, 1);
  app.advance(100);
  assert.equal(app.state.round, 2);
});

test('Mini-Schalter nach einem Punkt startet keinen zweiten Countdown', () => {
  const app = startOpenRound();
  app.addPoint(1);
  app.el('timerMini').fire('click');
  assert.equal(app.el('timerRing').classList.contains('hidden'), true);
});

test('Abbruch direkt nach dem Siegpunkt: der Sieg-Bildschirm springt nicht mehr auf', () => {
  const app = startOpenRound();
  app.state.score1 = app.state.goal - 1;
  app.addPoint(1);
  app.el('homeBtn').fire('click');
  app.advance(1000);
  assert.equal(app.el('start').classList.contains('hidden'), false);
});

test('Kategorien wiederholen sich erst, wenn alle dran waren', () => {
  const app = startApp();
  app.startGame();
  const seen = new Set();
  for (let i = 0; i < app.CATEGORIES.length; i++) { app.newRound(); seen.add(app.state.curCat.c); }
  assert.equal(seen.size, app.CATEGORIES.length);
});

/* ---------- Regeln ---------- */
test('ein Punkt pro Frage, Minus gibt die Runde wieder frei', () => {
  const app = startOpenRound();
  app.addPoint(1); app.addPoint(2);
  assert.deepEqual([app.state.score1, app.state.score2], [1, 0]);
  app.removePoint(1); app.addPoint(2);
  assert.deepEqual([app.state.score1, app.state.score2], [0, 1]);
});

test('kein Punkt, bevor der Buchstabe da ist', () => {
  const app = startApp();
  app.startGame(); app.newRound(); app.addPoint(1);
  assert.equal(app.state.score1, 0);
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

test('zu viert: alle Felder zeigen dieselbe Frage im selben Moment', () => {
  const app = startApp(TABLE);
  app.startGame(); app.newRound();
  app.advance(2999);
  for (const p of [1, 2, 3, 4]) {
    assert.equal(app.el(`category${p}`).textContent, app.el('category').textContent);
    assert.equal(app.el(`letter${p}`).classList.contains('hidden'), true);
  }
  app.advance(1);
  for (const p of [1, 2, 3, 4]) {
    assert.equal(app.el(`letter${p}`).textContent, app.state.curLetter);
    assert.equal(app.el(`letter${p}`).classList.contains('hidden'), false);
  }
});

function buzzedTable(player, players = 4) {
  const app = startApp({ stored: { 'synapse.settings': JSON.stringify({ players }) } });
  app.startGame(); app.newRound(); app.advance(3000);
  app.tap = p => app.el(`field${p}`).fire('pointerdown', { target: app.el(`face${p}`) });
  app.vote = (p, accepts) => app.el(`${accepts ? 'voteYes' : 'voteNo'}${p}`).fire('click');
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

test('Mehrheit ✓: Punkt und nach 2 s die nächste Frage', () => {
  const app = buzzedTable(1);
  app.advance(3000);
  app.vote(2, false); app.vote(3, true); app.vote(4, true);
  assert.deepEqual([app.state.score1, app.state.awardedTo], [6, 1]);
  app.advance(2000); assert.equal(app.state.round, 2);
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

test('Punktestand fällt nie unter 0; sind alle raus, kommt die nächste Frage', () => {
  const app = buzzedTable(2, 3);
  for (const p of [2, 3, 1]) {
    app.tap(p); app.advance(3000);
    [1, 2, 3].filter(v => v !== p).forEach(v => app.vote(v, false));
    if (p !== 1) app.advance(1000);
  }
  assert.deepEqual([app.state.score1, app.state.score2, app.state.score3], [4, 0, 0]);
  app.advance(1000);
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
  assert.match(app.el('winTitle').textContent, /^Lila gewinnt/);
});

test('Feld drehen: 90°-Schritte, volle Runde, wird gemerkt', () => {
  const app = startApp(TABLE);
  const turns = [1, 2, 3, 4].map(() => { app.el('turnBtn3').fire('click'); return app.state.turn3; });
  assert.deepEqual(turns, [90, 180, 270, 0]);
  app.el('turnBtn3').fire('click');
  assert.equal(JSON.parse(app.storage['synapse.settings']).turn3, 90);
});

/* ---------- Sitzposition, gemerkte Einstellungen ---------- */
test('gegenüber: beide Hälften zeigen dasselbe, Sieger heißt Blau oder Pink', () => {
  const app = startOpenRound({ stored: { 'synapse.settings': '{"seating":"facing"}' } });
  assert.equal(app.el('game').classList.contains('facing'), true);
  assert.equal(app.el('categoryMirror').textContent, app.el('category').textContent);
  assert.equal(app.el('letterMirror').textContent, app.state.curLetter);
  app.state.score2 = app.state.goal - 1;
  app.addPoint(2);
  assert.match(app.el('winTitle').textContent, /^Pink gewinnt/);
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
    const area = settings.players > 2 ? 'field' : 'pillar';
    const actions = [
      ...players.map(p => () => app.el(`${area}${p}`).fire('pointerdown', { target: app.el('x') })),
      ...players.flatMap(p => [click(`voteYes${p}`), click(`voteNo${p}`), () => app.removePoint(p)]),
      click('nextBtn'), click('solveBtn'), click('timerMini'),
      () => { click('openSettings')(); app.advance(random() * 9000); click('closeSettings')(); },
      ...[50, 400, 1000, 2500, 4000].map(ms => () => app.advance(ms)),
    ];
    const rare = [click('homeBtn'), click('rematchBtn')];
    app.startGame();
    for (let step = 0; step < 20000; step++) {
      (random() < 0.002 ? pick(rare) : pick(actions))();
      if (['idle', 'done'].includes(app.state.phase)) { app.advance(1000); app.startGame(); app.newRound(); }
      const scores = players.map(p => app.state[`score${p}`]);
      assert.ok(scores.every(s => Number.isInteger(s) && s >= 0 && s <= app.state.goal), `Schritt ${step}: ${scores}`);
      assert.ok(app.state.out.length <= settings.players);
      if (step % 50 === 0) {
        app.advance(12000); // ohne Zutun muss jede Zwischenphase enden
        assert.ok(['showing-letter', 'showing-cat', 'done'].includes(app.state.phase), `hängt in ${app.state.phase}`);
        if (app.state.phase === 'showing-letter') assert.equal(app.state.awardedTo, null, 'Auto-Weiter fehlt');
      }
    }
    assert.ok(app.state.round > 0);
  });
}
