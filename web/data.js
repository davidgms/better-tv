/*
 * What the home screen shows, kept in localStorage so it opens with numbers: weather, sunrise and sunset (Open-Meteo,
 * every 30 min), crypto prices (Binance, every 5 min) and the games (sports below).
 * Settings made on the TV (Prefs) win over config.properties. Built without a city (--generic), the TV's time zone
 * gives the city, and its country the currency and the region (zones.js).
 */
var CONFIG = window.CONFIG || {};

/** Weekday and month names for formatDate on TVs without Intl (strings.js). Here, where translate.py finds them. */
I18N.dateNames = function (kind) {
  if (kind === 'months') {
    return [tr('monthday|January'), tr('monthday|February'), tr('monthday|March'), tr('monthday|April'),
      tr('monthday|May'), tr('monthday|June'), tr('monthday|July'), tr('monthday|August'), tr('monthday|September'),
      tr('monthday|October'), tr('monthday|November'), tr('monthday|December')];
  }
  if (kind === 'shortMonths') {
    return [tr('month|Jan'), tr('month|Feb'), tr('month|Mar'), tr('month|Apr'), tr('month|May'), tr('month|Jun'),
      tr('month|Jul'), tr('month|Aug'), tr('month|Sep'), tr('month|Oct'), tr('month|Nov'), tr('month|Dec')];
  }
  if (kind === 'weekdays') {
    return [tr('weekday|Sunday'), tr('weekday|Monday'), tr('weekday|Tuesday'), tr('weekday|Wednesday'),
      tr('weekday|Thursday'), tr('weekday|Friday'), tr('weekday|Saturday')];
  }
  return [tr('weekday|Sun'), tr('weekday|Mon'), tr('weekday|Tue'), tr('weekday|Wed'), tr('weekday|Thu'),
    tr('weekday|Fri'), tr('weekday|Sat')];
};

var Place = (function () {
  'use strict';
  var EURO = /^(AT|BE|BG|CY|DE|EE|ES|FI|FR|GR|HR|IE|IT|LT|LU|LV|MT|NL|PT|SI|SK)$/;

  /** A time zone's main city: {country, lat, lon, name}, or null. */
  function zone(name) {
    var all = window.ZONES || {}, v = all[name], hops = 0;
    while (v && v.charAt(0) === '=' && hops++ < 3) { name = v.slice(1); v = all[name]; }
    if (!v) return null;
    var p = v.split(',');
    return {country: p[0], lat: p[1], lon: p[2], name: p[3] || name.slice(name.lastIndexOf('/') + 1).replace(/_/g, ' ')};
  }

  var tz = zone(TV.zone()), set = CONFIG.latitude !== '' && CONFIG.latitude !== undefined;
  var country = (CONFIG.tmdbRegion || (tz ? tz.country : '') || 'US').toUpperCase();
  return {
    lat: set ? CONFIG.latitude : tz ? tz.lat : '40.7128',
    lon: set ? CONFIG.longitude : tz ? tz.lon : '-74.0060',
    city: CONFIG.city || (!set && tz ? tz.name : ''),
    country: country,
    currency: (CONFIG.currency || (country === 'BR' ? 'BRL' : EURO.test(country) ? 'EUR' : 'USD')).toUpperCase(),
    /** Fahrenheit for TVs in the US (by their time zone, or their language when it doesn't tell). */
    fahrenheit: tz ? tz.country === 'US' : /-US$/i.test(navigator.language || '')
  };
})();

/** Lower case, without accents: "São Paulo" → "sao paulo" (the games page's search, a favorite team's key). */
function plain(text) {
  var from = 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ', to = 'aaaaaaeeeeiiiiooooouuuucnyy', low = String(text || '').toLowerCase(), out = '';
  for (var i = 0; i < low.length; i++) { var at = from.indexOf(low.charAt(i)); out += at < 0 ? low.charAt(i) : to.charAt(at); }
  return out;
}

var Prefs = (function () {
  'use strict';
  var KEY = 'btv.prefs';
  var v = {};
  try { v = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function pick(name, fallback) { return v[name] === undefined ? fallback : v[name]; }
  return {
    version: 0,
    language: function () { return pick('language', CONFIG.language || 'auto'); },
    temperature: function () { return pick('temperature', CONFIG.temperature || 'auto'); },
    theme: function () { return pick('theme', CONFIG.theme || 'auto'); },
    /** The light mode (Lavanda): Home Settings → Mode, or the header's button. Dark otherwise, and at first. */
    light: function () { return this.theme() === 'light'; },
    weather: function () { return pick('weather', true); },
    /** OK on the screensaver opens the title it shows, in its app; any other key only closes it (off by default). */
    saverWatch: function () { return pick('saverWatch', false) === true; },
    /** What the screensaver shows: 'photos' (the picks' photos, as it always has) or 'clock' (a clock and the weather). */
    saver: function () { var v = pick('saver', 'photos'); return v === 'clock' || v === 'off' ? v : 'photos'; },
    /** Minutes of no key presses before Better TV's screensaver starts. */
    saverAfter: function () { var n = pick('saverAfter', 5); return [5, 10, 15, 30].indexOf(n) >= 0 ? n : 5; },
    /** Dimming over the picture, for a dark room: 'off', 'low', 'medium', 'high' or 'auto' (medium at night). */
    dim: function () { return pick('dim', 'off'); },
    /** The weather card's forecast: 'hours' (the next 6 hours) or 'days' (the next 5 days). */
    forecast: function () { return pick('forecast', 'hours') === 'days' ? 'days' : 'hours'; },
    quotes: function () { return pick('quotes', CONFIG.showCrypto !== false); },
    coin: function (i) { var c = pick('coins', null); return c ? c[i] !== false : true; },
    /** Picks per tab: 3 (as it was) up to 6. */
    cards: function () { var n = pick('cards', 3); return n < 3 ? 3 : n > 6 ? 6 : n; },
    /** Cartoons and anime out of the picks (Home Settings), or config.properties' hide_animation. */
    hideAnimation: function () { return pick('hideAnimation', CONFIG.hideAnimation === true) === true; },
    shelf: function () { return pick('shelf', null); },
    /** The championships the games card follows (Data.catalog ids). */
    leaguesOn: function () { return pick('leaguesOn', ['uefa.champions', 'worlds', 'cblol', 'vctchampions', 'vctamericas']); },
    /** The shelf_apps of the build that last set the shelf, so a new one wins once over the TV's choice. */
    shelfConfig: function () { return pick('shelfConfig', ''); },
    /** The weather's city, picked on the TV (Home Settings → City), or config.properties' (or the time zone's). */
    city: function () { return pick('city', Place.city); },
    latitude: function () { return pick('latitude', Place.lat); },
    longitude: function () { return pick('longitude', Place.lon); },
    /** The TMDB key typed on the TV (Home Settings → TMDB key), or config.properties' ('' for none). */
    tmdbKey: function () { return String(pick('tmdbKey', CONFIG.tmdbKey || '')).trim(); },
    /** True when the key in use was typed on the TV (Remove takes it back to config.properties'). */
    tmdbKeyOnTV: function () { return v.tmdbKey !== undefined; },
    /** The Highlightly key (more volleyball and basketball), typed on the TV or config.properties' ('' for none). */
    hlKey: function () { return String(pick('hlKey', CONFIG.highlightlyKey || '')).trim(); },
    hlKeyOnTV: function () { return v.hlKey !== undefined; },
    /** The MDBList key (the films' notes: Rotten Tomatoes, IMDb, Letterboxd), typed on the TV or config.properties'. */
    mdbKey: function () { return String(pick('mdbKey', CONFIG.mdblistKey || '')).trim(); },
    mdbKeyOnTV: function () { return v.mdbKey !== undefined; },
    /** Letterboxd friends (usernames, lowercase), whose public diaries the Letterboxd card shows. */
    lbFriends: function () { return pick('lbFriends', []); },
    setCity: function (name, lat, lon) { v.city = name; v.latitude = lat; v.longitude = lon; save(); this.version++; },
    /** Streaming services (keys like "netflix") whose titles are left out of the picks. */
    serviceOff: function (key) { return pick('servicesOff', []).indexOf(key) >= 0; },
    setServiceOff: function (key, off) {
      var list = pick('servicesOff', []).filter(function (k) { return k !== key; });
      if (off) list.push(key);
      this.set('servicesOff', list);
    },
    /** Favorite teams: [{k: 'kind:plain name', kind, name, logo, id (ESPN's), sport, league}]. An ESPN id brings the
     *  team's own schedule; esports favorites have none. */
    favTeams: function () {
      return pick('favTeams', [{k: 'football:palmeiras', kind: 'football', name: 'Palmeiras', logo: '', id: '2029'},
        {k: 'football:athletico-pr', kind: 'football', name: 'Athletico-PR', logo: '', id: '3458'},
        {k: 'football:chelsea', kind: 'football', name: 'Chelsea', logo: '', id: '363'}]);
    },
    isFav: function (kind, name) {
      var k = kind + ':' + plain(name);
      return !!name && this.favTeams().some(function (t) { return t.k === k; });
    },
    /** more: {sport, league} of a team found by the search (ESPN's, for its own schedule). */
    setFav: function (kind, name, on, logo, id, logoL, more) {
      var k = kind + ':' + plain(name), list = this.favTeams().filter(function (t) { return t.k !== k; });
      if (on) list.push({k: k, kind: kind, name: name, logo: logo || '', id: id || '', logoL: logoL || '',
        sport: (more && more.sport) || '', league: (more && more.league) || ''});
      this.set('favTeams', list);
    },
    /** How the games come: 'demand' (the followed leagues and the favorites; the rest when opened), 'all' (every
     *  league of the catalog, every 3 h), or null before the person picks (the games page asks once). */
    sportsLoad: function () { var v = pick('sportsLoad', null); return v === 'all' || v === 'demand' ? v : null; },
    /** Game reminders (the games page's game menu): [{id, at: the game's start, text: the toast's}], of games not
     *  started yet. The Home helper shows each one 10 minutes before (webos/home-helper/reminders.js). */
    reminders: function () {
      var now = Date.now();
      return pick('reminders', []).filter(function (r) { return r.at > now; });
    },
    reminded: function (id) { return this.reminders().some(function (r) { return r.id === id; }); },
    setReminder: function (r, on) {
      var list = this.reminders().filter(function (x) { return x.id !== r.id; });
      if (on) list.push(r);
      this.set('reminders', list);
    },
    /** Only the favorites' games: on the games card ('Card') and on the games page ('Page'), each its own (off at first). */
    favOnly: function (where) { return pick('favOnly' + where, false) === true; },
    /** The home's cards between the header and the shelf (Ajustes › Seções › Layout): 1 or 2, the left one's share in %
     *  (60 is the home as it always was), and what each side shows ('L', 'R': home.js PANELS checks the kind). */
    panels: function () { return pick('panels', 2) === 1 ? 1 : 2; },
    split: function () { var n = pick('split', 60); return [30, 40, 50, 60, 70].indexOf(n) >= 0 ? n : 60; },
    panel: function (side) { return side === 'L' ? pick('panelL', 'photos') : pick('panelR', 'games'); },
    openPicks: function () { return pick('openPicks', CONFIG.openPicksIn === 'nuvio' ? 'nuvio' : 'apps'); },
    set: function (name, value) { v[name] = value; save(); this.version++; },
    setCoin: function (i, on) {
      var c = (pick('coins', null) || [true, true, true, true]).slice();
      c[i] = on;
      this.set('coins', c);
    }
  };
})();

var Data = (function () {
  'use strict';

  function store(key, value) { try { localStorage.setItem('btv.' + key, JSON.stringify(value)); } catch (e) {} }
  function stored(key) { try { return JSON.parse(localStorage.getItem('btv.' + key)); } catch (e) { return null; } }

  /** GET a JSON document; done(error, json). */
  function get(url, headers, done, timeout) {
    var x = new XMLHttpRequest();
    var over = false;
    x.open('GET', url, true);
    x.timeout = timeout || 10000;
    for (var h in headers) if (headers.hasOwnProperty(h)) x.setRequestHeader(h, headers[h]);
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || over) return;
      over = true;
      if (x.status !== 200) { done(new Error('HTTP ' + x.status)); return; }
      var json;
      try { json = JSON.parse(x.responseText); } catch (e) { done(e); return; }
      done(null, json);
    };
    x.ontimeout = x.onerror = function () { if (!over) { over = true; done(new Error('no connection')); } };
    x.send();
  }

  /** Open-Meteo over https, then plain http only where a TV doesn't trust the certificate chain (old Tizen TVs). */
  function getMeteo(path, done) {
    get('https://' + path, {}, function (err, body) {
      // A certificate the TV doesn't trust ends as a network error: status 0, or onerror.
      if (err && /^(no connection|HTTP 0)$/.test(err.message)) {
        get('http://' + path, {}, done);
        return;
      }
      done(err, body);
    });
  }

  /** done for a get whose answer goes through a parser: a throw (a null item, an error page) becomes done(err). */
  function parsed(parser, done) {
    return function (err, body) {
      var list = null;
      if (!err) try { list = parser(body); } catch (e) { err = e; }
      done(err, err ? null : list);
    };
  }

  /** A cached time is fresh for ms; one in the future (the TV's clock was wrong) is not. */
  function fresh(at, ms) { var t = Date.now(); return t >= at && t - at < ms; }

  var listeners = [];
  function changed() { for (var i = 0; i < listeners.length; i++) listeners[i](); }

  // MARK: - Weather

  function place() { return Prefs.latitude() + ',' + Prefs.longitude(); }
  // Both forecasts in one answer, the next 48 hours and today plus 5 days: Home Settings → Forecast switches without
  // asking again, and offline too.
  var QUERY = '&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weather_code'
      + '&hourly=temperature_2m,weather_code,is_day&timezone=auto&forecast_days=6&forecast_hours=48';
  var weather = null, weatherAt = 0, fetchingWeather = false, weatherFailedAt = 0;
  (function () {
    var w = stored('weather');
    // Fetched with another query (an older version): shown, and fetched again now.
    try { if (w && w.place === place()) { weather = parseWeather(w.body); weatherAt = w.query === QUERY ? w.at : 0; } } catch (e) {}
  })();

  /** "2026-10-20T18:31" at the location (Open-Meteo's local time) → epoch ms. */
  function localTime(iso, offsetSeconds) {
    var m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(iso || '');
    if (!m) return 0;
    return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - offsetSeconds * 1000;
  }

  function parseWeather(o) {
    if (!o || !o.current) return null;
    var off = o.utc_offset_seconds || 0, dl = o.daily, now = Date.now();
    var w = {
      temp: o.current.temperature_2m, code: o.current.weather_code, isDay: o.current.is_day !== 0,
      max: dl.temperature_2m_max[0], min: dl.temperature_2m_min[0],
      sunrise: localTime(dl.sunrise[0], off), sunset: localTime(dl.sunset[0], off), hours: [], days: []
    };
    var hr = o.hourly;
    for (var i = 0; hr && i < hr.time.length && w.hours.length < 6; i++) {
      var at = localTime(hr.time[i], off);
      if (at <= now) continue;
      w.hours.push({at: at, temp: hr.temperature_2m[i], code: hr.weather_code[i], day: !hr.is_day || hr.is_day[i] !== 0});
    }
    // The next 5 days, from tomorrow (none in a forecast cached before the days). Only days that haven't started at
    // the city: today, and past days in a forecast cached offline, are left out.
    for (var j = 0; dl.weather_code && j < dl.time.length && w.days.length < 5; j++) {
      if (localTime(dl.time[j] + 'T12:00', off) - 12 * 3600000 <= now) continue;
      var p = dl.time[j].split('-');   // named by its noon on the TV's clock, right even with the city far away
      w.days.push({at: new Date(+p[0], p[1] - 1, +p[2], 12).getTime(), max: dl.temperature_2m_max[j],
        min: dl.temperature_2m_min[j], code: dl.weather_code[j]});
    }
    return w;
  }

  function refreshWeather() {
    var now = Date.now();
    if (fetchingWeather || fresh(weatherAt, 30 * 60000) || (now >= weatherFailedAt && now - weatherFailedAt < 5 * 60000)) return;
    fetchingWeather = true;
    var at = place();
    getMeteo('api.open-meteo.com/v1/forecast?latitude=' + Prefs.latitude() + '&longitude=' + Prefs.longitude() + QUERY, function (err, body) {
      fetchingWeather = false;
      if (at !== place()) { weatherFailedAt = 0; refreshWeather(); return; }   // another city was picked meanwhile
      var w = null;
      try { w = err ? null : parseWeather(body); } catch (e) {}   // an error answer (HTTP 200) keeps the last forecast
      if (!w) { weatherFailedAt = Date.now(); return; }
      weatherFailedAt = 0;
      weather = w;
      weatherAt = Date.now();
      store('weather', {place: at, body: body, at: weatherAt, query: QUERY});
      changed();
    });
  }

  /** Places with this name (Open-Meteo, in the app's language): done(error, [{label, city, lat, lon}]). */
  function findCity(name, done) {
    var lang = I18N.lang.replace(/-.*/, '');   // Open-Meteo takes the language without the country
    getMeteo('geocoding-api.open-meteo.com/v1/search?count=10&format=json&language=' + lang + '&name='
        + encodeURIComponent(name.trim()), function (err, body) {
      if (err) { done(err); return; }
      var results = (body && body.results) || [], out = [], seen = {};
      for (var i = 0; i < results.length; i++) {
        var r = results[i], city = r.name || '';
        if (!city || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
        var label = city, parts = [r.admin1, r.country];
        for (var j = 0; j < parts.length; j++) if (parts[j] && parts[j] !== city) label += ', ' + parts[j];
        if (seen['#' + label]) continue;   // places with the same name, state and country read the same
        seen['#' + label] = true;
        out.push({label: label, city: city, lat: r.latitude.toFixed(4), lon: r.longitude.toFixed(4)});
      }
      done(null, out);
    });
  }

  // MARK: - Prices

  var COINS = ['BTC', 'ETH', 'SOL', 'USDT'];
  var CURRENCY = Place.currency;
  var QUOTE = CURRENCY === 'USD' ? 'USDT' : CURRENCY;
  /** Binance refuses the whole request when it has no pairs in the currency (INR...): the prices go in dollars then. */
  function inDollars() {
    store('dollarsFor', CURRENCY);
    CURRENCY = 'USD';
    QUOTE = 'USDT';
  }
  /** A pair with no trade for a day: Binance halted it and answers with the frozen last price (AUD, 2026-10). */
  function halted(list) {
    for (var i = 0; list && i < list.length; i++) if (list[i].closeTime > 0 && Date.now() - list[i].closeTime > 864e5) return true;
    return false;
  }
  if (stored('dollarsFor') === CURRENCY && CURRENCY !== 'USD') {
    CURRENCY = 'USD';
    QUOTE = 'USDT';
  }
  var prices = [NaN, NaN, NaN, NaN], changes = [NaN, NaN, NaN, NaN], pricesAt = 0, fetchingPrices = false, pricesFailedAt = 0;

  /** Indexes in COINS of the coins that are on (the dollar only in Brazilian reais, where Binance lists it). */
  function activeCoins() {
    var out = [];
    if (!Prefs.quotes()) return out;
    for (var i = 0; i < COINS.length; i++) if (Prefs.coin(i) && (i < 3 || CURRENCY === 'BRL')) out.push(i);
    return out;
  }

  function parsePrices(list) {
    var found = 0;
    for (var i = 0; list && i < list.length; i++) {
      for (var k = 0; k < COINS.length; k++) {
        if (list[i].symbol !== COINS[k] + QUOTE) continue;
        found++;
        var last = parseFloat(list[i].lastPrice), open = parseFloat(list[i].openPrice);
        prices[k] = last;
        changes[k] = open > 0 ? (last - open) / open * 100 : NaN;
      }
    }
    return found;
  }

  (function () {
    var p = stored('prices');
    if (p && p.quote === QUOTE && parsePrices(p.body)) pricesAt = p.at;
  })();

  function refreshPrices() {
    var coins = activeCoins(), now = Date.now();
    if (!coins.length || fetchingPrices || fresh(pricesAt, 5 * 60000) || (now >= pricesFailedAt && now - pricesFailedAt < 5 * 60000)) return;
    fetchingPrices = true;
    var symbols = coins.map(function (i) { return '%22' + COINS[i] + QUOTE + '%22'; }).join(',');
    var path = '/api/v3/ticker/24hr?type=MINI&symbols=%5B' + symbols + '%5D';
    // Binance.com refuses the US (HTTP 451) and Binance.US answers in dollars. data-api.binance.vision serves the same
    // public data where a network blocks or intercepts api.binance.com (#375).
    var hosts = ['https://api.binance.com', 'https://data-api.binance.vision', 'https://api.binance.us'];
    (function next(h, refused) {
      get(hosts[h] + path, {}, function (err, body) {
        // A pair Binance doesn't list (HTTP 400): the prices go in dollars. Binance.US has only dollar pairs: its 400
        // counts only where Binance.com refuses the US (HTTP 451), not after a timeout or a 5xx there.
        if (err && err.message === 'HTTP 400' && QUOTE !== 'USDT' && (h < 2 || refused)) { fetchingPrices = false; inDollars(); refreshPrices(); return; }
        // Halted: dollars for this run, not saved like the 400's (the market may open again).
        if (!err && QUOTE !== 'USDT' && halted(body)) { fetchingPrices = false; CURRENCY = 'USD'; QUOTE = 'USDT'; refreshPrices(); return; }
        if (err || !parsePrices(body)) {
          var refusal = !!err && err.message === 'HTTP 451';
          if (h + 1 < hosts.length && !(err && err.message === 'HTTP 400')) next(refusal ? 2 : h + 1, refused || refusal);
          else { fetchingPrices = false; pricesFailedAt = Date.now(); }
          return;
        }
        fetchingPrices = false;
        pricesAt = Date.now();
        pricesFailedAt = 0;
        store('prices', {quote: QUOTE, body: body, at: pricesAt});
        changed();
      });
    })(0);
  }

  // MARK: - Picks (TMDB)

  // The films panel (Ajustes › Seções › Layout): without a key TMDB is never asked.
  var KEY = Prefs.tmdbKey();
  var REGION = Place.country;
  var API = 'https://api.tmdb.org/3';   // TMDB's own mirror of api.themoviedb.org: some ISPs block the other name (#327)

  /** Service name on TMDB (part of it, lowercase) → our key, how to find its app on the TV (id, name), its name. */
  var SERVICES = [
    ['netflix', 'netflix', /^netflix$/, /netflix/i, 'Netflix'],
    ['prime video', 'prime', /^amazon$/, /prime video|amazon/i, 'Prime Video'],
    ['disney', 'disney', /disney/, /disney/i, 'Disney+'],
    ['hulu', 'hulu', /^hulu/, /hulu/i, 'Hulu'],
    ['paramount', 'paramount', /paramount|cbs/, /paramount/i, 'Paramount+'],
    ['peacock', 'peacock', /peacock/, /peacock/i, 'Peacock'],
    ['globoplay', 'globoplay', /globoplay/, /globoplay/i, 'Globoplay'],
    ['max', 'max', /hbo|wbd|\.max/, /^(hbo )?max$|hbo max/i, 'Max'],
    ['apple tv', 'appletv', /appletv|apple\.tv/, /apple tv/i, 'Apple TV'],
    ['hotstar', 'hotstar', /hotstar/, /hotstar/i, 'JioHotstar'],
    ['crunchyroll', 'crunchyroll', /crunchyroll/, /crunchyroll/i, 'Crunchyroll'],
    ['now tv', 'now', /nowtv|now\.tv/, /^now( tv)?$/i, 'NOW']
  ];

  var installed = [];   // the TV's apps, from TV.apps()

  /** A service whose app is on the TV and that the person hasn't switched off in Home Settings (Picks from). */
  function usable(key) { return !!appFor(key) && !Prefs.serviceOff(key); }

  function services() {
    var out = [];
    for (var s = 0; s < SERVICES.length; s++) if (appFor(SERVICES[s][1])) out.push({key: SERVICES[s][1], name: SERVICES[s][4]});
    return out;
  }

  function appFor(key) {
    for (var s = 0; s < SERVICES.length; s++) {
      if (SERVICES[s][1] !== key) continue;
      for (var i = 0; i < installed.length; i++) {
        if (SERVICES[s][2].test(installed[i].id) || SERVICES[s][3].test(installed[i].title)) return installed[i];
      }
    }
    return null;
  }

  /** "… Amazon Channel" is sold inside another app; Apple TV is only the streaming service (350; 2 is the store). */
  function service(providerName, providerId) {
    var n = (providerName || '').toLowerCase();
    if (n.indexOf(' channel') >= 0) return null;
    for (var i = 0; i < SERVICES.length; i++) {
      var s = SERVICES[i];
      if (s[1] === 'appletv' && providerId !== 350) continue;
      if (s[0] === 'max' ? /\bmax\b/.test(n) : n.indexOf(s[0]) >= 0) return s;
    }
    return null;
  }

  function tmdb(path, done, key) {
    key = key || KEY;
    var bearer = key.indexOf('eyJ') === 0;   // read access token (v4) or API key (v3)
    var url = API + path + (bearer ? '' : (path.indexOf('?') >= 0 ? '&' : '?') + 'api_key=' + encodeURIComponent(key));
    get(url, bearer ? {Authorization: 'Bearer ' + key, Accept: 'application/json'} : {Accept: 'application/json'}, done);
  }

  /** Asks TMDB whether a key works before it's saved: done(error), with error.rejected when TMDB said no. */
  function checkKey(key, done) {
    tmdb('/configuration', function (err) {
      if (err && /HTTP 401/.test(err.message)) err.rejected = true;
      done(err || null);
    }, key);
  }

  var cache = stored('recs') || {};
  var picks = cache.picks || [], listAt = cache.listAt || 0, period = cache.period, listLang = cache.lang || '', stamp = cache.stamp || '';
  var fetchingRecs = false, failedAt = 0, recsError = '';

  var trend = cache.trend || [];
  function saveRecs() { store('recs', {picks: picks, trend: trend, listAt: listAt, period: period, lang: listLang, stamp: stamp}); }

  function hourPeriod(d) {
    var h = d.getHours();
    return h >= 5 && h < 12 ? 0 : h >= 12 && h < 18 ? 1 : 2;
  }

  function sourceStamp() {
    var s = KEY.length + ':' + KEY.slice(-6) + ':' + REGION + (Prefs.hideAnimation() ? ':no-animation' : '');
    for (var i = 0; i < SERVICES.length; i++) s += usable(SERVICES[i][1]) ? '1' : '0';
    return s;
  }

  function franchise(title) {
    var t = (title || '').toLowerCase(), cut = t.indexOf(':');
    if (cut < 0) cut = t.indexOf(' - ');
    return (cut > 0 ? t.slice(0, cut) : t).replace(/^\s+|\s+$/g, '');
  }

  /** This hour's picks (n, else Prefs.cards()): movies ("movie"), shows ("tv") or both (null). */
  function now(kind, n) {
    var list = [];
    if (!KEY) return list;
    for (var i = 0; i < picks.length; i++) {
      var p = picks[i];
      if ((kind === null || kind === p.kind) && (!p.detailed || (p.app && usable(p.app)))) list.push(p);
    }
    if (!list.length) return list;
    var hour = Math.floor(Date.now() / 3600000), out = [], seen = {};
    n = n || Prefs.cards();
    for (var j = 0; j < list.length && out.length < n; j++) {
      var q = list[(hour * n + j) % list.length], f = franchise(q.title);
      if (!seen[f]) { seen[f] = true; out.push(q); }
    }
    return out;
  }

  /** TMDB's language: Latin American Spanish unless the TV is in Spain. */
  function lang() {
    if (I18N.lang === 'es') return /-ES\b/i.test(navigator.language || '') ? 'es-ES' : 'es-MX';
    if (I18N.lang === 'de') return 'de-DE';   // TMDB's de-AT and de-CH have few translations of their own
    return I18N.locale();
  }

  function day(offset) {
    var d = new Date(Date.now() + offset * 86400000);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  /** TMDB's genres that it leaves in English in some languages. */
  function genre(name) {
    switch (name) {
      case 'Action & Adventure': return tr('genre|Action & Adventure');
      case 'Sci-Fi & Fantasy': return tr('genre|Sci-Fi & Fantasy');
      case 'War & Politics': return tr('genre|War & Politics');
      case 'Kids': return tr('genre|Kids');
      case 'News': return tr('genre|News');
      case 'Soap': return tr('genre|Soap');
      case 'Talk': return tr('genre|Talk');
      default: return name;
    }
  }

  /** The best backdrop: no text over it, the largest, then the best rated. */
  function bestBackdrop(images) {
    var list = images && images.backdrops, best = null, score = -1;
    for (var i = 0; list && i < list.length; i++) {
      var b = list[i];
      if (!b.file_path) continue;
      var s = (b.iso_639_1 === null ? 1e7 : 0) + Math.min(b.width || 0, 3840) * 100 + (b.vote_average || 0);
      if (s > score) { score = s; best = b.file_path; }
    }
    return best;
  }

  /** The film's YouTube trailer: its video id (the TV's language first, then English), or ''. */
  function trailer(videos) {
    var list = (videos && videos.results) || [], best = '';
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (v.site !== 'YouTube' || !v.key) continue;
      if (v.type === 'Trailer' && v.iso_639_1 === I18N.base) return v.key;
      if (!best || v.type === 'Trailer') best = best && list[i].type !== 'Trailer' ? best : v.key;
    }
    return best;
  }

  /** Year, genre, runtime or seasons, the synopsis and the trailer, and the service it's on among the TV's apps. */
  function details(p, done) {
    tmdb('/' + p.kind + '/' + p.id + '?language=' + lang() + '&append_to_response=watch/providers,images,videos'
        + (p.kind === 'movie' ? ',release_dates' : '') + '&include_image_language=null,'
        + I18N.base + ',en&include_video_language=' + I18N.base + ',en', function (err, o) {
      if (err) { done(err); return; }
      var best = bestBackdrop(o.images);
      if (best) p.backdrop = best;
      if (o.poster_path) p.poster = o.poster_path;
      var parts = [], date = o.release_date || o.first_air_date || '';
      p.overview = o.overview || '';
      p.imdb = o.imdb_id || '';
      p.trailer = trailer(o.videos);
      if (date) parts.push(date.slice(0, 4));
      if (p.kind === 'tv') parts.push(tr('Series'));
      if (o.genres && o.genres.length) {
        parts.push(genre(o.genres[0].name));
      }
      if (p.kind === 'movie' && o.runtime > 0) {
        var h = Math.floor(o.runtime / 60), m = o.runtime % 60;
        parts.push(h ? trf('{h}h {m}m', {h: h, m: m}) : trf('{m}m', {m: m}));
      } else if (p.kind === 'tv' && o.number_of_seasons > 0) {
        parts.push(plural('plural|one:{n} season|other:{n} seasons', o.number_of_seasons));
      }
      var wp = o['watch/providers'], here = wp && wp.results && wp.results[REGION], flat = here && here.flatrate;
      p.app = null;
      for (var i = 0; flat && i < flat.length && !p.app; i++) {
        var s = service(flat[i].provider_name, flat[i].provider_id);
        if (s && usable(s[1])) { p.app = s[1]; p.service = s[4]; }
      }
      p.cinema = p.kind === 'movie' && !(flat && flat.length) && inCinemas(o.release_dates);
      p.meta = parts.join(' · ');   // the app shows on its own (the panel's pill, the sheet's row)
      title(p, o, function () {
        p.detailed = true;
        done(null);
      });
    });
  }

  /** In the country's cinemas now: out in theaters (TMDB's types 2 and 3) in the last 120 days and not yet out
   *  digitally (type 4). Unclear (no dates for the country): not. */
  function inCinemas(rd) {
    var list = (rd && rd.results) || [], here = [], now = Date.now(), theaters = false;
    for (var i = 0; i < list.length; i++) if (list[i].iso_3166_1 === REGION) here = list[i].release_dates || [];
    for (var j = 0; j < here.length; j++) {
      var t = Date.parse(here[j].release_date);
      if (!(t <= now)) continue;   // not out yet (or no date)
      if (here[j].type === 4) return false;
      if ((here[j].type === 2 || here[j].type === 3) && now - t < 120 * 86400000) theaters = true;
    }
    return theaters;
  }

  /**
   * Without a title in the TV's language TMDB answers with the original one, so a Korean series on a German TV reads
   * "닥터X: 하얀 마피아의 시대". Then the English title, when TMDB has one (one more request, only for those).
   */
  function title(p, o, done) {
    var field = p.kind === 'movie' ? 'title' : 'name', own = o[field] || p.title;
    p.title = own;
    if (I18N.lang === 'en' || !own || own !== o['original_' + field] || o.original_language === I18N.base
        || o.original_language === 'en') { done(); return; }
    tmdb('/' + p.kind + '/' + p.id + '?language=en-US', function (err, en) {
      if (!err && en && en[field]) p.title = en[field];
      done();
    });
  }

  /** TMDB's Animation genre (movies and shows: cartoons and anime), left out with Cartoons and anime off. */
  var ANIMATION = 16;

  function animated(o) {
    for (var i = 0; o.genre_ids && i < o.genre_ids.length; i++) if (o.genre_ids[i] === ANIMATION) return true;
    return false;
  }

  function addPick(list, o, kind) {
    if (!o.backdrop_path) return;
    if (Prefs.hideAnimation() && animated(o)) return;
    list.push({id: o.id, kind: kind, title: kind === 'movie' ? o.title : o.name, backdrop: o.backdrop_path, poster: o.poster_path || '', meta: '', app: null, detailed: false});
  }

  function keyOf(p) { return p.kind + ':' + p.id; }

  function alternate(out, seen, a, b, max) {
    for (var i = 0; i < Math.max(a.length, b.length) && out.length < max; i++) {
      if (i < a.length && !seen[keyOf(a[i])]) { seen[keyOf(a[i])] = true; out.push(a[i]); }
      if (i < b.length && out.length < max && !seen[keyOf(b[i])]) { seen[keyOf(b[i])] = true; out.push(b[i]); }
    }
  }

  /** Runs fn on each item one after the other (the TV's network is shared with what's playing). */
  function each(items, fn, done) {
    var i = 0;
    (function next() {
      if (i >= items.length) { done(); return; }
      fn(items[i++], next);
    })();
  }

  /** TMDB's discover terms for films on the TV's streaming apps: done(error, '&language=…&with_watch_providers=…'). */
  function onApps(done) {
    tmdb('/watch/providers/movie?language=' + lang() + '&watch_region=' + REGION, function (err, res) {
      if (err) { done(err); return; }
      var ids = [];
      for (var i = 0; res.results && i < res.results.length; i++) {
        var s = service(res.results[i].provider_name, res.results[i].provider_id);
        if (s && usable(s[1])) ids.push(res.results[i].provider_id);
      }
      if (!ids.length) { done(new Error("none of the TV's streaming apps are on TMDB (or switched on in Picks from)")); return; }
      done(null, '&language=' + lang() + '&watch_region=' + REGION + '&with_watch_monetization_types=flatrate&include_adult=false'
          + '&sort_by=popularity.desc&with_watch_providers=' + encodeURIComponent(ids.join('|'))
          + (Prefs.hideAnimation() ? '&without_genres=' + ANIMATION : ''));
    });
  }

  function fetchList(done) {
    onApps(function (err, common) {
      if (err) { done(err); return; }
      var hot = [], fresh = [];
      tmdb('/trending/movie/week?language=' + lang(), function (e, r) {
        var candidates = [];
        for (var j = 0; !e && j < r.results.length && j < 16; j++) addPick(candidates, r.results[j], 'movie');
        // Trending is only kept when it's on one of the TV's apps: the details say where.
        each(candidates, function (p, n) {
          details(p, function (de) { if (!de && p.app) hot.push(p); n(); });
        }, function () {
          trend = candidates.filter(function (p) { return p.detailed; });   // the Letterboxd card's Em alta: on the TV's apps or not
          tmdb('/discover/movie?vote_count.gte=30&primary_release_date.gte=' + day(-365) + '&primary_release_date.lte=' + day(0) + common, function (e1, r1) {
            for (var k = 0; !e1 && k < r1.results.length; k++) addPick(fresh, r1.results[k], 'movie');
            var list = [], seen = {};
            alternate(list, seen, hot, fresh, 24);
            if (!list.length) { done(new Error('TMDB returned no recommendations')); return; }
            picks = list;
            done(null);
          });
        });
      });
    });
  }

  /** Fetches the list when stale (6 h, a new period of the day, language, key or apps), then this hour's details. */
  function refreshRecs() {
    if (!KEY || fetchingRecs || !installed.length) return;
    var t = Date.now(), p = hourPeriod(new Date()), st = sourceStamp();
    if (st === stamp && failedAt && t - failedAt < 10 * 60000 && t >= failedAt) return;
    var stale = st !== stamp || p !== period || t - listAt > 6 * 3600000 || t < listAt || !picks.length || listLang !== I18N.lang;
    var wanted = all(), missing = false;
    for (var i = 0; i < wanted.length; i++) missing = missing || !wanted[i].detailed;
    if (!stale && !missing) return;
    fetchingRecs = true;
    stamp = st;
    function finish(err) {
      fetchingRecs = false;
      if (err) { recsError = err.message; failedAt = Date.now(); } else { recsError = ''; failedAt = 0; }
      saveRecs();
      changed();
    }
    function detailWanted() {
      var todo = all().filter(function (x) { return !x.detailed; });
      each(todo, function (x, next) { details(x, function () { next(); }); }, function () { finish(null); });
    }
    if (stale) {
      fetchList(function (err) {
        if (err) { finish(err); return; }
        listAt = Date.now();
        period = p;
        listLang = I18N.lang;
        detailWanted();
      });
    } else {
      detailWanted();
    }
  }

  /** This hour's films for the films panel (FILMS of them; the screensaver shows them too): the ones not detailed yet
   *  are fetched by refreshRecs. */
  var FILMS = 8;
  function all() { return now('movie', FILMS); }

  /** The films panel's list: this hour's films, detailed, on one of the TV's apps. */
  function films() { return all().filter(function (p) { return p.detailed && p.app && usable(p.app); }); }

  // MARK: - Letterboxd: friends' public diaries (letterboxd.com/<name>/rss/, about 200 KB each), each read at most every
  // 6 h and only while the Letterboxd card asks; the last 10 entries of each are kept.

  var LB = 'https://letterboxd.com/', feeds = stored('lbfeeds') || {}, feedAsking = {}, FEED_EVERY = 6 * 3600000;

  /** GET an XML document: done(error, document). */
  function getXml(url, done) {
    var x = new XMLHttpRequest(), over = false;
    x.open('GET', url, true);
    x.timeout = 15000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || over) return;
      over = true;
      if (x.status !== 200 || !x.responseXML) { done(new Error('HTTP ' + x.status)); return; }
      done(null, x.responseXML);
    };
    x.ontimeout = x.onerror = function () { if (!over) { over = true; done(new Error('no connection')); } };
    x.send();
  }

  function tagText(node, name) { var e = node.getElementsByTagName(name)[0]; return e ? e.textContent : ''; }

  /** A diary entry: the film (its TMDB id, title, year), the stars, when, the review's start, a small poster. */
  function diaryEntry(item, user) {
    var desc = tagText(item, 'description'), img = /<img src="([^"]+)"/.exec(desc);
    var review = desc.replace(/<p>\s*<img[^>]*>\s*<\/p>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    if (/^Watched on /.test(review)) review = '';   // a diary entry without a review
    return {user: user, id: +tagText(item, 'tmdb:movieId') || 0, title: tagText(item, 'letterboxd:filmTitle'), year: tagText(item, 'letterboxd:filmYear'),
      stars: parseFloat(tagText(item, 'letterboxd:memberRating')) || 0, at: Date.parse(tagText(item, 'pubDate')) || 0,
      review: review.length > 140 ? review.slice(0, 139) + '…' : review,
      poster: img ? img[1].replace(/-0-\d+-0-\d+-crop/, '-0-150-0-225-crop') : ''};   // Letterboxd's 150 px copy, not the 600 px one
  }

  function readFeed(user) {
    feedAsking[user] = true;
    getXml(LB + encodeURIComponent(user) + '/rss/', function (err, xml) {
      delete feedAsking[user];
      if (err) { feeds[user] = {at: Date.now(), items: (feeds[user] || {}).items || [], failed: true}; return; }   // again in 6 h
      var items = xml.getElementsByTagName('item'), out = [];
      for (var i = 0; i < items.length && out.length < 10; i++) {
        var e = diaryEntry(items[i], user);
        if (e.id && e.title) out.push(e);
      }
      feeds[user] = {at: Date.now(), items: out};
      store('lbfeeds', feeds);
      changed();
    });
  }

  /** The friends' latest entries, newest first; asks a stale diary again. */
  function friendsFeed() {
    var users = Prefs.lbFriends(), out = [];
    for (var i = 0; i < users.length; i++) {
      var f = feeds[users[i]];
      if ((!f || !fresh(f.at, FEED_EVERY)) && !feedAsking[users[i]]) readFeed(users[i]);
      if (f) out = out.concat(f.items);
    }
    return out.sort(function (a, b) { return b.at - a.at; });
  }

  /** A film by its TMDB id, detailed (one request when it isn't among the picks): done(film) or done(null). */
  var looked = {};
  function film(id, title, done) {
    var all = picks.concat(trend);
    for (var i = 0; i < all.length; i++) if (all[i].id === id && all[i].detailed) { done(all[i]); return; }
    if (looked[id]) { done(looked[id]); return; }
    var p = {id: id, kind: 'movie', title: title, backdrop: '', poster: '', meta: '', app: null, detailed: false};
    details(p, function (err) { if (!err) looked[id] = p; done(err ? null : p); });
  }

  // MARK: - Notes (MDBList): a film's Rotten Tomatoes, IMDb and Letterboxd scores, asked only for the film on screen
  // and the next one, kept a week per film (MDBList's free key: 1,000 requests a day).

  var MDB = 'https://api.mdblist.com', MKEY = Prefs.mdbKey(), notes = stored('notes') || {}, noting = {}, notesFailedAt = 0;
  var NOTES_KEPT = 7 * 86400000, NOTES_MAX = 300;

  /** {rt: 97, imdb: 8.2, lb: 4.3} (each when known), {} when MDBList has none, null while unknown. Asks when stale. */
  function note(id) {
    var n = notes[id];
    if (MKEY && (!n || !fresh(n.at, NOTES_KEPT)) && !noting[id] && !(notesFailedAt && fresh(notesFailedAt, 10 * 60000))) askNote(id);
    return n || null;
  }

  /** Asks MDBList for a film's notes, then done() (also when it failed). */
  function askNote(id, done) {
    done = done || function () {};
    noting[id] = true;
    get(MDB + '/tmdb/movie/' + id + '?apikey=' + encodeURIComponent(MKEY), {}, function (err, o) {
      delete noting[id];
      if (err && !/HTTP 404/.test(err.message)) { notesFailedAt = Date.now(); done(); return; }   // a bad key or no network: again in 10 min
      var n = {at: Date.now()}, list = (o && o.ratings) || [];
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (r.source === 'tomatoes' && r.value != null) { n.rt = r.value; n.rtv = r.votes || 0; }
        else if (r.source === 'imdb' && r.value != null) n.imdb = r.value;
        else if (r.source === 'letterboxd' && r.score != null) n.lb = Math.round(r.score / 2) / 10;   // MDBList's 0-100: 80 is 4.0 stars
      }
      notes[id] = n;
      var ids = Object.keys(notes);
      if (ids.length > NOTES_MAX) {   // the oldest go
        ids.sort(function (a, b) { return notes[a].at - notes[b].at; });
        for (var k = 0; k < ids.length - NOTES_MAX; k++) delete notes[ids[k]];
      }
      store('notes', notes);
      changed();
      done();
    });
  }

  /** The notes of these films, asked one after the other (the ones missing, stale, or without RT's review count). */
  function noteAll(films, done) {
    each(films, function (p, next) {
      var n = notes[p.id];
      if (!MKEY || (n && fresh(n.at, NOTES_KEPT) && (n.rt == null || n.rtv != null))) next();
      else askNote(p.id, next);
    }, done);
  }

  // MARK: - Rotten Tomatoes card: Recentes (MDBList's list of the films Certified Fresh in the last 90 days, newest
  // first) and Nos seus apps (TMDB's popular films of the last 3 years on the TV's apps, kept when RT gives them 75 %
  // or more from 80 reviews or more). Each tab is asked at most once a day, only while the card shows it.

  var RT_LIST = 14604, RT_ROWS = 8, rt = stored('rt') || {}, rtAsking = {}, rtFailedAt = {};   // tbotcotw/recent-certified-fresh

  function rtFilm(id, title, date) {
    return {id: id, kind: 'movie', title: title, year: (date || '').slice(0, 4), backdrop: '', poster: '', meta: '', app: null, detailed: false};
  }

  /** The films of the tab, newest first or best first, detailed (their app on the TV) with their notes. */
  function rtFetch(tab) {
    rtAsking[tab] = true;
    function finish(films) {
      delete rtAsking[tab];
      if (films) { rt[tab] = {at: Date.now(), lang: I18N.lang, films: films}; store('rt', rt); } else rtFailedAt[tab] = Date.now();
      changed();
    }
    function detailed(films) {
      each(films, function (p, next) { details(p, function () { next(); }); }, function () {
        finish(films.filter(function (p) { return p.detailed; }));
      });
    }
    if (tab === 'recent') {
      get(MDB + '/lists/' + RT_LIST + '/items?limit=100&apikey=' + encodeURIComponent(MKEY), {}, function (err, o) {
        if (err) { finish(null); return; }
        var today = day(0), films = ((o && o.movies) || []).filter(function (m) {   // not the ones still to come out
          return m.ids && m.ids.tmdb && m.release_date && m.release_date <= today;
        }).sort(function (a, b) { return (b.added_at || '') < (a.added_at || '') ? -1 : 1; }).slice(0, RT_ROWS).map(function (m) {   // the latest Certified Fresh first
          return rtFilm(m.ids.tmdb, m.title, m.release_date);
        });
        noteAll(films, function () { detailed(films); });
      });
      return;
    }
    onApps(function (err, common) {
      if (err) { finish(null); return; }
      tmdb('/discover/movie?vote_count.gte=100&primary_release_date.gte=' + day(-3 * 365) + '&primary_release_date.lte=' + day(0) + common, function (e, r) {
        if (e) { finish(null); return; }
        // One page of 20, so at most 20 notes; it stops once RT_ROWS pass Certified Fresh's rule for wide releases
        // (its top critics aren't checked).
        var films = (r.results || []).map(function (o) { return rtFilm(o.id, o.title, o.release_date); }), passed = [], i = 0;
        function good(p) { var n = notes[p.id]; return n && n.rt >= 75 && n.rtv >= 80; }
        (function next() {
          if (i >= films.length || passed.length >= RT_ROWS) {
            detailed(passed.sort(function (a, b) { return notes[b.id].rt - notes[a.id].rt || (b.year > a.year ? 1 : -1); }));
            return;
          }
          var p = films[i++];
          noteAll([p], function () { if (good(p)) passed.push(p); next(); });
        })();
      });
    });
  }

  /** A tab's films ('recent' or 'apps'): null until the first answer. Asks again after a day (10 min after a failure). */
  function rtFilms(tab) {
    var c = rt[tab];
    if (KEY && MKEY && (!c || !fresh(c.at, 86400000) || c.lang !== I18N.lang) && !rtAsking[tab]
        && !(rtFailedAt[tab] && fresh(rtFailedAt[tab], 10 * 60000))) rtFetch(tab);
    return c ? c.films : null;
  }

  // MARK: - Formatting

  function fmt(v, digits) {
    // Old WebKit (Tizen 2) has no Intl: English separators there.
    if (typeof Intl === 'undefined') return v.toFixed(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    try { return v.toLocaleString(I18N.locale(), {minimumFractionDigits: digits, maximumFractionDigits: digits}); } catch (e) { return v.toFixed(digits); }
  }

  var SYMBOLS = {USD: '$', BRL: 'R$ ', EUR: '€', GBP: '£', JPY: '¥'};

  // MARK: - Sports: the next games of a few football teams (ESPN) and of a few LoL and Valorant leagues (Liquipedia)

  /** The favorite teams with their own ESPN schedule (an id). Esports favorites come with their wiki's matches. */
  function teamFavs() {
    return Prefs.favTeams().filter(function (t) { return t.id && !kindOf(t.kind).wiki; });
  }

  function kindOf(kind) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].kind === kind) return CATALOG[i]; return {}; }
  var SPORTS_EVERY = 3 * 3600000;   // games move rarely; a failed source tries again, alone, after 30 minutes
  // {at, full (last run of every source), failed ({source: true} to try again), games: [{t, a, b (none for a race), aId | aLogo,
  // bId | bLogo, league, kind, group}]}; again: the championships changed meanwhile
  var sports = stored('sports2'), fetchingSports = false, sportsAgain = false;
  if (sports && !Array.isArray(sports.games)) sports = null;   // a stored value from elsewhere or an older version
  // The championships the games card can follow, the ten most watched of each game (Home Settings → Next games picks
  // them). Football from ESPN (its league ids); LoL and Valorant from Liquipedia (its tournament pages, any year).
  var CATALOG = [
    {kind: 'football', sym: 'soccer', tab: 0, sport: 'soccer', leagues: [
      {id: 'uefa.champions', name: 'UEFA Champions League', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/2.png&w=64&h=64'},
      {id: 'eng.1', name: 'Premier League', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/23.png&w=64&h=64'},
      {id: 'esp.1', name: 'LALIGA', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/15.png&w=64&h=64'},
      {id: 'bra.1', name: 'Campeonato Brasileiro Série A', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/85.png&w=64&h=64'},
      {id: 'ita.1', name: 'Serie A', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/12.png&w=64&h=64'},
      {id: 'ger.1', name: 'Bundesliga', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/10.png&w=64&h=64'},
      {id: 'fra.1', name: 'Ligue 1', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/9.png&w=64&h=64'},
      {id: 'conmebol.libertadores', name: 'CONMEBOL Libertadores', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/58.png&w=64&h=64'},
      {id: 'uefa.europa', name: 'UEFA Europa League', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/2310.png&w=64&h=64'},
      {id: 'bra.copa_do_brazil', name: 'Copa do Brasil', logo: 'https://a.espncdn.com/combiner/i?img=/i/leaguelogos/soccer/500-dark/528.png&w=64&h=64'}]},
    {kind: 'basketball', sym: 'basketball', tab: 0, sport: 'basketball', leagues: [
      {id: 'nba', name: 'NBA', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/nba.png&w=64&h=64'},
      {id: 'nbb', name: 'NBB', logo: 'https://a.espncdn.com/combiner/i?img=/guid/d02b6f44-1e24-3aae-ac0f-1b5d89334bf1/logos/default-dark.png&w=64&h=64'},
      {id: 'wnba', name: 'WNBA', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/wnba.png&w=64&h=64'},
      {id: 'euroleague', name: 'EuroLeague', logo: 'https://r2.thesportsdb.com/images/media/league/badge/7xjtuy1554397263.png/tiny'},
      {id: 'mens-college-basketball', name: 'NCAA (M)', logo: 'https://a.espncdn.com/combiner/i?img=/redesign/assets/img/icons/NCAASports_MensBasketball.png&w=64&h=64'},
      {id: 'womens-college-basketball', name: 'NCAA (W)', logo: 'https://a.espncdn.com/combiner/i?img=/redesign/assets/img/icons/NCAASports_WomensBasketball.png&w=64&h=64'},
      {id: 'nbl', name: 'NBL', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/nbl.png&w=64&h=64'},
      {id: 'nba-development', name: 'NBA G League', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500/nba_gleague.png&w=64&h=64'}]},
    {kind: 'volleyball', sym: 'volleyball', tab: 0, sport: 'volleyball', leagues: [
      {id: 'tsdb.4544', tsdb: '4544', name: 'SuperLega (Itália)', logo: 'https://r2.thesportsdb.com/images/media/league/badge/vydgs81785498499.png/tiny'},
      {id: 'tsdb.4584', tsdb: '4584', name: 'Serie A1 (Itália, feminino)', logo: 'https://r2.thesportsdb.com/images/media/league/badge/y0k0rw1555615564.png/tiny'},
      {id: 'tsdb.5619', tsdb: '5619', name: 'PlusLiga (Polônia)', logo: 'https://r2.thesportsdb.com/images/media/league/badge/n0zkno1746542488.png/tiny'},
      {id: 'tsdb.4543', tsdb: '4543', name: 'Efeler Ligi (Turquia)', logo: 'https://r2.thesportsdb.com/images/media/league/badge/o6t0nn1555008684.png/tiny'},
      {id: 'tsdb.5613', tsdb: '5613', name: 'EuroVolley', logo: 'https://r2.thesportsdb.com/images/media/league/badge/osy9q41746710845.png/tiny'},
      {id: 'tsdb.5848', tsdb: '5848', name: 'European Golden League', logo: 'https://r2.thesportsdb.com/images/media/league/badge/f6jqu81773062328.png/tiny'},
      {id: 'tsdb.5849', tsdb: '5849', name: 'European Golden League (W)', logo: 'https://r2.thesportsdb.com/images/media/league/badge/2dta9j1773062294.png/tiny'},
      {id: 'tsdb.5614', tsdb: '5614', name: 'CEV Challenge Cup', logo: 'https://r2.thesportsdb.com/images/media/league/badge/9rc3jm1746458666.png/tiny'},
      {id: 'womens-college-volleyball', name: 'NCAA (W)', logo: 'https://a.espncdn.com/combiner/i?img=/redesign/assets/img/icons/sports-volleyball-solid.png&w=64&h=64'}]},
    {kind: 'tennis', sym: 'tennis', tab: 0, sport: 'tennis', leagues: [
      {id: 'atp', name: 'ATP', logo: 'https://r2.thesportsdb.com/images/media/league/badge/q7aej51769857150.png/tiny'},
      {id: 'wta', name: 'WTA', logo: 'https://r2.thesportsdb.com/images/media/league/badge/bddhun1768230678.png/tiny'}]},
    {kind: 'amfootball', sym: 'amfootball', tab: 0, sport: 'football', leagues: [
      {id: 'nfl', name: 'NFL', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/nfl.png&w=64&h=64'},
      {id: 'college-football', name: 'NCAA', logo: 'https://a.espncdn.com/combiner/i?img=/redesign/assets/img/icons/NCAASports_Football.png&w=64&h=64'},
      {id: 'cfl', name: 'CFL', logo: 'https://r2.thesportsdb.com/images/media/league/badge/ffypv51488739128.png/tiny'},
      {id: 'ufl', name: 'UFL', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500-dark/ufl.png&w=64&h=64'}]},
    // flat: a section of its own on the games page, its series one by one (no regions)
    {kind: 'motorsport', sym: 'motorsport', tab: 0, sport: 'racing', flat: true, leagues: [
      {id: 'f1', name: 'Fórmula 1', logo: 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500/f1.png&w=64&h=64'},
      {id: 'irl', name: 'IndyCar', logo: 'https://a.espncdn.com/combiner/i?img=/i/espn/teamlogos/500/indycar_series.png&w=64&h=64'},
      {id: 'nascar-premier', name: 'NASCAR Cup Series', logo: 'https://r2.thesportsdb.com/images/media/league/badge/spqryk1581101437.png/tiny'},
      {id: 'tsdb.4407', tsdb: '4407', name: 'MotoGP', logo: ''},
      {id: 'tsdb.4371', tsdb: '4371', name: 'Fórmula E', logo: ''},
      {id: 'tsdb.4413', tsdb: '4413', name: 'WEC', logo: ''},
      {id: 'tsdb.4409', tsdb: '4409', name: 'WRC', logo: ''},
      {id: 'stockcar', name: 'Stock Car', wikipedia: 'Stock_Car_Pro_Series', logo: ''}]},
    {kind: 'gymnastics', sym: 'gymnastics', tab: 0, flat: true, leagues: [
      // names in the language of the moment (a getter: the catalog is made before the language is set)
      {id: 'gym.wag', gym: 'WAG', get name() { return tr('Artistic, women'); }, logo: ''},
      {id: 'gym.mag', gym: 'MAG', get name() { return tr('Artistic, men'); }, logo: ''},
      {id: 'gym.rg', gym: 'Rhythmic', get name() { return tr('Rhythmic'); }, logo: ''}]},
    {kind: 'lol', sym: 'lol', tab: 1, title: 'League of Legends', wiki: 'leagueoflegends', leagues: [
      {id: 'worlds', name: 'Worlds', match: /^World Championship\/\d{4}\//, logo: 'https://liquipedia.net/commons/images/thumb/7/7b/League_of_Legends_Worlds_darkmode.png/64px-League_of_Legends_Worlds_darkmode.png', watch: 'Twitch riotgames · YouTube LoL Esports'},
      {id: 'msi', name: 'MSI', match: /^Mid-Season Invitational\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/5/5b/Mid-Season_Invitational_2026_darkmode.png/120px-Mid-Season_Invitational_2026_darkmode.png', watch: 'Twitch riotgames · YouTube LoL Esports'},
      {id: 'firststand', name: 'First Stand', match: /^First Stand Tournament\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/4/46/First_Stand_Tournament_icon_allmode.png/64px-First_Stand_Tournament_icon_allmode.png', watch: 'Twitch riotgames · YouTube LoL Esports'},
      {id: 'lck', name: 'LCK', match: /^LCK\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/a/a9/LCK_2021_darkmode.png/64px-LCK_2021_darkmode.png', watch: 'Twitch lck · YouTube LCK'},
      {id: 'lpl', name: 'LPL', match: /^LPL\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/a/aa/LPL_2024_darkmode.png/120px-LPL_2024_darkmode.png', watch: 'Twitch lpl'},
      {id: 'lec', name: 'LEC', match: /^LEC\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/f/f0/LEC_darkmode.png/64px-LEC_darkmode.png', watch: 'Twitch lec · YouTube LEC'},
      {id: 'lcs', name: 'LCS', match: /^LCS\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/3/3e/LCS_2021_icon.png', watch: 'Twitch lcs · YouTube LCS'},
      {id: 'cblol', name: 'CBLOL', match: /^CBLOL\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/4/49/CBLOL_2021_icon_darkmode.png/64px-CBLOL_2021_icon_darkmode.png', watch: 'Twitch cblol · YouTube CBLOL'},
      {id: 'lcp', name: 'LCP', match: /^LCP\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/6/66/League_of_Legends_Championship_Pacific_icon_darkmode.png/73px-League_of_Legends_Championship_Pacific_icon_darkmode.png'},
      {id: 'lolewc', name: 'Esports World Cup', match: /^Esports World Cup\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'}]},
    {kind: 'valorant', sym: 'valorant', tab: 1, title: 'Valorant', wiki: 'valorant', leagues: [
      {id: 'vctchampions', name: 'VCT Champions', match: /^VCT\/\d{4}\/Champions\b/, logo: 'https://liquipedia.net/commons/images/thumb/a/ae/VCT_Champions_icon_allmode.png/64px-VCT_Champions_icon_allmode.png', watch: 'Twitch valorant · YouTube VALORANT Esports'},
      {id: 'vctmasters', name: 'VCT Masters', match: /^VCT\/\d{4}\/Stage \d\/Masters\b/, logo: 'https://liquipedia.net/commons/images/thumb/7/7e/VCT_Masters_2026_allmode.png/120px-VCT_Masters_2026_allmode.png', watch: 'Twitch valorant · YouTube VALORANT Esports'},
      {id: 'vctamericas', name: 'VCT Americas', match: /^VCT\/\d{4}\/Americas League\b/, logo: 'https://liquipedia.net/commons/images/thumb/0/09/VCT_2023_Americas_League_allmode.png/64px-VCT_2023_Americas_League_allmode.png', watch: 'Twitch valorant_americas'},
      {id: 'vctemea', name: 'VCT EMEA', match: /^VCT\/\d{4}\/EMEA League\b/, logo: 'https://liquipedia.net/commons/images/thumb/3/31/VCT_EMEA_League_Stage_2_full_darkmode.png/150px-VCT_EMEA_League_Stage_2_full_darkmode.png', watch: 'Twitch valorant_emea'},
      {id: 'vctpacific', name: 'VCT Pacific', match: /^VCT\/\d{4}\/Pacific League\b/, logo: 'https://liquipedia.net/commons/images/thumb/5/5e/VCT_Pacific_League_Stage_2_full_allmode.png/120px-VCT_Pacific_League_Stage_2_full_allmode.png', watch: 'Twitch valorant_pacific'},
      {id: 'vctchina', name: 'VCT China', match: /^VCT\/\d{4}\/China League\b/, logo: 'https://liquipedia.net/commons/images/thumb/e/ee/VCT_CN_Stage_2_allmode.png/120px-VCT_CN_Stage_2_allmode.png'},
      {id: 'gamechangers', name: 'Game Changers Championship', match: /^VCT\/\d{4}\/Game Changers Championship\b/, logo: 'https://liquipedia.net/commons/images/thumb/1/1e/VCT_Game_Changers_Championship_darkmode.png/120px-VCT_Game_Changers_Championship_darkmode.png'},
      {id: 'vclbrazil', name: 'Challengers Brasil', match: /^VCL\/\d{4}\/Brazil\b/, logo: 'https://liquipedia.net/commons/images/thumb/f/fb/VALORANT_Challengers_Brazil_2026_allmode.png/120px-VALORANT_Challengers_Brazil_2026_allmode.png'},
      {id: 'vclna', name: 'Challengers North America', match: /^VCL\/\d{4}\/North America\b/, logo: 'https://liquipedia.net/commons/images/thumb/2/27/VALORANT_Challengers_North_America_darkmode.png/120px-VALORANT_Challengers_North_America_darkmode.png'},
      {id: 'valewc', name: 'Esports World Cup', match: /^Esports World Cup\/\d{4}\b/, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'}]},
    {kind: 'cs2', sym: 'cs2', tab: 1, title: 'Counter-Strike 2', wiki: 'counterstrike', leagues: [
      {id: 'cs2major', name: 'Major', match: /\bMajor\b/, logo: ''},
      {id: 'iem', name: 'IEM', match: /^Intel Extreme Masters\//, logo: 'https://liquipedia.net/commons/images/thumb/4/4d/Intel_Extreme_Masters_2022_icon_allmode.png/64px-Intel_Extreme_Masters_2022_icon_allmode.png', watch: 'Twitch eslcs · YouTube ESL Counter-Strike'},
      {id: 'blast', name: 'BLAST', match: /^BLAST\//, logo: 'https://liquipedia.net/commons/images/thumb/0/0f/BLAST_Premier_2026_icon_darkmode.png/100px-BLAST_Premier_2026_icon_darkmode.png', watch: 'Twitch blastpremier'},
      {id: 'eslpro', name: 'ESL Pro League', match: /^ESL\/Pro League\//, logo: 'https://liquipedia.net/commons/images/thumb/5/50/ESL_Pro_League_2019_new_darkmode.png/150px-ESL_Pro_League_2019_new_darkmode.png', watch: 'Twitch eslcs · YouTube ESL Counter-Strike'},
      {id: 'pgl', name: 'PGL', match: /^PGL\//, logo: 'https://liquipedia.net/commons/images/thumb/7/78/PGL_Astana_2026_icon_darkmode.png/100px-PGL_Astana_2026_icon_darkmode.png', watch: 'Twitch pgl'},
      {id: 'cs2ewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'},
      {id: 'gamersclub', name: 'Gamers Club', match: /^Gamers Club\//, logo: ''},
      {id: 'fissurecs', name: 'FISSURE', match: /^FISSURE\//, logo: 'https://liquipedia.net/commons/images/thumb/e/ee/FISSURE_2024_icon_darkmode.png/64px-FISSURE_2024_icon_darkmode.png'},
      {id: 'thunderpick', name: 'Thunderpick World Championship', match: /^Thunderpick World Championship\//, logo: 'https://liquipedia.net/commons/images/thumb/1/1f/Thunderpick_World_Championship_2025_icon_darkmode.png/64px-Thunderpick_World_Championship_2025_icon_darkmode.png'},
      {id: 'eslchallenger', name: 'ESL Challenger', match: /^ESL\/Challenger/, logo: 'https://liquipedia.net/commons/images/thumb/e/e6/ESL_Challenger_League_icon_darkmode.png/100px-ESL_Challenger_League_icon_darkmode.png'}]},
    {kind: 'dota2', sym: 'dota2', tab: 1, title: 'Dota 2', wiki: 'dota2', leagues: [
      {id: 'ti', name: 'The International', match: /^The International\//, logo: 'https://liquipedia.net/commons/images/thumb/e/ec/The_International_2023_darkmode.png/120px-The_International_2023_darkmode.png', watch: 'Twitch dota2ti'},
      {id: 'dotaewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'},
      {id: 'dreamleague', name: 'DreamLeague', match: /^DreamLeague\/Season/, logo: 'https://liquipedia.net/commons/images/thumb/1/10/DreamLeague_2023_icon_darkmode.png/64px-DreamLeague_2023_icon_darkmode.png', watch: 'Twitch esl_dota2'},
      {id: 'wallachia', name: 'PGL Wallachia', match: /^PGL\/Wallachia/, logo: 'https://liquipedia.net/commons/images/thumb/0/0c/PGL_Wallachia_icon_allmode.png/64px-PGL_Wallachia_icon_allmode.png', watch: 'Twitch pgl_dota2'},
      {id: 'blastslam', name: 'BLAST Slam', match: /^BLAST\/Slam/, logo: ''},
      {id: 'eslone', name: 'ESL One', match: /^ESL One\//, logo: 'https://liquipedia.net/commons/images/thumb/d/de/ESL_One_2025_icon_darkmode.png/64px-ESL_One_2025_icon_darkmode.png', watch: 'Twitch esl_dota2'},
      {id: 'fissuredota', name: 'FISSURE', match: /^FISSURE\//, logo: 'https://liquipedia.net/commons/images/thumb/e/ee/FISSURE_2024_icon_darkmode.png/64px-FISSURE_2024_icon_darkmode.png'},
      {id: 'dacha', name: 'BetBoom Dacha', match: /^BetBoom Dacha\//, logo: 'https://liquipedia.net/commons/images/thumb/9/9a/BetBoom_Dacha_icon_allmode.png/120px-BetBoom_Dacha_icon_allmode.png'},
      {id: 'epl', name: 'EPL', match: /^EPL\//, logo: 'https://liquipedia.net/commons/images/thumb/6/61/EPL_2026_darkmode.png/100px-EPL_2026_darkmode.png'},
      {id: 'cct', name: 'CCT', match: /^CCT\//, logo: 'https://liquipedia.net/commons/images/thumb/8/8f/CCT_Contenders_icon_allmode.png/64px-CCT_Contenders_icon_allmode.png'}]},
    {kind: 'r6', sym: 'r6', tab: 1, title: 'Rainbow Six Siege', wiki: 'rainbowsix', leagues: [
      {id: 'six', name: 'Six Invitational', match: /^Six Invitational\//, logo: 'https://liquipedia.net/commons/images/thumb/6/6c/Six_Invitational_darkmode.png/120px-Six_Invitational_darkmode.png', watch: 'Twitch rainbow6'},
      {id: 'r6major', name: 'Major', match: /\bMajor\b/, logo: 'https://liquipedia.net/commons/images/thumb/a/a8/BLAST_R6_Major_darkmode.png/100px-BLAST_R6_Major_darkmode.png', watch: 'Twitch rainbow6'},
      {id: 'r6ewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'},
      {id: 'r6sa', name: 'South America League', match: /^(South America|Brazil) League\//, logo: ''},
      {id: 'r6eu', name: 'Europe MENA League', match: /^Europe MENA League\/\d{4}/, logo: 'https://liquipedia.net/commons/images/8/86/Rainbow_Six_Siege_-_European_League_darkmode.png'},
      {id: 'r6na', name: 'North America League', match: /^North America League\/\d{4}/, logo: 'https://liquipedia.net/commons/images/thumb/1/12/Rainbow_Six_Siege_North_American_League_allmode.png/120px-Rainbow_Six_Siege_North_American_League_allmode.png'},
      {id: 'r6apac', name: 'Asia Pacific League', match: /^Asia Pacific League\//, logo: ''},
      {id: 'r6cn', name: 'CN League', match: /^CN League\//, logo: ''},
      {id: 'r6challenger', name: 'Challenger League', match: /^Challenger League\//, logo: 'https://liquipedia.net/commons/images/thumb/7/78/Challenger_League_2026_icon_allmode.png/100px-Challenger_League_2026_icon_allmode.png'}]},
    {kind: 'mlbb', sym: 'mlbb', tab: 1, title: 'Mobile Legends', wiki: 'mobilelegends', leagues: [
      {id: 'mworld', name: 'M World Championship', match: /^M\d+ World Championship/, logo: 'https://liquipedia.net/commons/images/b/b1/M8_World_Championship_icon_allmode.png'},
      {id: 'msc', name: 'MSC', match: /^MSC\//, logo: 'https://liquipedia.net/commons/images/thumb/d/d4/MLBB_MSC_Yearless_darkmode.png/120px-MLBB_MSC_Yearless_darkmode.png'},
      {id: 'mplid', name: 'MPL Indonesia', match: /^MPL\/Indonesia\//, logo: 'https://liquipedia.net/commons/images/thumb/b/b6/MPL_Indonesia_2025_allmode.png/64px-MPL_Indonesia_2025_allmode.png'},
      {id: 'mplph', name: 'MPL Philippines', match: /^MPL\/Philippines\//, logo: 'https://liquipedia.net/commons/images/thumb/5/52/MPL_Philippines_Season_15_allmode.png/64px-MPL_Philippines_Season_15_allmode.png'},
      {id: 'mplmy', name: 'MPL Malaysia', match: /^MPL\/Malaysia\//, logo: 'https://liquipedia.net/commons/images/thumb/3/3c/MPL_Malaysia_2025_allmode.png/64px-MPL_Malaysia_2025_allmode.png'},
      {id: 'mplsg', name: 'MPL Singapore', match: /^MPL\/Singapore\//, logo: 'https://liquipedia.net/commons/images/thumb/d/d4/MPL_Singapore_2025_allmode.png/120px-MPL_Singapore_2025_allmode.png'},
      {id: 'mplkh', name: 'MPL Cambodia', match: /^MPL\/Cambodia\//, logo: 'https://liquipedia.net/commons/images/thumb/9/95/MPL_Cambodia_2025_allmode.png/64px-MPL_Cambodia_2025_allmode.png'},
      {id: 'mplmena', name: 'MPL MENA', match: /^MPL\/MENA\//, logo: 'https://liquipedia.net/commons/images/thumb/0/0e/MPL_MENA_2025_allmode.png/100px-MPL_MENA_2025_allmode.png'},
      {id: 'mcc', name: 'MLBB Continental Championships', match: /^MLBB Continental Championships\//, logo: ''},
      {id: 'mwi', name: 'Women\'s Invitational', match: /Women's Invitational/, logo: 'https://liquipedia.net/commons/images/thumb/2/26/MLBB_Women_Invitational_allmode.png/100px-MLBB_Women_Invitational_allmode.png'}]},
    {kind: 'rocketleague', sym: 'rocketleague', tab: 1, title: 'Rocket League', wiki: 'rocketleague', leagues: [
      {id: 'rlcsworlds', name: 'RLCS World Championship', match: /^Rocket League Championship Series\/\d{4}\/World Championship/, logo: 'https://liquipedia.net/commons/images/thumb/5/57/RLCS_2024_World_Championship_darkmode.png/120px-RLCS_2024_World_Championship_darkmode.png', watch: 'Twitch rocketleague'},
      {id: 'rlcsmajor', name: 'RLCS Majors', match: /^Rocket League Championship Series\/\d{4}\/[^/]+ Major/, logo: 'https://liquipedia.net/commons/images/thumb/6/62/RLCS_2026_BOSTON_MAJOR_darkmode.png/120px-RLCS_2026_BOSTON_MAJOR_darkmode.png', watch: 'Twitch rocketleague'},
      {id: 'rlcs', name: 'RLCS', match: /^Rocket League Championship Series\//, logo: 'https://liquipedia.net/commons/images/thumb/5/55/RLCS_2025_darkmode.png/120px-RLCS_2025_darkmode.png', watch: 'Twitch rocketleague'},
      {id: 'rlewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: 'https://liquipedia.net/commons/images/thumb/5/5f/Esports_World_Cup_icon_darkmode.png/64px-Esports_World_Cup_icon_darkmode.png'}]},
    {kind: 'overwatch', sym: 'overwatch', tab: 1, title: 'Overwatch', wiki: 'overwatch', leagues: [
      {id: 'owcs', name: 'OWCS', match: /^Overwatch Champions Series\//, logo: '', watch: 'YouTube Overwatch Esports'},
      {id: 'owfaceit', name: 'FACEIT League', match: /^FACEIT League\//, logo: ''},
      {id: 'owewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: ''}]},
    {kind: 'callofduty', sym: 'callofduty', tab: 1, title: 'Call of Duty', wiki: 'callofduty', leagues: [
      {id: 'cdl', name: 'Call of Duty League', match: /^Call of Duty League\//, logo: '', watch: 'YouTube Call of Duty League'},
      {id: 'codm', name: 'CoD Mobile', match: /^CODM\//, logo: ''},
      {id: 'codewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: ''}]},
    // PUBG's and Free Fire's matches are lobbies of many teams: a row a day for each stage (esportsGames)
    {kind: 'pubg', sym: 'pubg', tab: 1, title: 'PUBG', wiki: 'pubg', leagues: [
      {id: 'pgs', name: 'PUBG Global Series', match: /^PUBG Global Series\//, logo: '', watch: 'YouTube PUBG Esports'},
      {id: 'pgc', name: 'PUBG Global Championship', match: /^PUBG Global Championship\//, logo: ''},
      {id: 'pnc', name: 'PUBG Nations Cup', match: /^PUBG Nations Cup\//, logo: ''}]},
    {kind: 'freefire', sym: 'freefire', tab: 1, title: 'Free Fire', wiki: 'freefire', leagues: [
      {id: 'ffws', name: 'Free Fire World Series', match: /^Free Fire World Series\//, logo: '', watch: 'YouTube Free Fire Esports'},
      {id: 'lbff', name: 'LBFF', match: /^(Liga Brasileira de Free Fire|LBFF)\b/, logo: ''},
      {id: 'ffcm', name: 'Free Fire Clash Masters', match: /^Free Fire Clash Masters\//, logo: ''},
      {id: 'ffasia', name: 'Free Fire MAX Asia Invitational', match: /^Free Fire MAX Asia Invitational\//, logo: ''}]},
    // Fortnite's wiki has no list of matches: its tournaments' table (Portal:Tournaments), each with its days (portalGames)
    {kind: 'fortnite', sym: 'fortnite', tab: 1, title: 'Fortnite', wiki: 'fortnite', portal: true, leagues: [
      {id: 'fncs', name: 'FNCS', match: /^Fortnite Champion Series\//, logo: '', watch: 'Twitch fortnite'},
      {id: 'fnewc', name: 'Esports World Cup', match: /^Esports World Cup\//, logo: ''}]}
  ];

  /** "2026-11-05T22:30Z" (ESPN, no seconds: old WebKit may not parse it) → epoch ms. */
  function utc(iso) {
    var m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(iso || '');
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : 0;
  }

  /** A team's next two games (ESPN's schedule, every competition). */
  function teamGames(body, team, kind) {
    if (!body || !Array.isArray(body.events)) throw new Error('empty');   // an error page: the old games stay
    var out = [], ev = body.events;
    for (var i = 0; i < ev.length && out.length < 2; i++) {
      var c = ev[i].competitions && ev[i].competitions[0], teams = (c && c.competitors) || [];
      if (teams.length !== 2 || (c.status && c.status.type && c.status.type.state === 'post')) continue;
      if (teams[0].homeAway === 'away') teams = [teams[1], teams[0]];
      out.push({t: utc(ev[i].date), a: teams[0].team.shortDisplayName, b: teams[1].team.shortDisplayName,
        aId: kind === 'football' ? teams[0].team.id : '', bId: kind === 'football' ? teams[1].team.id : '',   // ids: football's logos
        aLogo: teamLogo(teams[0].team), bLogo: teamLogo(teams[1].team),
        league: leagueName(ev[i].league), kind: kind || 'football', group: team});
    }
    return out;
  }

  /** A team's logo in a schedule (other sports than football have no logo by id on our side). */
  function teamLogo(t) { return espnSmall((t.logos && t.logos[0] && t.logos[0].href) || t.logo || ''); }

  /** The championship's full name: "Campeonato Brasileiro" plus its division ("Série A"), "Copa do Brasil". */
  function leagueName(l) {
    if (!l) return '';
    var name = l.name || l.shortName || '', division = /\.\d$/.test(l.slug || l.abbreviation || '') ? l.shortName || '' : '';
    return division && name.indexOf(division) < 0 ? name + ' ' + division : name;
  }

  /** A football championship's games in the next three weeks, every one (ESPN's scoreboard, about 15 KB gzipped). */
  function leagueGames(body, game, id) {
    if (!body || !Array.isArray(body.sports)) throw new Error('empty');
    var league = body.sports[0] && body.sports[0].leagues && body.sports[0].leagues[0];
    var out = [], ev = (league && league.events) || [];
    for (var i = 0; i < ev.length; i++) {
      var teams = ev[i].competitors || [], g = {t: utc(ev[i].date), league: leagueName(league), kind: game.kind, group: id};
      // Where to watch, when ESPN knows (US sports, with the US channels): national ones first, three at most.
      var tv = (ev[i].broadcasts || []).slice().sort(function (x, y) { return (y.isNational ? 1 : 0) - (x.isNational ? 1 : 0); });
      if (tv.length) { g.watch = tv.slice(0, 3).map(function (b) { return b.shortName || b.name; }).join(' · '); g.watchIn = tv[0].region || ''; }
      if (ev[i].status === 'post') continue;
      if (teams.length === 2) {   // a match: home first; tennis players, with their country's flag
        if (teams[0].homeAway === 'away') teams = [teams[1], teams[0]];
        g.a = teams[0].shortDisplayName || teams[0].displayName;
        g.b = teams[1].shortDisplayName || teams[1].displayName;
        g.aLogo = espnSmall(teams[0].logo);
        g.bLogo = espnSmall(teams[1].logo);
      } else if (!teams.length && ev[i].name) g.a = ev[i].name;   // a race: its name
      else continue;
      out.push(g);
    }
    return out;
  }

  /** ESPN's 500 px logo, asked at 96 px. */
  function espnSmall(url) {
    var m = /^https?:\/\/a\.espncdn\.com(\/[^?]+)$/.exec(url || '');
    return m ? 'https://a.espncdn.com/combiner/i?img=' + m[1] + '&w=96&h=96' : url || '';
  }

  // TheSportsDB's free key blocks after about 10 calls in a burst: one every 2 s.
  var tsdbNext = 0;
  function tsdbGet(id, done) {
    if (tsdbNext > Date.now() + 120000) tsdbNext = 0;   // the clock stepped back
    var wait = Math.max(0, tsdbNext - Date.now());
    tsdbNext = Date.now() + wait + 2000;
    setTimeout(function () { get('https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=' + id, {}, done); }, wait);
  }

  /** A volleyball league's next game (TheSportsDB's free key: one game per league). */
  function tsdbGames(body, game, id, name) {
    if (!body || body.events === undefined) throw new Error('empty');   // no games is {events: null}
    var out = [], ev = body.events || [];
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], t = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(e.strTimestamp || '');
      if (!t || !(e.strHomeTeam || e.strEvent)) continue;
      // a race (MotoGP, WEC): its name, no teams; at 00:00 its hour isn't known yet: the day only
      var race = !e.strHomeTeam, allDay = race && +t[4] === 0 && +t[5] === 0;
      out.push({t: allDay ? new Date(+t[1], t[2] - 1, +t[3]).getTime() : Date.UTC(+t[1], t[2] - 1, +t[3], +t[4], +t[5]),
        a: race ? e.strEvent : e.strHomeTeam, b: race ? '' : e.strAwayTeam,
        aLogo: e.strHomeTeamBadge ? e.strHomeTeamBadge + '/tiny' : '', bLogo: e.strAwayTeamBadge ? e.strAwayTeamBadge + '/tiny' : '',
        league: name, kind: game.kind, group: id, allDay: allDay});
    }
    return out;
  }

  // Calendars with the day only (allDay): a Wikipedia season page's table, and gym-scores' meets (MIT, updated every
  // few weeks). Each kept 12 hours.
  var CAL_EVERY = 12 * 3600000, MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec';

  /** A league's days from its calendar: done(err, games). */
  function calGames(game, league, done) {
    var key = 'cal.' + league.id, kept = stored(key);
    if (kept && fresh(kept.at, CAL_EVERY)) { done(null, kept.games); return; }
    (league.wikipedia ? wikipediaCal : gymCal)(game, league, function (err, games) {
      // A calendar that isn't there (gym-scores in January): the old one, asked again in an hour, and it fails no run.
      if (err) { games = (kept && kept.games) || []; store(key, {at: Date.now() - CAL_EVERY + 3600000, games: games}); }
      else store(key, {at: Date.now(), games: games});
      done(null, games);
    });
  }

  /** Local midnight of a day ("17", "Oct" or "October", 2026); NaN for a month it doesn't know. */
  function dayAt(d, month, year) {
    var m = String(month).length < 3 ? -1 : MONTHS.indexOf(String(month).slice(0, 3));
    return m < 0 || m % 4 ? NaN : new Date(year, m / 4, +d).getTime();
  }

  /** Over before since: a game 2 hours after its start; a day-only one (allDay) the day after its last day. */
  function gone(g, since) { return g.allDay ? (g.until || g.t) + 86400000 + 2 * 3600000 < since : g.t < since; }

  /** In the next 3 weeks, or still on (a meet of several days). */
  function soon(t, until) { var now = Date.now(); return (until || t) >= now - 86400000 && t <= now + 21 * 86400000; }

  /** The season's page ("2026 Stock Car Pro Series"), its calendar's rows: each round's circuit and its last day. */
  function wikipediaCal(game, league, done) {
    var year = new Date().getFullYear(), page = year + '_' + league.wikipedia;
    get('https://en.wikipedia.org/w/api.php?action=parse&page=' + page + '&prop=wikitext&format=json&formatversion=2&origin=*', {},
      parsed(function (body) {
        var text = (body && body.parse && body.parse.wikitext) || '', at = text.search(/==\s*(Calendar|Schedule)\s*==/), out = [];
        if (at < 0) throw new Error('no calendar');
        text.slice(at).split(/\n\|\}/)[0].split(/\n\|-/).forEach(function (row) {
          var round = /^\s*!\s*(\d+)/m.exec(row), place = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(row);
          var day = /(\d{1,2})\s+([A-Z][a-z]+)\s*$|(\d{1,2})\s*\u2013\s*(\d{1,2})\s+([A-Z][a-z]+)|(\d{1,2})\s+([A-Z][a-z]+)\s*\u2013\s*(\d{1,2})\s+([A-Z][a-z]+)|(\d{1,2})\s+([A-Z][a-z]+)/m.exec(row);
          if (!round || !place || !day) return;
          // the last day of the weekend: the race's
          var t = day[1] ? dayAt(day[1], day[2], year) : day[3] ? dayAt(day[4], day[5], year) : day[6] ? dayAt(day[8], day[9], year) : dayAt(day[10], day[11], year);
          if (!soon(t)) return;
          out.push({t: t, a: (place[2] || place[1]).replace(/\s*\(.*\)$/, ''), b: '', league: league.name, kind: game.kind, group: league.id, allDay: true});
        });
        return out;
      }, done));
  }

  /** gym-scores' meets of the year with this discipline (WAG, MAG, Rhythmic): from their first day to their last. */
  function gymCal(game, league, done) {
    gymMeets(parsed(function (list) {
      var out = [], when = /([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4})/;
      (list || []).forEach(function (m) {
        var d = when.exec(m.Date || ''), e = when.exec(m['End Date'] || '');
        if (!d || !m[league.gym]) return;
        var t = dayAt(d[2], d[1], +d[3]), until = e ? dayAt(e[2], e[1], +e[3]) : t;
        if (!soon(t, until)) return;
        // "1st Bundesliga\nMatch 4 [WAG]": one line, without the tags its site sorts by
        var clean = function (x) { return String(x || '').replace(/\s*\[[^\]]*\]\s*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''); };
        out.push({t: t, until: until, a: clean(m.Event), b: '', league: [league.name, clean(m.Location)].filter(function (x) { return x; }).join(' · '),
          kind: game.kind, group: league.id, allDay: true});
      });
      return out;
    }, done));
  }

  // The year's file is one for every discipline: fetched once for all the leagues asking at the same time.
  var gymWait = null;
  function gymMeets(done) {
    if (gymWait) { gymWait.push(done); return; }
    gymWait = [done];
    get('https://raw.githubusercontent.com/gym-scores/gym-scores.github.io/HEAD/content/docs/' + new Date().getFullYear() + '/meets.json', {}, function (err, list) {
      var waiting = gymWait;
      gymWait = null;
      if (!err && !Array.isArray(list)) err = new Error('empty');
      waiting.forEach(function (cb) { try { cb(err, list); } catch (e) {} });
    });
  }

  /** "20261105": a day for ESPN's scoreboard. */
  function ymd(d) { return String(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()); }

  // Qualifiers and open cups of a big tournament: many small games nobody follows.
  var SMALL = /Qualifier|\/Open( \d+)?(\/|$)|Open Cup|Last Chance/;

  /** "Nothin&#39;Here" → "Nothin'Here": Liquipedia's names come out of its HTML escaped. */
  function unhtml(text) {
    return text.replace(/&(#\d+|amp|quot|lt|gt|apos);/g, function (m, c) {
      return c.charAt(0) === '#' ? String.fromCharCode(+c.slice(1)) : {amp: '&', quot: '"', lt: '<', gt: '>', apos: "'"}[c];
    });
  }

  /** A wiki's tournaments' table (Portal:Tournaments: Fortnite's, which lists no matches): each tournament in the next 3
   *  weeks, on its first day still to come, the day only. */
  function portalGames(game, html) {
    var out = [], rows = String(html || '').split(/table2(?:__|&#95;&#95;)row--body/).slice(1);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], link = /column(?:__|&#95;&#95;)tournament"[^>]*><a [^>]*title="([^"]*)"[^>]*>([^<]*)/.exec(r);
      var when = link && /<td[^>]*>([A-Z][a-z]{2})[a-z]* (\d{1,2})(?:, (\d{4}))?\s*(?:[\u2013-]\s*(?:([A-Z][a-z]{2})[a-z]* )?(\d{1,2}))?, (\d{4})<\/td>/.exec(r);
      if (!when || SMALL.test(link[1])) continue;
      var t = dayAt(when[2], when[1], +(when[3] || when[6])), until = when[5] ? dayAt(when[5], when[4] || when[1], +when[6]) : t;
      if (!soon(t, until)) continue;
      var league = null;
      for (var k = 0; !league && k < game.leagues.length; k++) if (game.leagues[k].match.test(unhtml(link[1]))) league = game.leagues[k];
      league = league || {id: 'other', name: unhtml(link[1]).split('/')[0]};
      var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
      out.push({t: Math.max(t, Math.min(today, until)), until: until, a: unhtml(link[2]), b: '', league: league.name, kind: game.kind,
        group: league.id, watch: league.watch || '', watchIn: '', allDay: true});
    }
    return out;
  }

  /** A wiki's page of games: Liquipedia:Matches (its matches), or Portal:Tournaments for a wiki with no matches. */
  function wikiGames(game, done) {
    wikiGet(game.wiki, 'action=parse&page=' + (game.portal ? 'Portal:Tournaments' : 'Liquipedia:Matches') + '&prop=text', 30000, function (err, body) {
      var html = body && body.parse && body.parse.text && body.parse.text['*'];
      parsed(function () { return (game.portal ? portalGames : esportsGames)(game, html); }, done)(err);
    });
  }

  /** A wiki's upcoming matches (Liquipedia:Matches, about 400 KB of HTML): each opponent's name and logo (Liquipedia's
   *  100 px image, for dark backgrounds) and the series length (Bo3, Bo5). Leagues not followed are kept as 'other'. */
  function esportsGames(game, html) {
    if (String(html || '').indexOf('match-info') < 0) throw new Error('empty');   // the page changed or failed
    var out = [], items = String(html || '').split('<div class="match-info"').slice(1), lobbies = {};
    for (var i = 0; i < items.length; i++) {
      var it = items[i], t = /data-timestamp="(\d+)"/.exec(it), tour = /match-info-tournament-name"><a [^>]*title="([^"]*)"/.exec(it);
      var league = null;
      for (var k = 0; tour && !league && k < game.leagues.length; k++) if (game.leagues[k].match.test(tour[1])) league = game.leagues[k];
      if (!t || !tour || SMALL.test(tour[1])) continue;
      // A tournament not in the list still counts for the games page's search (a team's other games), not for the card.
      var shown = /match-info-tournament-name"><a [^>]*>(?:<span>)?([^<]+)/.exec(it);
      if (!league) league = {id: 'other', name: unhtml(shown ? shown[1] : tour[1].split('/')[0])};
      var bo = /scoreholder-lower">\((Bo\d+)\)/.exec(it), team = [];
      var side = it.split('match-info-tournament')[0].split('class="block-team');   // the opponents, not the league's icon
      if (side.length < 2) {   // a lobby (PUBG, Free Fire: 16 teams a game): its stage, once a day at its first game
        var stage = /match-info-tournament-name">[\s\S]*?<\/a><\/span><span>([^<]*)/.exec(it), t0 = +t[1] * 1000;
        var lobby = tour[1] + new Date(t0).toDateString();
        stage = stage ? unhtml(stage[1]).replace(/\s*-\s*Game\s*#.*$/, '').replace(/\s+on\s*$/, '').trim() : '';
        if (lobbies[lobby]) { lobbies[lobby].t = Math.min(lobbies[lobby].t, t0); continue; }
        out.push(lobbies[lobby] = {t: t0, a: unhtml(shown ? shown[1] : tour[1].split('/')[0]), b: '',
          league: [league.name, stage].filter(function (x) { return x; }).join(' · '), kind: game.kind, group: league.id, watch: league.watch || '', watchIn: ''});
        continue;
      }
      for (var n = 1; n < side.length && team.length < 2; n++) {
        var dark = /team-template-darkmode"><a [^>]*><img [^>]*src="([^"]+)"/.exec(side[n]) || /<img [^>]*src="([^"]+)"/.exec(side[n]);
        var light = /team-template-lightmode"><a [^>]*><img [^>]*src="([^"]+)"/.exec(side[n]);   // for the light mode
        var name = /class="name"[^>]*>(?:<a [^>]*title="([^"]*)"[^>]*>)?([^<]*)/.exec(side[n]);
        team.push({name: unhtml(((name && (name[1] || name[2])) || 'TBD').replace(/ \(page does not exist\)$/, '')), logo: dark && /^\/commons\//.test(dark[1]) ? 'https://liquipedia.net' + dark[1] : '',
          logoL: light && /^\/commons\//.test(light[1]) ? 'https://liquipedia.net' + light[1] : ''});
      }
      while (team.length < 2) team.push({name: 'TBD', logo: '', logoL: ''});
      out.push({t: +t[1] * 1000, a: team[0].name, b: team[1].name, aLogo: team[0].logo, bLogo: team[1].logo, aLogoL: team[0].logoL, bLogoL: team[1].logoL,
        league: league.name + (bo ? ' · ' + bo[1] : ''), kind: game.kind, group: league.id, watch: league.watch || '', watchIn: ''});
    }
    return out;
  }

  function refreshSports() {
    var now = Date.now();
    if (fetchingSports || (sports && fresh(sports.at, SPORTS_EVERY))) return;
    fetchingSports = true;
    sportsAgain = false;
    var on = Prefs.leaguesOn(), all = Prefs.sportsLoad() === 'all', espn = [], tsdb = [], cals = [], favs = teamFavs();
    var favKinds = Prefs.favTeams().map(function (t) { return t.kind; });
    CATALOG.forEach(function (g) {
      if (g.wiki) return;
      g.leagues.forEach(function (l) { if (all || on.indexOf(l.id) >= 0) (l.tsdb ? tsdb : l.wikipedia || l.gym ? cals : espn).push([g, l]); });
    });
    var wikis = CATALOG.filter(function (g) {
      return g.wiki && (all || favKinds.indexOf(g.kind) >= 0 || g.leagues.some(function (l) { return on.indexOf(l.id) >= 0; }));
    });
    var lang = I18N.lang.replace(/-.*/, '') + '&region=' + Place.country.toLowerCase();
    var days = ymd(new Date()) + '-' + ymd(new Date(now + 21 * 86400000));
    // Every source: its id, the kind and groups of the games it gives, and how to ask (done(err, games)).
    var src = [];
    function add(id, kind, groups, ask) { src.push({id: id, kind: kind, groups: groups, ask: ask}); }
    favs.forEach(function (t) {
      var sport = t.sport || kindOf(t.kind).sport || 'soccer', league = t.league || 'all';
      add('team:' + t.id, t.kind || 'football', [t.id], function (done) {
        get('https://site.web.api.espn.com/apis/site/v2/sports/' + sport + '/' + league + '/teams/' + t.id + '/schedule?fixture=true&lang=' + lang, {},
          parsed(function (body) { return teamGames(body, t.id, t.kind); }, done));
      });
    });
    espn.forEach(function (x) {
      add('league:' + x[1].id, x[0].kind, [x[1].id], function (done) {
        get('https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=' + x[0].sport + '&league=' + x[1].id + '&dates=' + days + '&lang=' + lang, {},
          parsed(function (body) { return leagueGames(body, x[0], x[1].id); }, done));
      });
    });
    tsdb.forEach(function (x) {
      add('league:' + x[1].id, x[0].kind, [x[1].id], function (done) {
        tsdbGet(x[1].tsdb, parsed(function (body) { return tsdbGames(body, x[0], x[1].id, x[1].name); }, done));
      });
    });
    cals.forEach(function (x) { add('league:' + x[1].id, x[0].kind, [x[1].id], function (done) { calGames(x[0], x[1], done); }); });
    // Liquipedia's API asks for one page parse per 30 s at most: the wikis in its queue, once per TV every few hours,
    // and only a wiki with a championship on or a favorite team.
    wikis.forEach(function (game) {
      add('wiki:' + game.kind, game.kind, game.leagues.map(function (l) { return l.id; }).concat('other'), function (done) { wikiGames(game, done); });
    });
    // Within SPORTS_EVERY of the last full run, only the sources that failed come again.
    var only = sports && sports.failed && fresh(sports.full || 0, SPORTS_EVERY) ? sports.failed : null;
    var run = only ? src.filter(function (x) { return only[x.id]; }) : src;
    var games = [], failed = {}, keep = {}, ran = {}, left = run.length;
    function finish() {
      fetchingSports = false;
      var t = Date.now(), bad = false;
      for (var f in failed) if (failed.hasOwnProperty(f)) bad = true;
      // The games of a source that failed stay, and (in a run of the failed only) those of the sources not asked now.
      if (sports) games = games.concat(sports.games.filter(function (g) { var k = g.kind + '|' + g.group; return keep[k] || (only && !ran[k]); }));
      games.sort(function (x, y) { return x.t - y.t; });
      var full = only ? sports.full : t;
      sports = {at: bad ? t - SPORTS_EVERY + 30 * 60000 : full, full: full, games: games, failed: bad ? failed : null};
      store('sports2', sports);
      changed();
      if (sportsAgain) { sports.at = 0; sports.full = 0; refreshSports(); }
    }
    if (!left) { finish(); return; }
    run.forEach(function (x) {
      x.groups.forEach(function (g) { ran[x.kind + '|' + g] = true; });
      var back = false;
      x.ask(function (err, list) {
        if (back) return;
        back = true;
        if (err) { failed[x.id] = true; x.groups.forEach(function (g) { keep[x.kind + '|' + g] = true; }); }
        else games = games.concat(list);
        if (!--left) finish();
      });
    });
  }

  // MARK: - Every league, by region; the games of one league on demand; teams by name

  // A league's region from its ESPN slug: the country or confederation before the dot ("bra.1", "uefa.champions"), or
  // the whole slug for a US league ("nba"). Not here: the world (FIFA, friendlies, the Olympics, F1, tennis).
  var REGIONS = {
    europe: 'uefa eng sco ned esp ger fra ita por bel rus tur aut gre den swe nor sui ukr pol cze irl wal euroleague tsdb.4544 tsdb.4584 tsdb.5619 tsdb.4543 tsdb.5613 tsdb.5848 tsdb.5849 tsdb.5614 lec epl dacha r6eu vctemea',
    southamerica: 'conmebol bra arg chi col bol uru par per ecu ven nbb cblol vclbrazil gamersclub r6sa lbff',
    northamerica: 'concacaf usa mex can hon crc gua slv campeones nba wnba nba-development mens-college-basketball womens-college-basketball nfl college-football cfl ufl xfl mens-college-volleyball womens-college-volleyball irl nascar-premier nascar-secondary nascar-truck lcs vctamericas vclna r6na',
    asia: 'afc aff ksa chn jpn ind kor lck lpl lcp vctpacific vctchina mplid mplph mplmy mplsg mplkh mplmena r6apac r6cn',
    africa: 'caf rsa egy nga mar',
    oceania: 'aus nzl nbl'
  };
  var REGION_ORDER = ['world', 'southamerica', 'northamerica', 'europe', 'asia', 'africa', 'oceania'];
  // The TV's country (Place.country) gives its own region, which comes first; the rest of the world is Asia.
  var COUNTRIES = {
    southamerica: 'AR BO BR CL CO EC GY PE PY SR UY VE',
    northamerica: 'US CA MX GT BZ SV HN NI CR PA CU DO HT JM PR TT BS BB',
    europe: 'GB IE FR DE ES PT IT NL BE LU CH AT DK SE NO FI IS PL CZ SK HU RO BG GR HR SI RS BA ME MK AL UA BY RU TR CY MT EE LV LT MD',
    africa: 'ZA EG NG MA DZ TN KE GH ET CI SN CM AO TZ UG',
    oceania: 'AU NZ FJ PG'
  };

  function regionOf(slug) {
    var whole = ' ' + slug + ' ', head = ' ' + slug.split('.')[0] + ' ';
    if (/^nba-summer/.test(slug)) return 'northamerica';
    for (var r in REGIONS) if (REGIONS.hasOwnProperty(r) && (' ' + REGIONS[r] + ' ').indexOf(whole) >= 0) return r;
    for (r in REGIONS) if (REGIONS.hasOwnProperty(r) && (' ' + REGIONS[r] + ' ').indexOf(head) >= 0) return r;
    return 'world';
  }

  /** The regions in the order to show: the TV's own first, then the world, then the rest. */
  function regions() {
    var mine = 'asia', c = ' ' + Place.country + ' ';
    for (var r in COUNTRIES) if (COUNTRIES.hasOwnProperty(r) && (' ' + COUNTRIES[r] + ' ').indexOf(c) >= 0) mine = r;
    return [mine].concat(REGION_ORDER.filter(function (x) { return x !== mine; }));
  }

  var directory = {};   // kind → [{id, name, logo, region, tsdb?, hl?}], ESPN's list with the catalog's own leagues

  // Highlightly (highlightly.net): volleyball and basketball leagues of every country, on a free key of 100 requests a
  // day per sport. Its list joins ESPN's (kept a week); a league's games come when it's opened and are kept 3 hours.
  var HL = {volleyball: 'https://volleyball.highlightly.net', basketball: 'https://basketball.highlightly.net'};

  // A refusal (429: the day's 100 used; 401/403: a wrong key) pauses every Highlightly call: they don't spend the quota again.
  var hlBlock = stored('hlBlock') || {until: 0, code: 429};
  function hlGet(kind, path, done) {
    if (Date.now() < hlBlock.until && hlBlock.until - Date.now() <= 86400000) { done(new Error('HTTP ' + hlBlock.code)); return; }
    get(HL[kind] + path, {'x-rapidapi-key': Prefs.hlKey()}, function (err, body) {
      if (err && /HTTP (401|403|429)/.test(err.message)) { hlBlock = {until: Date.now() + (/429/.test(err.message) ? 6 : 24) * 3600000, code: +/\d+$/.exec(err.message)[0]}; store('hlBlock', hlBlock); }
      done(err, body);
    }, 15000);
  }

  /** Its leagues for one sport, in pages of 100 (3 or 4 requests, once a week), as ours: done(err, leagues). */
  function hlLeagues(kind, done) {
    var out = [], have = {};
    // the catalog's leagues by name ("SuperLega (Itália)" is Highlightly's SuperLega): not twice
    (directory[kind] || []).forEach(function (l) { have[plain(l.name.replace(/\s*\(.*\)$/, '')).replace(/[^a-z0-9]/g, '')] = true; });
    function page(offset) {
      hlGet(kind, '/leagues?limit=100&offset=' + offset, function (err, body) {
        if (err) { done(err, out); return; }
        ((body && body.data) || []).forEach(function (l) {
          var c = l.country || {}, seasons = (l.seasons || []).map(function (s) { return s.season; });
          // ESPN has the US' (the NBA, college); the catalog's own European volleyball (TheSportsDB) stays as it is
          if (c.code === 'US' && kind === 'basketball' || /NCAA/.test(l.name) || !seasons.length) return;
          if (have[plain(l.name).replace(/[^a-z0-9]/g, '')]) return;
          var name = l.name + (c.code && c.code !== 'World' && c.code !== 'EU' ? ' (' + c.name + ')' : '');
          out.push({id: 'hl.' + l.id, name: name, logo: l.logo || '', region: hlRegion(c.code, l.name), tsdb: '', hl: l.id,
            season: Math.max.apply(null, seasons), country: c.code});
        });
        var p = body && body.pagination;
        if (p && p.offset + p.limit < p.totalCount && offset < 900) page(offset + 100); else done(null, out);
      });
    }
    page(0);
  }

  /** A Highlightly league's region: its country's, Europe's (EU, England), or from its name for the world's own. */
  function hlRegion(code, name) {
    if (code === 'EU' || /^GB/.test(code || '')) return 'europe';
    if (!code || code === 'World') {
      return /South Americ|Sudamerican|CONSUBASQUET|BCL Americas|Liga Sudamericana/i.test(name) ? 'southamerica'
        : /Asia|Asian|SEA Games|Southeast/i.test(name) ? 'asia' : /Afri/i.test(name) ? 'africa' : /^Euro|CEV|European/i.test(name) ? 'europe' : 'world';
    }
    for (var r in COUNTRIES) if (COUNTRIES.hasOwnProperty(r) && (' ' + COUNTRIES[r] + ' ').indexOf(' ' + code + ' ') >= 0) return r;
    return 'asia';   // the rest of the world, as the TV's own region
  }

  /** A Highlightly league's games in the next 3 weeks, as ours. */
  function hlGames(list, game, id, name) {
    var out = [], from = Date.now() - 2 * 3600000, to = Date.now() + 21 * 86400000;
    for (var i = 0; i < list.length; i++) {
      var m = list[i], t = Date.parse(m.date), st = (m.state && m.state.description) || '';
      if (!(t >= from && t <= to) || !m.homeTeam || /Finished|Cancel|Postponed|Abandoned/i.test(st)) continue;
      out.push({t: t, a: m.homeTeam.name, b: m.awayTeam ? m.awayTeam.name : 'TBD', aLogo: m.homeTeam.logo || '',
        bLogo: (m.awayTeam && m.awayTeam.logo) || '', league: name, kind: game.kind, group: id});
    }
    return out;
  }

  /** A Highlightly league's season, in pages of 100 (most fit in one), kept 3 hours: done(err, games). Older copies go. */
  function hlNow(league, game, done) {
    var key = 'hlgames.' + league.id, kept = stored(key), all = [];
    if (kept && fresh(kept.at, 3 * 3600000)) { done(null, kept.games); return; }
    function page(offset) {
      hlGet(game.kind, '/matches?leagueId=' + league.hl + '&season=' + league.season + '&timezone=Etc/UTC&limit=100&offset=' + offset,
        function (err, body) {
          if (err) { done(err); return; }
          all = all.concat((body && body.data) || []);
          var p = body && body.pagination;
          if (p && p.offset + p.limit < p.totalCount && offset < 200) { page(offset + 100); return; }
          var games;
          try { games = hlGames(all, game, league.id, league.name); } catch (e) { done(e); return; }
          try {   // the games of leagues not opened for a day go: the TV's storage stays small
            for (var i = localStorage.length - 1; i >= 0; i--) {
              var k = localStorage.key(i), v = k && k.indexOf('btv.hlgames.') === 0 && stored(k.slice(4));
              if (v && Date.now() - v.at > 86400000) localStorage.removeItem(k);
            }
          } catch (e) {}
          store(key, {at: Date.now(), games: games});
          done(null, games);
        });
    }
    page(0);
  }

  /** Every league of a game (kind), in done(err, leagues): ESPN's list of the sport (asked once, kept a week, only
   *  what's needed of it: 220 football leagues are 580 KB as ESPN sends them) plus the catalog's; esports, the
   *  catalog's leagues (Liquipedia has no list by region). Each with its region. */
  function leagues(kind, done) {
    var game = kindOf(kind), mine = (game.leagues || []).map(function (l) {
      return {id: l.id, name: l.name, logo: l.logo || '', region: regionOf(l.id), tsdb: l.tsdb || ''};
    });
    if (!game.sport) { done(null, mine); return; }
    if (directory[kind]) { done(null, directory[kind]); return; }
    var kept = stored('leagues.' + kind), withHl = !!(HL[kind] && Prefs.hlKey());
    // a key added (or removed) since: the list again, with (or without) Highlightly's
    if (kept && fresh(kept.at, 7 * 86400000) && !!kept.hl === withHl) { done(null, directory[kind] = kept.list); return; }
    get('https://site.web.api.espn.com/apis/site/v2/leagues/dropdown?sport=' + game.sport + '&limit=500', {}, function (err, body) {
      if (err) { done(err, mine); return; }
      var seen = {}, list = mine.slice();
      mine.forEach(function (l) { seen[l.id] = true; });
      ((body && body.leagues) || []).forEach(function (l) {
        if (!l.slug || seen[l.slug]) return;
        var logo = (l.logos || []).filter(function (x) { return (x.rel || []).indexOf('dark') >= 0; })[0] || (l.logos || [])[0];
        list.push({id: l.slug, name: l.name || l.shortName || l.slug, logo: logo ? espnSmall(logo.href) : '', region: regionOf(l.slug), tsdb: ''});
      });
      if (!withHl) { store('leagues.' + kind, {at: Date.now(), list: directory[kind] = list}); done(null, list); return; }
      // ESPN's basketball outside the US has no games (the NBB: 0 in November), and Highlightly lists those leagues
      if (kind === 'basketball') list = list.filter(function (l) { return l.region === 'northamerica'; });
      directory[kind] = list;
      hlLeagues(kind, function (err2, more) {
        // the TV's own country's first; without Highlightly's answer, ESPN's list now and Highlightly's another time
        var home = function (l) { return l.country === Place.country; };
        directory[kind] = list = list.concat(more.filter(home), more.filter(function (l) { return !home(l); }));
        if (!err2) store('leagues.' + kind, {at: Date.now(), list: list, hl: true});
        done(null, list);
      });
    });
  }

  // The games of a league opened on demand (the games page), kept 3 hours: group → {at, games}. Not stored: they come
  // back quickly, and the TV's storage stays small.
  var opened = {}, OPEN_EVERY = 3 * 3600000;

  /** A league's games now (ESPN's scoreboard, TheSportsDB, or the wiki's matches for esports), in done(err, games). */
  function leagueNow(kind, id, done) {
    var game = kindOf(kind), key = game.wiki ? 'wiki:' + kind : id, have = opened[key];
    if (have && fresh(have.at, OPEN_EVERY)) { done(null, have.games); return; }
    function keep(err, games) {
      if (!err) { opened[key] = {at: Date.now(), games: games}; changed(); }
      done(err, games || []);
    }
    if (game.wiki) { wikiGames(game, keep); return; }
    var league = (directory[kind] || []).concat(game.leagues || []).filter(function (l) { return l.id === id; })[0] || {id: id};
    if (league.hl) { hlNow(league, game, keep); return; }
    if (league.wikipedia || league.gym) { calGames(game, league, keep); return; }
    if (league.tsdb) {
      tsdbGet(league.tsdb, parsed(function (body) { return tsdbGames(body, game, id, league.name); }, keep));
      return;
    }
    var now = Date.now(), days = ymd(new Date(now)) + '-' + ymd(new Date(now + 21 * 86400000));
    var lang = I18N.lang.replace(/-.*/, '') + '&region=' + Place.country.toLowerCase();
    get('https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=' + game.sport + '&league=' + id + '&dates=' + days + '&lang=' + lang, {},
      parsed(function (body) { return leagueGames(body, game, id); }, keep));
  }

  // Liquipedia asks for a page parse every 30 s at most and anything else every 2 s: one queue for all its wikis.
  // Through the Home helper when it runs (webos/home-helper/wiki.js): it names the app to Liquipedia, which the TV's
  // browser can't, and keeps the same pace itself. helperBase: null until the helper's status says whether it can.
  var wikiNext = 0, helperBase = null, wikiHeld = [];

  function wikiGet(wiki, query, gap, done) {
    var wait = Math.max(0, wikiNext - Date.now());
    wikiNext = Date.now() + wait + gap;
    var go = function () {
      if (helperBase === null) { wikiHeld.push(go); return; }
      if (helperBase) get(helperBase + '/api/wiki/' + wiki + '?' + query, {}, done, 45000);   // its queue may wait too
      else get('https://liquipedia.net/' + wiki + '/api.php?' + query + '&format=json&origin=*', {}, done);
    };
    setTimeout(go, wait);
  }

  var ESPN_KINDS = {soccer: 'football', basketball: 'basketball', football: 'amfootball', volleyball: 'volleyball'};
  var searchSeq = 0;

  /** Teams by name, in done(err, teams) with [{kind, name, logo, logoL, id, sport, league}]: ESPN's search for the sports
   *  (every league of every country), the game's wiki for an esport (its teams only, not its players). kind '' is every
   *  sport (esports need their game: Liquipedia allows one search every 2 s). An older search's answer is dropped. */
  function searchTeams(query, kind, done) {
    var mine = ++searchSeq, game = kindOf(kind), q = encodeURIComponent(query);
    function answer(err, list) { if (mine === searchSeq) done(err, list || []); }
    if (game.wiki) {
      wikiGet(game.wiki, 'action=query&generator=prefixsearch&gpssearch=' + q + '&gpslimit=20&prop=categories&clcategories=Category:Teams', 2000,
        function (err, body) {
          var pages = (body && body.query && body.query.pages) || {}, list = [];
          for (var p in pages) if (pages.hasOwnProperty(p) && pages[p].categories) list.push({kind: kind, name: pages[p].title, logo: '', logoL: '', id: ''});
          answer(err, list);
        });
      return;
    }
    get('https://site.web.api.espn.com/apis/search/v2?query=' + q + '&limit=25&type=team&lang=' + I18N.lang.replace(/-.*/, ''), {}, function (err, body) {
      var list = [];
      ((body && body.results) || []).forEach(function (r) {
        if (r.type !== 'team') return;
        (r.contents || []).forEach(function (c) {
          var k = ESPN_KINDS[c.sport], id = /~t:(\d+)/.exec(c.uid || '');
          if (!k || (kind && k !== kind)) return;
          list.push({kind: k, name: c.displayName, logo: espnSmall((c.image && (c.image.defaultDark || c.image['default'])) || ''),
            logoL: espnSmall((c.image && c.image['default']) || ''), id: id ? id[1] : '', sport: c.sport, league: c.defaultLeagueSlug || '',
            leagueName: c.subtitle || ''});
        });
      });
      answer(err, list);
    });
  }

  /** A league's teams for the favorites page, in done(err, {divisions: [{name, teams}]}), A to Z in each division
   *  (a conference, a group; ESPN's names, in the TV's language when it has them), kept a week. Asked only when it's chosen. */
  function teams(kind, leagueId, done) {
    var game = kindOf(kind), lang = I18N.lang.replace(/-.*/, ''), kept = stored('teams2.' + lang + '.' + leagueId);
    if (kept && fresh(kept.at, 7 * 86400000)) { done(null, kept.data); return; }
    // The league's table: ESPN's team list sends no CORS header, the table does (and has every team, with its logo).
    get('https://site.web.api.espn.com/apis/v2/sports/' + game.sport + '/' + leagueId + '/standings?lang=' + lang + '&region=' + Place.country.toLowerCase(), {}, function (err, body) {
      if (err) { done(err, null); return; }
      var divisions = ((body && body.children) || []).map(function (c) {
        var list = ((c.standings && c.standings.entries) || []).map(function (x) {
          var t = x.team || {}, logo = (t.logos || [])[0];
          return {kind: kind, name: t.displayName || t.name, id: t.id, logo: logo ? espnSmall(logo.href) : '', logoL: '',
            sport: game.sport, league: leagueId};
        });
        list = list.filter(function (t) { return t.name; });
        list.sort(function (x, y) { return x.name.localeCompare(y.name); });
        return {name: c.name || '', teams: list};
      }).filter(function (d) { return d.teams.length; });
      var data = {divisions: divisions};   // none: a knockout cup (no table); not kept, it may be a bad answer
      if (divisions.length) store('teams2.' + lang + '.' + leagueId, {at: Date.now(), data: data});
      done(null, data);
    });
  }

  return {
    COINS: COINS,
    get city() { return Prefs.city(); },
    currency: CURRENCY,
    onChange: function (fn) { listeners.push(fn); },
    setApps: function (apps) { installed = apps; },
    appFor: appFor,
    usable: usable,
    services: services,
    refresh: function () { if (document.hidden) return; refreshWeather(); refreshPrices(); refreshRecs(); refreshSports(); },
    /** The next games to show, of the kinds on, by time; a game shows until 2 h after it starts.
     *  With them all on, each team's next game and two of the Champions League and of each esport; with fewer, more. */
    sports: function (on) {
      var games = (sports && sports.games) || [], since = Date.now() - 2 * 3600000, out = [], seen = {}, count = {};
      var leagues = Prefs.leaguesOn(), each = on.length === 1 ? 5 : on.length === 2 ? 3 : 2;
      var teams = teamFavs().map(function (t) { return t.id; });
      for (var i = 0; i < games.length; i++) {
        var g = games[i], team = teams.indexOf(g.group) >= 0;
        // a derby comes twice; a championship turned off since the last fetch goes at once
        if (on.indexOf(g.kind) < 0 || gone(g, since) || seen[g.t + g.a] || (!team && leagues.indexOf(g.group) < 0)) continue;
        if (team ? on.length > 1 && seen[g.group] : (count[g.group] || 0) >= each) continue;   // each team's next game
        count[g.group] = (count[g.group] || 0) + 1;
        seen[g.group] = seen[g.t + g.a] = true;
        out.push(g);
      }
      return out;
    },
    /** Every game known, for the games page: all the championships fetched (and other tournaments on the same wikis),
     *  and the leagues opened on demand. */
    allGames: function () {
      var since = Date.now() - 2 * 3600000, seen = {}, games = (sports && sports.games) || [];
      for (var k in opened) if (opened.hasOwnProperty(k)) games = games.concat(opened[k].games);
      games.sort(function (x, y) { return x.t - y.t; });
      return games.filter(function (g) {
        if (gone(g, since) || seen[g.t + g.a]) return false;
        return (seen[g.t + g.a] = true);
      });
    },
    /** The championships to pick from (Home Settings → Next games). */
    catalog: CATALOG,
    /** Every league of a game, with its region (region keys: world, europe, southamerica...), and the regions in the
     *  order to show (the TV's own first). */
    leagues: leagues,
    regions: regions,
    /** One league's games now, for the games page (on demand): done(err, games); allGames has them too. */
    leagueGames: leagueNow,
    searchTeams: searchTeams,
    teams: teams,
    /** The Home helper's address when it fetches Liquipedia ('' when it doesn't; undefined: no answer from it, so
     *  what's known stays, or nothing is known: then straight to Liquipedia). Calls held until then go now. */
    helper: function (url) {
      if (url === undefined && helperBase !== null) return;
      helperBase = url || '';
      wikiHeld.splice(0).forEach(function (go) { go(); });
    },
    /** A Liquipedia image through the helper (asked once, kept on the TV), or as it is. */
    wikiImage: function (url) {
      return helperBase && /^https:\/\/liquipedia\.net\/commons\//.test(url || '') ? helperBase + '/api/img?u=' + encodeURIComponent(url) : url;
    },
    /** How long until Liquipedia can be asked again (its 30 s between pages): the games page counts it down. */
    wikiWait: function () { return Math.max(0, wikiNext - Date.now()); },
    /** An esports game's matches, or a sports league's games, loaded already (opened, or followed). */
    loaded: function (kind, id) {
      var game = kindOf(kind), key = game.wiki ? 'wiki:' + kind : id;
      return !!opened[key] || (!!sports && sports.games.some(function (g) { return g.kind === kind && (game.wiki || g.group === id); }));
    },
    /** A championship turned on or off: its games come now. */
    leaguesChanged: function () { sportsAgain = fetchingSports; if (sports) sports.at = sports.full = 0; refreshSports(); changed(); },
    settingsChanged: function () { pricesAt = 0; pricesFailedAt = 0; refreshPrices(); changed(); },
    findCity: findCity,
    /** Another city picked: its weather now (none shown until it comes). */
    cityChanged: function () { weather = null; weatherAt = 0; weatherFailedAt = 0; refreshWeather(); changed(); },
    get weather() { return weather; },
    get weatherAt() { return weatherAt; },
    prices: prices,
    changes: changes,
    get pricesAt() { return pricesAt; },
    activeCoins: activeCoins,
    hasKey: function () { return !!KEY; },
    checkKey: checkKey,
    /** A Highlightly key, tried with one request (Brazil's volleyball leagues): done(null) or done({rejected, message}). */
    checkHlKey: function (key, done) {
      get(HL.volleyball + '/leagues?countryCode=BR', {'x-rapidapi-key': key}, function (err) {
        if (!err) { hlBlock = {until: 0, code: 429}; store('hlBlock', hlBlock); }
        done(err ? {rejected: /HTTP (401|403)/.test(err.message), message: err.message} : null);
      }, 15000);
    },
    /** A Highlightly key typed or removed: volleyball's and basketball's lists again. */
    hlKeyChanged: function () { hlBlock = {until: 0, code: 429}; store('hlBlock', hlBlock); delete directory.volleyball; delete directory.basketball; changed(); },
    /** True while the Home helper asks Liquipedia (wiki.js). */
    usesHelper: function () { return !!helperBase; },
    /** A key typed (or removed) on the TV: the picks come again with it, or go. */
    keyChanged: function () { KEY = Prefs.tmdbKey(); recsError = ''; failedAt = 0; refreshRecs(); changed(); },
    recsError: function () { return recsError; },
    picks: now,
    showcase: all,
    films: films,
    note: note,
    /** TMDB's trending films this week, detailed (p.app null when none of the TV's apps has it). */
    trending: function () { return trend; },
    friendsFeed: friendsFeed,
    /** A friend's entry for this film, if one logged it. */
    friendNote: function (id) {
      var all = friendsFeed();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },
    film: film,
    /** The Rotten Tomatoes card's films of a tab ('recent' or 'apps'), detailed; null while the first answer comes. */
    rtFilms: rtFilms,
    /** Whether a Letterboxd user has a public diary: done(true), done(false) for none, done(null) when it couldn't ask. */
    checkFriend: function (user, done) {
      getXml(LB + encodeURIComponent(user) + '/rss/', function (err) { done(err ? (/HTTP 404/.test(err.message) ? false : null) : true); });
    },
    friendsChanged: function () { changed(); },
    /** Notes' score with the TV's decimal mark: 8,2 in pt. */
    decimal: function (v) { return fmt(v, 1); },
    hasMdbKey: function () { return !!MKEY; },
    /** An MDBList key, tried with one request (the account): done(null) or done({rejected, message}). */
    checkMdbKey: function (key, done) {
      get(MDB + '/user?apikey=' + encodeURIComponent(key), {}, function (err) {
        done(err ? {rejected: /HTTP (401|403)/.test(err.message), message: err.message} : null);
      }, 15000);
    },
    mdbKeyChanged: function () { MKEY = Prefs.mdbKey(); notesFailedAt = 0; changed(); },
    image: function (path, size) { return path ? 'https://image.tmdb.org/t/p/' + (size || 'w1280') + path : ''; },

    /** Night at the location: from sunset to sunrise (the last forecast; without one, 6:00 and 18:00). */
    isNight: function (at) {
      var theme = Prefs.theme();
      if (theme === 'dark') return true;
      if (theme === 'light') return false;
      var d = new Date(at), mins = d.getHours() * 60 + d.getMinutes();
      function hm(t, fallback) { if (!t) return fallback; var x = new Date(t); return x.getHours() * 60 + x.getMinutes(); }
      var rise = hm(weather && weather.sunrise, 360), set = hm(weather && weather.sunset, 1080);
      return mins < rise || mins >= set;
    },

    compact: function (v) {
      if (isNaN(v)) return '—';
      if (v >= 1000000) return fmt(v / 1000000, 2) + 'M';
      if (v >= 10000) return fmt(v / 1000, 1) + 'k';
      if (v >= 1000) return fmt(v / 1000, 2) + 'k';
      if (v >= 100) return fmt(v, 0);
      return fmt(v, 2);
    },
    money: function (v) {
      var s = SYMBOLS[CURRENCY] || CURRENCY + ' ';
      if (isNaN(v)) return s + '—';
      return s + (v >= 1000 ? fmt(v, 0) : fmt(v, 2));
    },
    gb: function (bytes) { return fmt(bytes / 1073741824, 1) + ' GB'; },   // 1,2 GB in pt, as the prices
    change: function (v) { return isNaN(v) ? '' : (v >= 0 ? '+' : '−') + fmt(Math.abs(v), 1) + '%'; },
    degrees: function (v) {
      if (v === undefined || v === null || isNaN(v)) return '—';
      var unit = Prefs.temperature();
      var f = unit === 'F' || (unit === 'auto' && Place.fahrenheit);
      return Math.round(f ? v * 9 / 5 + 32 : v) + '°';
    },
    /** "3 PM", "15:00", "15 Uhr": the hourly forecast. */
    hour: function (at) { return formatDate('format|h a', at); },
    /** "Seg", "Mon", "Lun", "Mo", "Пн": the short day of the week, capitalized and without the abbreviation's dot. */
    weekday: function (at) {
      var s = formatDate('format|EEE', at).replace(/\.$/, '');
      return s.charAt(0).toUpperCase() + s.substring(1);
    },
    /** "5:21 AM", "05:21": the clock, sunrise and sunset. */
    time: function (at) { return formatDate('format|h:mm a', at); },
    /** "12 min ago" when the data is old (no internet), or empty. */
    staleness: function (at, every) {
      if (!at) return '';
      var age = Date.now() - at;
      if (age < every * 2) return '';
      var m = Math.floor(age / 60000), h = Math.floor(m / 60);
      return m < 60 ? trf('{n} min ago', {n: m}) : trf('{n} h ago', {n: h});
    },
    condition: function (code, day) {
      if (code === undefined || code === null || code < 0) return '';
      if (code === 0) return day ? tr('Clear') : tr('night|Clear');
      if (code === 1) return day ? tr('Mostly Sunny') : tr('Mostly Clear');
      if (code === 2) return tr('Partly Cloudy');
      if (code === 3) return tr('Cloudy');
      if (code === 45 || code === 48) return tr('Fog');
      if (code >= 51 && code <= 57) return tr('Drizzle');
      if (code === 65 || code === 67 || code === 82) return tr('Heavy Rain');
      if ((code >= 71 && code <= 77) || code === 85 || code === 86) return tr('Snow');
      if (code >= 95) return tr('Thunderstorms');
      return tr('Rain');
    },
    symbol: function (code, day) {
      if (code <= 1) return day ? 'sunny' : 'clear_night';
      if (code === 2) return day ? 'partly_cloudy_day' : 'partly_cloudy_night';
      if (code === 3) return 'cloud';
      if (code === 45 || code === 48) return 'foggy';
      if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snowflake';
      if (code >= 95) return 'thunderstorm';
      return 'rainy';
    },
    coinName: function (i) { return i === 3 ? tr('Dollar') : ['Bitcoin', 'Ethereum', 'Solana'][i]; }
  };
})();
