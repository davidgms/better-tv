// Offline unit tests for web/data.js helpers: node tests/data.mjs  (loads the built preview; builds it if missing)
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'out/webos');
if (!existsSync(join(OUT, 'data.js'))) execFileSync('python3', [join(ROOT, 'webos/build.py'), '--preview'], { cwd: ROOT, stdio: 'ignore' });

// A fresh page-like context; prefs is the 'btv.prefs' content.
function load(prefs = {}, language = 'en-US') {
  const store = { 'btv.prefs': JSON.stringify(prefs) };
  const ctx = {
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    XMLHttpRequest: function () { this.open = this.send = this.setRequestHeader = this.abort = () => {}; },   // never answers
    navigator: { language, userAgent: 'node' },
    document: { addEventListener() {}, getElementById: () => null, createElement: () => ({ style: {}, getContext: () => null }), body: {}, documentElement: {} },
    console, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, Date, Math, JSON, Intl,
    addEventListener() {}, location: { search: '', href: '' }, __store: store,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['config.js', 'coins.js', 'i18n.js', 'strings.js', 'tv.js', 'zones.js', 'data.js'])
    vm.runInContext(readFileSync(join(OUT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}

let failed = 0, n = 0;
function test(name, fn) {
  n++;
  try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message); }
}
function eq(a, b, what = '') { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); }

const c = load();
const run = (code, ctx = c) => vm.runInContext(code, ctx);

test('data.js loads with stubs', () => { eq(typeof c.Data, 'object'); eq(typeof c.Prefs, 'object'); });
test('plain strips accents and case', () => {
  eq(run(`plain('São Paulo')`), 'sao paulo');
  eq(run(`plain('Atlético-PR')`), 'atletico-pr');
  eq(run(`plain(null)`), '');
});
test('Prefs defaults', () => {
  eq(run(`Prefs.light()`), false);
  eq(run(`Prefs.cards()`), 3);
  eq(run(`Prefs.saverAfter()`), 5);
  eq(run(`Prefs.sportsLoad()`), null);
});
test('Prefs clamps and validates', () => {
  const p = load({ cards: 99, saverAfter: 7, saver: 'bogus', sportsLoad: 'x', theme: 'light' });
  eq(run(`Prefs.cards()`, p), 6);
  eq(run(`Prefs.saverAfter()`, p), 5);
  eq(run(`Prefs.saver()`, p), 'photos');
  eq(run(`Prefs.sportsLoad()`, p), null);
  eq(run(`Prefs.light()`, p), true);
});
test('Prefs.set persists and bumps version', () => {
  const p = load();
  run(`Prefs.set('cards', 4)`, p);
  eq(run(`Prefs.cards()`, p), 4);
  eq(run(`Prefs.version`, p), 1);
  eq(JSON.parse(p.__store['btv.prefs']).cards, 4);
});
test('favorite teams: set, isFav, unset', () => {
  const p = load();
  eq(run(`Prefs.isFav('football', 'Palmeiras')`, p), true, 'default');
  run(`Prefs.setFav('football', 'São Paulo', true, '', '1')`, p);
  eq(run(`Prefs.isFav('football', 'sao paulo')`, p), true);
  run(`Prefs.setFav('football', 'São Paulo', false)`, p);
  eq(run(`Prefs.isFav('football', 'São Paulo')`, p), false);
});
test('service off list', () => {
  const p = load();
  run(`Prefs.setServiceOff('netflix', true); Prefs.setServiceOff('max', true); Prefs.setServiceOff('netflix', false)`, p);
  eq([run(`Prefs.serviceOff('netflix')`, p), run(`Prefs.serviceOff('max')`, p)], [false, true]);
});
test('reminders keep only future games', () => {
  const p = load();
  run(`Prefs.setReminder({id: 'a', at: Date.now() + 1e6, text: 't'}, true)`, p);
  run(`Prefs.set('reminders', Prefs.reminders().concat([{id: 'old', at: 1, text: 'x'}]))`, p);
  eq(run(`Prefs.reminders().map(function (r) { return r.id })`, p), ['a']);
  eq(run(`Prefs.reminded('a')`, p), true);
});
test('coins: on by default, off one by one', () => {
  const p = load();
  run(`Prefs.setCoin(1, false)`, p);
  eq([0, 1, 2].map(i => run(`Prefs.coin(${i})`, p)), [true, false, true]);
});
test('Data.change sign', () => {
  eq(run(`Data.change(2.5)`).replace(/[−-]/, '-'), '+2.5%');
  eq(run(`Data.change(-1.25)`).charAt(0) === '+', false);
  eq(run(`Data.change(NaN)`), '');
});
test('Data.gb', () => eq(run(`Data.gb(1073741824 * 2)`), '2.0 GB'));
test('Data.condition and symbol by weather code', () => {
  eq(run(`Data.symbol(0, true)`), 'sunny');
  eq(run(`Data.symbol(0, false)`), 'clear_night');
  eq(run(`Data.symbol(3, true)`), 'cloud');
  eq(run(`Data.symbol(96, true)`), 'thunderstorm');
  eq(run(`Data.symbol(61, true)`), 'rainy');
  eq(run(`Data.condition(-1, true)`), '');
  eq(run(`Data.condition(3, true)`), 'Cloudy');
});
test('Data.coinName', () => eq(run(`[0, 1, 2, 3].map(Data.coinName)`), ['Bitcoin', 'Ethereum', 'Solana', 'Dollar']));
test('Data.image builds a TMDB url', () => {
  eq(run(`Data.image('/x.jpg', 'w342')`), 'https://image.tmdb.org/t/p/w342/x.jpg');
  eq(run(`Data.image('')`) === 'https://image.tmdb.org/t/p/w1280', false);
});
test('Data.staleness is empty while fresh', () => eq(run(`Data.staleness(Date.now(), 60000)`), ''));
test('Data.catalog lists leagues', () => {
  if (!run(`Data.catalog.length`)) throw new Error('empty catalog');
});

console.log(failed ? `${failed} of ${n} FAILED` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
