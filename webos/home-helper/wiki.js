'use strict';
// Liquipedia (the esports games and team logos) for the home screen, the way its API terms ask
// (liquipedia.net/api-terms-of-use): a User-Agent that names the app and where to reach it, gzip, and one queue for
// every wiki, a page parse every 30 s at most and anything else every 2 s. The TV's browser can't set its User-Agent,
// and its own (a 2014 Chrome) is one Liquipedia blocks as obsolete: the home screen asks here instead.
// - A 429 (the address blocked) stops every call for BLOCK: asking while blocked keeps the block on.
// - An answer is kept AGAIN, so a home screen that opens again doesn't ask twice.
// - A team logo is kept on disk for good (logos/<sha1 of its address>), so each one is fetched once.
//
// Routes (photos.js, from the TV only): GET /api/wiki/<wiki>?<query> (the API's answer as is), GET /api/img?u=<address>.
var https = require('https'), zlib = require('zlib'), fs = require('fs'), path = require('path'), crypto = require('crypto');

var UA = 'BetterTV/' + require('./appinfo.json').version + ' (https://github.com/davidgms/better-tv; LG webOS home screen)';
var PARSE_GAP = 30000, GAP = 2000, IMG_GAP = 1000;
var BLOCK = 15 * 60000, AGAIN = 10 * 60000;
var MAX = 4 * 1024 * 1024;   // an answer: Liquipedia:Matches is about 400 KB of HTML, a logo a few KB
var IMG = /^https:\/\/liquipedia\.net\/commons\/images\/[A-Za-z0-9_.\/%()~-]+\.(png|jpe?g|gif|webp|svg)$/;
var TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

/** dir: where the logos are kept. get(url, done(error, status, body)): https by default (a stand-in in the self-check). */
function wiki(dir, log, get) {
  get = get || fetch;
  var next = 0, nextImg = 0, blockedUntil = 0, answers = {}, missing = {};

  /** Through the queue: done(status, body). At most one call waits per address (the same one asked twice shares it). */
  var waiting = {};
  function ask(url, img, gap, done) {
    if (Date.now() < blockedUntil) return done(429, null);
    if (waiting[url]) return waiting[url].push(done);
    waiting[url] = [done];
    var now = Date.now(), at = Math.max(now, img ? nextImg : next);
    if (img) nextImg = at + gap; else next = at + gap;
    setTimeout(function () {
      var all = function (status, body) { var list = waiting[url]; delete waiting[url]; list.forEach(function (d) { d(status, body); }); };
      if (Date.now() < blockedUntil) return all(429, null);
      get(url, function (error, status, body) {
        if (status === 429) { blockedUntil = Date.now() + BLOCK; log('liquipedia: 429, nothing asked for ' + BLOCK / 60000 + ' min'); }
        if (error) log('liquipedia: ' + error.message + ' ' + url.slice(0, 120));
        all(error ? 502 : status, body);
      });
    }, at - now);
  }

  return {
    /** The API's answer for one wiki (its name: letters and digits) and query, done(status, body as a Buffer). */
    api: function (name, query, done) {
      if (!/^[a-z0-9]{2,40}$/.test(name) || /[\r\n#]/.test(query) || query.length > 2000) return done(400, null);
      var url = 'https://liquipedia.net/' + name + '/api.php?' + query.replace(/(^|&)(format|origin)=[^&]*/g, '') + '&format=json';
      var kept = answers[url];
      if (kept && Date.now() - kept.at < AGAIN) return done(200, kept.body);
      ask(url, false, /(^|&)action=parse(&|$)/.test(query) ? PARSE_GAP : GAP, function (status, body) {
        if (status === 200) {
          for (var u in answers) if (Date.now() - answers[u].at >= AGAIN) delete answers[u];
          answers[url] = { at: Date.now(), body: body };
        }
        done(status, body);
      });
    },

    /** A logo on Liquipedia, done(status, body, type): from the disk, or fetched once and kept. */
    image: function (url, done) {
      var m = IMG.exec(url || '');
      if (!m) return done(400, null);
      var type = TYPES[m[1].toLowerCase()], file = path.join(dir, crypto.createHash('sha1').update(url).digest('hex') + '.' + m[1]);
      fs.readFile(file, function (e, data) {
        if (!e) return done(200, data, type);
        if (missing[url] && Date.now() - missing[url] < 86400000) return done(404, null);   // a size Liquipedia lacks: once a day
        ask(url, true, IMG_GAP, function (status, body) {
          if (status === 404) missing[url] = Date.now();
          if (status !== 200) return done(status, null);
          try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, body); } catch (er) { log('logo: ' + er.message); }
          done(200, body, type);
        });
      });
    }
  };
}

/** GET with the app's User-Agent and gzip: done(error, status, body). */
function fetch(url, done) {
  var over = false;
  function end(e, status, body) { if (!over) { over = true; done(e, status, body); } }
  var req = https.get(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' }, timeout: 20000 }, function (res) {
    var parts = [], size = 0;
    res.on('data', function (c) { size += c.length; if (size > MAX) { req.destroy(); end(new Error('too big')); } else parts.push(c); });
    res.on('end', function () {
      var body = Buffer.concat(parts);
      if (!/gzip/.test(res.headers['content-encoding'] || '')) return end(null, res.statusCode, body);
      zlib.gunzip(body, function (e, plain) { end(e, res.statusCode, plain); });
    });
    res.on('error', function (e) { end(e); });
  });
  req.on('timeout', function () { req.destroy(new Error('timeout')); });
  req.on('error', function (e) { end(e); });
}

module.exports = { wiki: wiki, UA: UA, PARSE_GAP: PARSE_GAP, GAP: GAP };
