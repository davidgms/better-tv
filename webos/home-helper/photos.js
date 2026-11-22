'use strict';
// Better TV's photos: a small web server in the Home helper. A phone on the same Wi-Fi sends photos to the TV (no
// computer, no account). The phone's page makes each one at most 3840 px first, so the TV only stores it. RESERVE
// stays free for the TV. The phone also sends the day and place of the photo, kept next to it as <name>.json.
//
// The TV's own routes answer only 127.0.0.1; the phone's are under /u/<token>/, a token new at each helper start.
// Routes: handle(). order.json keeps the photos' order and the ones the TV doesn't show (hidden); new photos come
// first and show on the TV.
var fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), cp = require('child_process');
var crypto = require('crypto');

var PORT = 8090;
var RESERVE = 500 * 1024 * 1024;   // the TV needs room for its own updates and apps
var MAX_PHOTO = 20 * 1024 * 1024;  // one photo, already made small by the phone: far less in practice
var MAX_THUMB = 1024 * 1024;       // its small copy for the phone's list: about 40 KB in practice
var NAME = /^[a-z0-9-]{1,64}\.(jpg|jpeg|png|webp)$/;
var TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** dir: where the photos go. disk(done): done(error, {total, free}) in bytes (df by default). remind: reminders.js's,
 *  lp: wiki.js's. settings: the file that keeps the home screen's settings (GET and POST /api/settings). */
function photos(dir, log, disk, remind, lp, settings) {
  var token = crypto.randomBytes(16).toString('hex');
  var inFlight = 0;   // bytes of uploads under way: the reserve counts them before they land
  disk = disk || cached(df(dir), 5000);
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { log('photos folder ' + dir + ': ' + e.code); }

  var STATE = path.join(dir, 'order.json');
  var files = null, kept = {};   // list()'s last reading; info() per photo (its .json is written once)

  /** {order: [names], hidden: [names]} as last saved (names of deleted photos may still be in it: list() skips them). */
  function state() {
    try {
      var st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
      if (Array.isArray(st.order) && Array.isArray(st.hidden)) return st;
    } catch (e) {}
    return { order: [], hidden: [] };
  }

  function save(st) {
    fs.writeFileSync(STATE + '.part', JSON.stringify(st));
    fs.renameSync(STATE + '.part', STATE);   // a power cut mid-write leaves the old file, never half of one
  }

  /** The photos in their order: the ones not placed yet (new) first, newest first; then the saved order. */
  function list() {
    var out = [], at = {};
    state().order.forEach(function (name, i) { at[name] = i; });
    try {
      // The folder's mtime changes with each photo in or out: until then the sizes are the ones seen (status is asked every few seconds).
      var mt = fs.statSync(dir).mtimeMs;
      if (!files || files.at !== mt) {
        files = { at: mt, list: [] };
        fs.readdirSync(dir).forEach(function (name) {
          if (!NAME.test(name)) return;
          try { files.list.push({ name: name, size: fs.statSync(path.join(dir, name)).size }); } catch (e) {}
        });
      }
      out = files.list.slice();
    } catch (e) { files = null; }
    return out.sort(function (a, b) {
      var x = a.name in at, y = b.name in at;
      if (x !== y) return x ? 1 : -1;
      if (x) return at[a.name] - at[b.name];
      return a.name < b.name ? 1 : -1;   // names start with the time they came in
    });
  }

  /** The day and place kept for each photo that has them: {name: {date, place}}. */
  function info(items) {
    var out = {};
    items.forEach(function (p) {
      if (!(p.name in kept)) {
        try { kept[p.name] = JSON.parse(fs.readFileSync(path.join(dir, p.name + '.json'), 'utf8')); } catch (e) { kept[p.name] = null; }
      }
      if (kept[p.name]) out[p.name] = kept[p.name];
    });
    return out;
  }

  function status(done) {
    var items = list(), used = 0;
    items.forEach(function (p) { used += p.size; });
    var names = items.map(function (p) { return p.name; }), hidden = state().hidden;
    disk(function (error, d) {
      done({ photos: names, hidden: hidden.filter(function (n) { return names.indexOf(n) >= 0; }), info: info(items), used: used,
        free: error ? null : d.free, total: error ? null : d.total, reserve: RESERVE,
        full: !error && d.free <= RESERVE, wiki: !!lp });   // wiki: Liquipedia goes through here (wiki.js)
    });
  }

  /** allow: the one origin that may read it from another page (only the TV's own home screen, for /api/status). */
  function json(res, code, body, allow) {
    var head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    if (allow) head['Access-Control-Allow-Origin'] = allow;
    res.writeHead(code, head);
    res.end(JSON.stringify(body));
  }

  function sendPhoto(res, name, thumb) {
    if (!NAME.test(name)) return json(res, 404, { error: 'not found' });
    var file = path.join(dir, name);
    if (thumb && fs.existsSync(file + '.thumb')) file += '.thumb';   // photos sent before thumbs had none
    fs.stat(file, function (error, st) {
      if (error) return json(res, 404, { error: 'not found' });
      var stream = fs.createReadStream(file);
      // Deleted from the phone in between, or the TV went away: never an unhandled error (it would stop the helper).
      stream.on('error', function () { if (!res.headersSent) json(res, 404, { error: 'not found' }); else res.destroy(); });
      stream.on('open', function () {
        res.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()], 'Content-Length': st.size,
          'Cache-Control': 'max-age=31536000, immutable' });   // the phone asks for a thumb only once it's in
        stream.pipe(res);
      });
      res.on('close', function () { stream.destroy(); });
    });
  }

  function receive(req, res) {
    var type = (req.headers['content-type'] || '').split(';')[0].trim();
    var ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
    var length = +req.headers['content-length'];
    if (!ext) return json(res, 415, { error: 'type' });
    if (!length || length > MAX_PHOTO) return json(res, 413, { error: 'size' });
    var gone = false, out = null, part = null, settled = false;
    req.on('aborted', function () { gone = true; if (out) fail(400, 'aborted'); });
    inFlight += length;
    function settle() { if (!settled) { settled = true; inFlight -= length; } }
    function fail(code, why) {
      settle();
      if (out) { out.destroy(); fs.unlink(part, function () {}); }
      if (!res.headersSent) json(res, code, { error: why });
    }
    disk(function (error, d) {
      if (gone) return fail(400, 'aborted');
      // Unknown free space counts as none: the reserve is what keeps the TV working.
      if (error || d.free - inFlight <= RESERVE) return fail(507, 'full');
      var name = Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex') + '.' + ext;
      var file = path.join(dir, name), got = 0;
      part = file + '.part';
      out = fs.createWriteStream(part);
      req.on('data', function (chunk) {
        got += chunk.length;
        if (got > length) { req.destroy(); fail(413, 'size'); }
      });
      out.on('error', function (e) { req.destroy(); fail(e.code === 'ENOSPC' ? 507 : 500, e.code === 'ENOSPC' ? 'full' : 'write'); });
      out.on('finish', function () {
        if (got !== length) return fail(400, 'short');
        fs.rename(part, file, function (e) {
          if (e) return fail(500, 'write');
          settle();
          files = null; delete kept[name];
          var meta = about(req.url);
          if (meta) try { fs.writeFileSync(file + '.json', JSON.stringify(meta)); } catch (e) {}
          if (disk.reset) disk.reset();
          log('photo in: ' + name + ' (' + Math.round(got / 1024) + ' KB)');
          status(function (s) { json(res, 200, { name: name, status: s }); });
        });
      });
      req.pipe(out);
    });
  }

  /** The small copy of a photo already in (a JPEG from the phone), kept as <name>.thumb. */
  function receiveThumb(req, res, name) {
    var length = +req.headers['content-length'];
    if (!NAME.test(name) || !fs.existsSync(path.join(dir, name))) return json(res, 404, { error: 'not found' });
    if ((req.headers['content-type'] || '').split(';')[0].trim() !== 'image/jpeg') return json(res, 415, { error: 'type' });
    if (!length || length > MAX_THUMB) return json(res, 413, { error: 'size' });
    var chunks = [], got = 0;
    req.on('data', function (c) { got += c.length; if (got > length) req.destroy(); else chunks.push(c); });
    req.on('end', function () {
      if (got !== length) return json(res, 400, { error: 'short' });
      var file = path.join(dir, name + '.thumb');
      try { fs.writeFileSync(file + '.part', Buffer.concat(chunks)); fs.renameSync(file + '.part', file); }
      catch (e) { return json(res, 507, { error: 'write' }); }
      json(res, 200, { ok: true });
    });
  }

  /** {list: [{at, text}]}: the home screen's reminders, all of them. */
  function reminderList(req, res, origin) {
    var body = '', big = false;
    req.setEncoding('utf8');
    req.on('data', function (c) { body += c; if (body.length > 64 * 1024) { big = true; req.destroy(); } });
    req.on('end', function () {
      if (big) return json(res, 413, { error: 'size' });
      var q;
      try { q = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'json' }); }
      if (q && typeof q.devmode === 'string') remind.devmode = q.devmode.slice(0, 300);   // in the home screen's language
      json(res, 200, { list: remind.set(q && q.list) }, origin);
    });
  }

  function sendSettings(res, origin) {
    var body;
    try { body = fs.readFileSync(settings, 'utf8'); } catch (e) { return json(res, 404, { error: 'none' }, origin); }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin || '*' });
    res.end(body);
  }

  /** {keys: {name: string}}: the whole set, written in one go (a power cut leaves the old file). */
  function keepSettings(req, res, origin) {
    var body = '', big = false;
    req.setEncoding('utf8');
    req.on('data', function (c) { body += c; if (body.length > 256 * 1024) { big = true; req.destroy(); } });
    req.on('end', function () {
      if (big) return json(res, 413, { error: 'size' }, origin);
      var q;
      try { q = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'json' }, origin); }
      var keys = q && q.keys, ok = keys && typeof keys === 'object' && !Array.isArray(keys) &&
        Object.keys(keys).every(function (k) { return /^btv\.[a-zA-Z]{1,32}$/.test(k) && typeof keys[k] === 'string'; });
      if (!ok) return json(res, 400, { error: 'keys' }, origin);
      try {
        fs.writeFileSync(settings + '.part', JSON.stringify({ keys: keys }));   // readable by the SSH user, for the backup
        fs.renameSync(settings + '.part', settings);
      } catch (e) { log('settings file: ' + e.code); return json(res, 500, { error: e.code }, origin); }
      json(res, 200, { ok: true }, origin);
    });
  }

  /** One change from the phone's page: a new order, photos off or on the TV, photos deleted. */
  function edit(req, res) {
    var body = '', big = false;
    req.setEncoding('utf8');
    req.on('data', function (c) { body += c; if (body.length > 512 * 1024) { big = true; req.destroy(); } });
    req.on('end', function () {
      if (big) return json(res, 413, { error: 'size' });
      var q;
      try { q = JSON.parse(body); } catch (e) { return json(res, 400, { error: 'json' }); }
      function names(k) { return Array.isArray(q && q[k]) ? q[k].filter(function (n) { return typeof n === 'string' && NAME.test(n); }) : []; }
      var st = state(), removed = names('remove'), hide = names('hide'), show = names('show'), order = names('order');
      removed.forEach(function (name) {
        try { fs.unlinkSync(path.join(dir, name)); log('photo out: ' + name); } catch (e) {}
        try { fs.unlinkSync(path.join(dir, name + '.json')); } catch (e) {}
        try { fs.unlinkSync(path.join(dir, name + '.thumb')); } catch (e) {}
        delete kept[name];
      });
      files = null;
      var all = list().map(function (p) { return p.name; });
      if (order.length) {
        // The phone's order first; a photo it didn't know of (sent from another phone meanwhile) keeps its place after.
        var seen = {};
        st.order = order.concat(all).filter(function (n) { if (seen[n] || all.indexOf(n) < 0) return false; return (seen[n] = true); });
      } else {
        st.order = all;   // what shows now becomes the saved order, so new photos keep coming first
      }
      st.hidden = st.hidden.concat(hide).filter(function (n, i, a) {
        return a.indexOf(n) === i && show.indexOf(n) < 0 && all.indexOf(n) >= 0;
      });
      try { save(st); } catch (e) { log('order.json: ' + e.code); return json(res, 500, { error: 'write' }); }
      if (removed.length && disk.reset) disk.reset();
      status(function (s) { json(res, 200, { status: s }); });
    });
  }

  function page(res) {
    fs.readFile(path.join(__dirname, 'upload.html'), function (e, html) {
      if (e) return json(res, 500, { error: 'page' });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    });
  }

  /** The page's font (the home screen's Sora): packed next to the helper by build.py, or in the repo when run from it. */
  function font(res) {
    var packed = path.join(__dirname, 'sora.ttf');
    var file = fs.existsSync(packed) ? packed : path.join(__dirname, '..', '..', 'assets', 'fonts', 'SoraVariable.ttf');
    fs.readFile(file, function (e, data) {
      if (e) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { 'Content-Type': 'font/ttf', 'Cache-Control': 'max-age=31536000' });
      res.end(data);
    });
  }

  function handle(req, res) {
    // Only an IP literal or localhost as Host: a page rebound to this address by DNS has its own name there.
    if (!/^((\d+\.){3}\d+|localhost)(:\d+)?$/.test(req.headers.host || '')) return json(res, 403, { error: 'host' });
    var url = req.url.split('?')[0], local = /^(::ffff:)?127\.0\.0\.1$|^::1$/.test(req.socket.remoteAddress || '');
    var m;
    // The list and the upload address only for the TV's own home screen (a file:// page, origin "null" or file://...):
    // a web page open in the TV's browser is local too, but has an http(s) origin and gets nothing.
    var origin = req.headers.origin;
    if (local && req.method === 'GET' && url === '/api/status') {
      if (origin && !/^(null|file:)/.test(origin)) return json(res, 403, { error: 'origin' });
      return status(function (s) { s.url = address(); json(res, 200, s, origin); });
    }
    if (local && req.method === 'GET' && url === '/api/sys') {
      if (origin && !/^(null|file:)/.test(origin)) return json(res, 403, { error: 'origin' });
      return sys(function (s) {
        disk(function (error, d) {   // the disk the photos and apps go on, as the photo page counts it
          if (!error) s.disk = { total: d.total, used: d.total - d.free };
          json(res, 200, s, origin);
        });
      });
    }
    if (local && req.method === 'POST' && url === '/api/remind' && remind) {
      if (origin && !/^(null|file:)/.test(origin)) return json(res, 403, { error: 'origin' });
      return reminderList(req, res, origin);
    }
    // A copy of the home screen's settings: the TV deletes the app's localStorage with the app.
    if (local && settings && url === '/api/settings' && (req.method === 'GET' || req.method === 'POST')) {
      if (origin && !/^(null|file:)/.test(origin)) return json(res, 403, { error: 'origin' });
      return req.method === 'GET' ? sendSettings(res, origin) : keepSettings(req, res, origin);
    }
    if (local && req.method === 'GET' && (m = /^\/photos\/([^/]+)$/.exec(url))) return sendPhoto(res, m[1]);
    if (local && req.method === 'GET' && (m = /^\/photos\/([^/]+)\/thumb$/.exec(url))) return sendPhoto(res, m[1], true);   // the gallery's strip
    if (local && lp && req.method === 'GET' && (m = /^\/api\/wiki\/([a-z0-9]+)$/.exec(url))) {
      if (origin && !/^(null|file:)/.test(origin)) return json(res, 403, { error: 'origin' });
      return lp.api(m[1], req.url.indexOf('?') < 0 ? '' : req.url.slice(req.url.indexOf('?') + 1), function (code, body) {
        if (code !== 200) return json(res, code, { error: 'liquipedia ' + code }, origin);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origin || '*' });
        res.end(body);
      });
    }
    if (local && lp && req.method === 'GET' && url === '/api/img') {   // an <img>: no origin to check, nothing read back
      var u = /[?&]u=([^&]*)/.exec(req.url);
      var addr = '';
      try { addr = u ? decodeURIComponent(u[1]) : ''; } catch (e) { return json(res, 400, { error: 'address' }); }   // bad %-encoding
      return lp.image(addr, function (code, body, type) {
        if (code !== 200) return json(res, code, { error: 'logo ' + code });
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=31536000' });
        res.end(body);
      });
    }
    if (!(m = /^\/u\/([0-9a-f]{32})(\/.*)?$/.exec(url)) || m[1] !== token) return json(res, 404, { error: 'not found' });
    var rest = m[2] || '';
    // The page at .../<token>/, so its own files (sora.ttf) are found next to it.
    if (req.method === 'GET' && rest === '') { res.writeHead(302, { Location: url + '/' }); return res.end(); }
    if (req.method === 'GET' && rest === '/') return page(res);
    if (req.method === 'GET' && rest === '/sora.ttf') return font(res);
    if (req.method === 'GET' && rest === '/status') return status(function (s) { json(res, 200, s); });
    if (req.method === 'POST' && rest === '/photos') return receive(req, res);
    if (req.method === 'POST' && rest === '/edit') return edit(req, res);
    if (req.method === 'GET' && (m = /^\/photos\/([^/]+)$/.exec(rest))) return sendPhoto(res, m[1]);
    if ((m = /^\/photos\/([^/]+)\/thumb$/.exec(rest))) {
      if (req.method === 'GET') return sendPhoto(res, m[1], true);
      if (req.method === 'POST') return receiveThumb(req, res, m[1]);
    }
    json(res, 404, { error: 'not found' });
  }

  function address() {
    // The home network's address: a private one first (a VPN's or a link-local one isn't the phone's network).
    var ip = null, best = 3, nets = os.networkInterfaces();
    Object.keys(nets).forEach(function (n) {
      nets[n].forEach(function (a) {
        if (a.internal || !(a.family === 'IPv4' || a.family === 4)) return;
        var rank = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address) ? 0 : a.address.indexOf('169.254.') === 0 ? 2 : 1;
        if (rank < best) { best = rank; ip = a.address; }
      });
    });
    return ip ? 'http://' + ip + ':' + server.address().port + '/u/' + token : null;
  }

  var server = http.createServer(handle);
  server.requestTimeout = 60000;   // a phone that stops sending mid-photo doesn't hold a socket and a file forever
  server.headersTimeout = 10000;
  // A cap on the LAN's sockets only (maxConnections counted the TV's own too: 8 idle phones' sockets starved the home screen).
  var lan = 0;
  server.on('connection', function (sock) {
    if (/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(sock.remoteAddress || '')) return;
    if (lan >= 8) return sock.destroy();
    lan++;
    sock.on('close', function () { lan--; });
  });
  return {
    server: server,
    token: token,
    listen: function (port, done) {
      port = port === undefined ? PORT : port;
      var tries = 0;
      // After an update the old helper may hold the port for a moment while it leaves: try again a few times.
      server.on('error', function (e) {
        log('photo server: ' + e.code);
        if (e.code === 'EADDRINUSE' && ++tries <= 10) setTimeout(function () { server.listen(port, '0.0.0.0'); }, 2000);
      });
      server.listen(port, '0.0.0.0', done);
    }
  };
}

/** date and place from an upload's address, checked: they come from the phone and show on the TV. null without them. */
function about(url) {
  var q = {}, out = {};
  (url.split('?')[1] || '').split('&').forEach(function (kv) {
    var i = kv.indexOf('=');
    if (i > 0) try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) {}
  });
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.date || '')) out.date = q.date;
  var place = (q.place || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (place) out.place = place;
  return out.date || out.place ? out : null;
}

/** disk() answers again within ms from the last answer (status is asked every few seconds while the TV shows it). */
function cached(disk, ms) {
  var at = 0, last = null;
  function ask(done) {
    if (last && Date.now() - at < ms) return done(null, last);
    disk(function (error, d) {
      if (!error) { last = d; at = Date.now(); }
      done(error, d);
    });
  }
  ask.reset = function () { last = null; };   // after a write or a delete: the next answer is fresh
  return ask;
}

/** The TV's disk where dir is: busybox df, in 1 KB blocks. */
function df(dir) {
  return function (done) {
    cp.execFile('df', ['-P', '-k', dir], { timeout: 5000 }, function (error, out) {
      var cols = !error && out.trim().split('\n').pop().split(/\s+/);
      if (!cols || cols.length < 4 || isNaN(+cols[1]) || isNaN(+cols[3])) return done(error || new Error('df'));
      done(null, { total: +cols[1] * 1024, free: +cols[3] * 1024 });
    });
  };
}

/** The TV's load for its home screen: CPU busy over half a second (all cores), RAM in use as free(1) counts it
 *  (MemAvailable: the cache the system gives back is not in use). done({cpu: 0-100, cores, ram: {total, used}}). */
function sys(done) {
  function times() {
    return os.cpus().reduce(function (t, c) {
      var x = c.times, busy = x.user + x.nice + x.sys + x.irq;
      return { busy: t.busy + busy, all: t.all + busy + x.idle };
    }, { busy: 0, all: 0 });
  }
  var a = times();
  setTimeout(function () {
    var b = times(), mem = {};
    try {
      fs.readFileSync('/proc/meminfo', 'utf8').split('\n').forEach(function (l) {
        var m = /^(\w+):\s+(\d+)/.exec(l);
        if (m) mem[m[1]] = +m[2] * 1024;
      });
    } catch (e) {}
    var total = mem.MemTotal || os.totalmem(), free = mem.MemAvailable != null ? mem.MemAvailable : os.freemem(), net = '';
    try { net = fs.readFileSync('/proc/net/wireless', 'utf8'); } catch (e) {}
    done({ cpu: b.all > a.all ? Math.round(100 * (b.busy - a.busy) / (b.all - a.all)) : null, cores: os.cpus().length,
      ram: { total: total, used: total - free }, wifi: wifiLevel(net) });
  }, 500);
}

/** The Wi-Fi signal in dBm from /proc/net/wireless (the page can't read it): wlan0's "level", which the driver
 *  gives as a byte (202 = -54 dBm); null without the line or with level 0. */
function wifiLevel(text) {
  var m = /^\s*wlan0:\s+\S+\s+\S+\s+(-?[\d.]+)/m.exec(text || ''), v = m ? Math.round(parseFloat(m[1])) : 0;
  return v ? (v > 63 ? v - 256 : v) : null;
}

module.exports = { photos: photos, sys: sys, wifiLevel: wifiLevel, about: about, df: df, PORT: PORT, RESERVE: RESERVE };
