// Offline unit tests for web/data.js helpers: node tests/data.mjs  (loads the built preview; builds it if missing)
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'out/webos');
if (!existsSync(join(OUT, 'data.js'))) execFileSync('python3', [join(ROOT, 'webos/build.py'), '--preview'], { cwd: ROOT, stdio: 'ignore' });

// A fresh page-like context; prefs is the 'btv.prefs' content.
function load(prefs = {}, language = 'en-US', extra = {}) {
  const store = { 'btv.prefs': JSON.stringify(prefs), ...extra };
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

// A page whose XHRs are recorded: reqs[i] = {url, headers, answer(status, body)}; timers run at once, delays kept.
function net(prefs, extra) {
  const p = load(prefs, 'en-US', extra), reqs = [], delays = [];
  p.XMLHttpRequest = function () {
    const r = { headers: {} };
    this.open = (m, u) => { r.url = u; };
    this.setRequestHeader = (k, v) => { r.headers[k] = v; };
    this.send = () => { reqs.push(r); };
    r.answer = (status, body) => { this.readyState = 4; this.status = status; this.responseText = typeof body === 'string' ? body : JSON.stringify(body); this.onreadystatechange(); };
  };
  p.setTimeout = (f, ms) => { delays.push(ms); f(); return 0; };
  return { p, reqs, delays };
}
const sports2 = p => JSON.parse(p.__store['btv.sports2'] || 'null');
const champ = { sports: [{ leagues: [{ name: 'Champions League', events: [{ date: new Date(Date.now() + 86400000).toISOString().slice(0, 16) + 'Z', competitors: [{ homeAway: 'home', displayName: 'A' }, { homeAway: 'away', displayName: 'B' }] }] }] }] };

test('sports: a null event in one source does not block the rest', () => {
  const { p, reqs } = net({ leaguesOn: ['uefa.champions', 'gym.wag'], favTeams: [] });
  run(`Data.refresh()`, p);
  const espn = reqs.find(r => /scoreboard/.test(r.url)), gym = reqs.find(r => /meets\.json/.test(r.url));
  espn.answer(200, { sports: [{ leagues: [{ events: [null] }] }] });
  eq(sports2(p), null, 'still waiting for gym');
  gym.answer(200, []);
  const s = sports2(p);
  eq(Object.keys(s.failed), ['league:uefa.champions']);
  eq(typeof s.full, 'number');
});
test('sports: a failed source is retried alone and old games stay', () => {
  const pr = { leaguesOn: ['uefa.champions', 'gym.wag'], favTeams: [], quotes: false }, old = { t: Date.now() + 3600000, a: 'X', b: 'Y', kind: 'football', group: 'uefa.champions', league: 'L' };
  const stored = { at: Date.now() - 3 * 3600000 + 30 * 60000 - 1000, full: Date.now() - 3600000, failed: { 'league:uefa.champions': true }, games: [old] };
  const { p, reqs } = net(pr, { 'btv.sports2': JSON.stringify(stored) });
  run(`Data.refresh()`, p);
  eq(reqs.length, 1, 'only the failed source');
  reqs[0].answer(500, '');
  const s = sports2(p);
  eq(s.games.length, 1, 'old game kept');
  eq(s.full, stored.full);
  eq(Object.keys(s.failed), ['league:uefa.champions']);
});
test('weather: an error answer keeps the forecast, and failures back off', () => {
  const { p, reqs } = net();
  const wx = () => reqs.filter(r => /open-meteo/.test(r.url));
  run(`Data.refresh()`, p);
  eq(wx().length, 1);
  wx()[0].answer(200, { error: true, reason: 'x' });
  eq(run(`Data.weather`, p), null);
  run(`Data.refresh()`, p);
  eq(wx().length, 1, 'no new request for 5 minutes');
});
test('Highlightly 401 is reported as rejected', () => {
  const { p, reqs } = net();
  run(`Data.checkHlKey('k', function (r) { RESULT = r; })`, p);
  reqs[0].answer(401, {});
  eq(run(`RESULT.rejected`, p), true);
});
test('Highlightly: after a 429 no more calls until the key changes', () => {
  const { p, reqs } = net({ hlKey: 'k' });
  run(`Data.leagues('volleyball', function () {})`, p);
  eq(reqs.length, 1);
  reqs[0].answer(200, { leagues: [] });   // ESPN's list
  const hl = reqs.find(r => /highlightly/.test(r.url));
  hl.answer(429, '');
  run(`Data.leagues('basketball', function () {})`, p);
  reqs[reqs.length - 1].answer(200, { leagues: [] });
  eq(reqs.filter(r => /highlightly/.test(r.url)).length, 1, 'blocked');
  run(`Data.hlKeyChanged()`, p);
  eq(run(`Data.usesHelper()`, p), false);
});
test('TheSportsDB calls are paced 2 s apart', () => {
  const { p, reqs, delays } = net({ leaguesOn: ['tsdb.4544', 'tsdb.4584', 'tsdb.5619'], favTeams: [] });
  run(`Data.refresh()`, p);
  // rounded: a millisecond spent between two calls turns 2000 into 1999
  eq(delays.filter(d => d >= 0).slice(0, 3).map(d => Math.round(d / 100)), [0, 20, 40]);
});
test('gym-scores meets.json is fetched once for all the leagues', () => {
  const { p, reqs } = net({ leaguesOn: ['gym.wag', 'gym.mag', 'gym.rg'], favTeams: [] });
  run(`Data.refresh()`, p);
  eq(reqs.filter(r => /meets\.json/.test(r.url)).length, 1);
});
test('gym-scores: a throwing waiter does not stop the others', () => {
  const { p, reqs } = net({ leaguesOn: ['gym.wag', 'gym.mag'], favTeams: [], quotes: false });
  run(`Data.refresh()`, p);
  reqs.find(r => /meets\.json/.test(r.url)).answer(200, []);
  eq(Object.keys(sports2(p).failed || {}), []);
});
test('sports: one match from a team and its league shows once', () => {
  // ESPN names it "Nottm Forest" in Chelsea's schedule and "Nottingham Forest" in the Premier League's scoreboard.
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 16) + 'Z';
  const { p, reqs } = net({ leaguesOn: ['eng.1'], favTeams: [{ k: 'football:chelsea', kind: 'football', name: 'Chelsea', id: '363' }], quotes: false });
  run(`Data.refresh()`, p);
  reqs.find(r => /teams\/363\/schedule/.test(r.url)).answer(200, { events: [{ id: '401879225', date, competitions: [{ competitors: [
    { homeAway: 'home', team: { id: '393', shortDisplayName: 'Nottm Forest' } }, { homeAway: 'away', team: { id: '363', shortDisplayName: 'Chelsea' } }] }] }] });
  reqs.find(r => /league=eng\.1/.test(r.url)).answer(200, { sports: [{ leagues: [{ name: 'Premier League', events: [{ id: '401879225', date, competitors: [
    { homeAway: 'home', displayName: 'Nottingham Forest' }, { homeAway: 'away', displayName: 'Chelsea' }] }] }] }] });
  eq(sports2(p).games.length, 2, 'both sources kept');
  eq(run(`Data.sports(['football']).length`, p), 1, 'home card');
  eq(run(`Data.allGames().length`, p), 1, 'games page');
});
test('refresh does nothing while the page is hidden', () => {
  const { p, reqs } = net();
  p.document.hidden = true;
  run(`Data.refresh()`, p);
  eq(reqs.length, 0);
});

console.log(failed ? `${failed} of ${n} FAILED` : `all ${n} passed`);
process.exit(failed ? 1 : 0);
