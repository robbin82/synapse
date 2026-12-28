/**
 * Startet das Skript aus index.html mit DOM-Attrappe und simulierter Uhr.
 * SYNAPSE_HTML zeigt optional auf eine andere Fassung (z. B. einen alten Stand).
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const HTML_PATH = process.env.SYNAPSE_HTML || fileURLToPath(new URL('../index.html', import.meta.url));
const SCRIPT = fs.readFileSync(HTML_PATH, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];

function fakeElement() {
  const classes = new Set();
  const listeners = {};
  return {
    dataset: {}, style: {}, textContent: '', offsetWidth: 0,
    classList: {
      add: (...names) => names.forEach(n => classes.add(n)),
      remove: (...names) => names.forEach(n => classes.delete(n)),
      toggle: (name, force = !classes.has(name)) => (force ? classes.add(name) : classes.delete(name)),
      contains: name => classes.has(name),
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    fire: (type, event = {}) => listeners[type]({ stopPropagation() {}, ...event }),
    setAttribute() {}, getBoundingClientRect() {},
    querySelectorAll: () => [], querySelector: () => fakeElement(),
  };
}

function fakeClock() {
  let now = 0, lastId = 0;
  const pending = new Map();
  const nextDue = end => [...pending].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
  return {
    setTimeout: (fn, ms) => { pending.set(++lastId, { fn, at: now + ms }); return lastId; },
    clearTimeout: id => pending.delete(id),
    advance(ms) {
      const end = now + ms;
      for (let due = nextDue(end); due; due = nextDue(end)) {
        pending.delete(due[0]); now = due[1].at; due[1].fn();
      }
      now = end;
    },
  };
}

export function startApp({ stored = {}, language } = {}) {
  const elements = {};
  const el = id => (elements[id] ??= fakeElement());
  el('overlay').classList.add('hidden'); // wie im Markup
  const document = { getElementById: el, querySelectorAll: () => [], addEventListener() {}, visibilityState: 'visible', documentElement: {} };
  const storage = { ...stored };
  const localStorage = { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } };
  const clock = fakeClock();
  const optional = ['winnerOf', 'voteResult', 'lettersFor', 'drawCategory', 'FOREIGN', 'TEXTS', 'changeSetting', 'currentCatalog'];
  const exports = ['state', 'startGame', 'newRound', 'removePoint', 'CATEGORIES', 'LETTERS',
    ...optional.map(n => `${n}: typeof ${n} === "undefined" ? undefined : ${n}`)].join(',');
  const api = new Function('document', 'navigator', 'location', 'localStorage', 'setTimeout', 'clearTimeout',
    `${SCRIPT}\nreturn {${exports}};`)(document, { language }, { protocol: 'file:' }, localStorage, clock.setTimeout, clock.clearTimeout);
  const tap = p => el(`field${p}`).fire('pointerdown');
  const vote = (p, accepts) => el(`${accepts ? 'voteYes' : 'voteNo'}${p}`).fire('click');
  return { ...api, el, storage, advance: clock.advance, tap, vote };
}

/** Spiel bis zum sichtbaren Buchstaben der ersten Runde. */
export function startOpenRound(options = {}) {
  const app = startApp(options);
  app.state.timerOn = Boolean(options.timerOn);
  app.startGame();
  app.newRound();
  app.advance(3000);
  return app;
}

/** Zu zweit: Spieler p drückt, spricht aus und der andere stimmt ab. */
export function answer(app, p, accepted = true) {
  app.tap(p);
  app.advance(3000);
  app.vote(3 - p, accepted);
}
