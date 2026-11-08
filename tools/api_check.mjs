// Checks that each external API Better TV reads still answers with the fields web/data.js uses.
// One call per API, in sequence, 10 s timeout. Prints PASS / WARN (empty list) / FAIL (field missing) / SKIP
// (429, Cloudflare 1015, network). Exit 1 only on FAIL. Needs Node 18+, no dependencies.
// Run: node tools/api_check.mjs [--include tsdb] [--include hl]   (hl needs env HL_KEY)
// Never called: Liquipedia (only the TV helper may), TMDB (secret key, unused).

const args = process.argv.slice(2);
const include = args.flatMap((a, i) => (args[i - 1] === '--include' ? [a] : []));
const year = new Date().getFullYear();
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const days = ymd(new Date()) + '-' + ymd(new Date(Date.now() + 21 * 86400000));
const ESPN = 'https://site.web.api.espn.com';

// need(obj, path...) walks dotted paths (numeric = array index); returns the missing ones.
const get = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
const need = (o, ...paths) => paths.filter(p => get(o, p) == null).map(p => 'missing ' + p);
const isStr = (o, p) => (typeof get(o, p) === 'string' ? [] : ['not a string: ' + p]);

// check(body) returns {miss: [...], empty: bool}
const checks = [
  // data.js:217 QUERY, 233 parseWeather
  {id: 'open-meteo', url: 'https://api.open-meteo.com/v1/forecast?latitude=-23.55&longitude=-46.63&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weather_code&hourly=temperature_2m,weather_code,is_day&timezone=auto&forecast_days=2&forecast_hours=2',
    check: j => ({miss: [...need(j, 'current.temperature_2m', 'current.weather_code', 'current.is_day', 'daily.temperature_2m_max.0',
      'daily.temperature_2m_min.0', 'daily.sunrise.0', 'daily.sunset.0', 'daily.weather_code.0', 'daily.time.0', 'hourly.time.0',
      'hourly.temperature_2m.0', 'hourly.weather_code.0', 'hourly.is_day.0', 'utc_offset_seconds'),
      /^\d+-\d+-\d+T\d+:\d+/.test(get(j, 'daily.sunrise.0')) ? '' : 'sunrise not ISO local time'].filter(Boolean)})},
  // data.js:324 parsePrices (host list at 352; only the first host is tested)
  {id: 'coin', url: 'https://api.binance.com/api/v3/ticker/24hr?type=MINI&symbols=%5B%22BTCUSDT%22%5D',
    check: j => ({miss: [...need(j, '0.symbol', '0.lastPrice', '0.openPrice', '0.closeTime'),
      Number.isFinite(parseFloat(get(j, '0.lastPrice'))) ? '' : 'lastPrice not numeric',
      typeof get(j, '0.closeTime') === 'number' ? '' : 'closeTime not a number'].filter(Boolean)})},
  // data.js:1124 + leagueGames 895-917 (shortDisplayName is absent in this endpoint, displayName is the fallback)
  {id: 'espn-scoreboard', url: `${ESPN}/apis/v2/scoreboard/header?sport=soccer&league=eng.1&dates=${days}&lang=en&region=us`,
    check: j => {
      const miss = need(j, 'sports.0.leagues.0.name', 'sports.0.leagues.0.slug');
      const ev = get(j, 'sports.0.leagues.0.events');
      if (!Array.isArray(ev)) return {miss: [...miss, 'missing sports.0.leagues.0.events']};
      if (ev.length) {
        miss.push(...need(j, 'sports.0.leagues.0.events.0.date', 'sports.0.leagues.0.events.0.competitors.0.homeAway',
          'sports.0.leagues.0.events.0.competitors.0.displayName', 'sports.0.leagues.0.events.0.competitors.0.logo'),
          ...isStr(j, 'sports.0.leagues.0.events.0.status'));
      }
      return {miss, empty: !ev.length};
    }},
  // data.js:1352 searchTeams
  {id: 'espn-search', url: `${ESPN}/apis/search/v2?query=flamengo&limit=5&type=team&lang=en`,
    check: j => {
      const rs = j && j.results, miss = [];
      if (!Array.isArray(rs)) return {miss: ['missing results']};
      const r = rs.find(x => x.type === 'team' && x.contents && x.contents.length);
      if (!r) return {miss, empty: true};
      miss.push(...need(r, 'contents.0.uid', 'contents.0.displayName', 'contents.0.sport', 'contents.0.defaultLeagueSlug'));
      if (!/~t:\d+/.test(get(r, 'contents.0.uid') || '')) miss.push('uid has no ~t:<id>');
      return {miss};
    }},
  // data.js:1267 leagues (a small sport instead of football's 580 KB)
  {id: 'espn-dropdown', url: `${ESPN}/apis/site/v2/leagues/dropdown?sport=basketball&limit=50`,
    check: j => ({miss: need(j, 'leagues.0.slug', 'leagues.0.name', 'leagues.0.logos.0.href'), empty: Array.isArray(j.leagues) && !j.leagues.length})},
  // data.js:1378 mainTeams
  {id: 'espn-standings', url: `${ESPN}/apis/v2/sports/basketball/nba/standings`,
    check: j => {
      const e = get(j, 'children.0.standings.entries');
      if (Array.isArray(e) && !e.length) return {miss: [], empty: true};
      return {miss: need(j, 'children.0.standings.entries.0.team.id', 'children.0.standings.entries.0.team.displayName')};
    }},
  // data.js:969 wikipediaCal (heading only, the row regexes depend on the season's edits)
  {id: 'wikipedia', url: `https://en.wikipedia.org/w/api.php?action=parse&page=${year}_Stock_Car_Pro_Series&prop=wikitext&format=json&formatversion=2&origin=*`,
    check: j => {
      const t = get(j, 'parse.wikitext');
      if (typeof t !== 'string') return {miss: ['missing parse.wikitext']};
      return {miss: t.search(/==\s*(Calendar|Schedule)\s*==/) < 0 ? ['no == Calendar == heading'] : []};
    }},
  // data.js:990 gymCal
  {id: 'gym-scores', url: `https://raw.githubusercontent.com/gym-scores/gym-scores.github.io/HEAD/content/docs/${year}/meets.json`,
    check: j => {
      if (!Array.isArray(j)) return {miss: ['not an array']};
      if (!j.length) return {miss: [], empty: true};
      const miss = need(j, '0.Event', '0.Date', '0.Location');
      for (const k of ['End Date', 'WAG', 'MAG', 'Rhythmic']) if (!j.some(m => k in m)) miss.push('no meet has ' + k);
      return {miss};
    }},
];

if (include.includes('tsdb')) checks.push({
  // data.js:1128 + tsdbGames 934 (free plan rate limits, one call only)
  id: 'thesportsdb', url: 'https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=4544',
  check: j => j.events == null ? {miss: [], empty: true}
    : {miss: need(j, 'events.0.strTimestamp', 'events.0.strHomeTeam', 'events.0.strAwayTeam', 'events.0.strHomeTeamBadge')}});

if (include.includes('hl')) checks.push({
  // data.js:1181 hlGet + 1189 hlLeagues; 100 requests/day: one call, limit=1
  id: 'highlightly', url: 'https://volleyball.highlightly.net/leagues?limit=1&offset=0', headers: {'x-rapidapi-key': process.env.HL_KEY || ''},
  skip: process.env.HL_KEY ? '' : 'HL_KEY not set',
  check: j => ({miss: need(j, 'data.0.id', 'data.0.name', 'pagination.totalCount', 'pagination.limit', 'pagination.offset')})});

async function run(c) {
  if (c.skip) return ['SKIP', c.skip];
  let res, text;
  const t0 = Date.now();
  try {
    res = await fetch(c.url, {headers: {'user-agent': 'better-tv-api-check (github.com/davidgms/better-tv)', ...c.headers}, signal: AbortSignal.timeout(10000)});
    text = await res.text();
  } catch (e) { return ['SKIP', 'network: ' + (e.cause && e.cause.code || e.name)]; }
  const ms = Date.now() - t0, info = `HTTP ${res.status} ${ms} ms ${text.length} B`;
  if (res.status === 429 || /error code: 1015/.test(text)) return ['SKIP', 'rate limited, ' + info];
  if (res.status === 451) return ['SKIP', 'blocked in this region (451)'];
  if (!res.ok) return ['FAIL', info];
  let j;
  try { j = JSON.parse(text); } catch { return ['FAIL', 'not JSON, ' + info]; }
  const r = c.check(j);
  if (r.miss.length) return ['FAIL', r.miss.join('; ')];
  return r.empty ? ['WARN', 'empty list, ' + info] : ['PASS', info];
}

let failed = false;
for (const c of checks) {
  const [status, note] = await run(c);
  if (status === 'FAIL') failed = true;
  console.log(`${status.padEnd(4)} ${c.id.padEnd(16)} ${note}`);
}
process.exit(failed ? 1 : 0);
