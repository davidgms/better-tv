'use strict';
// Better TV Home helper (no root, as the Developer Mode user), which makes Better TV the home screen:
// - The Home key opens Better TV, and again after DELAY in case LG Home (started by the same press) lands on top.
//   The helper only listens, it never grabs the remote: every key still reaches the TV.
// - When LG Home comes to the front some other way (Back out of an app), or the TV turns on, it opens Better TV,
//   whatever comes up first (the TV wakes on its last input, Live TV or an HDMI port). It sees the app in front
//   through the remote control API (127.0.0.1:3000, the one LG's phone app uses). The TV asks once to allow it, and
//   the key it gives back is kept in KEY.
// - Home twice quickly stays on LG Home, until a single Home or another app.
//
//   node home-helper.js          run it
//   node home-helper.js --test   self-check of the logic, no TV needed
process.env.UV_THREADPOOL_SIZE = '16';   // one blocking read per remote device; the default pool is 4
var fs = require('fs'), cp = require('child_process'), net = require('net');

var APP = 'io.bettertv';
var LG_HOME = 'com.webos.app.home';
var HOME = 773;   // Linux key code of the Home key on LG remotes
// ponytail: fixed second open; the foreground watch below covers it once paired, this is for before (or without) it
var DELAY = +(process.env.BTV_HOME_DELAY || 700);
var SAME_PRESS = 150;   // one press can arrive from two devices at once
var SIZE = /64/.test(process.arch) ? 24 : 16;   // struct input_event: 32-bit userspace on webOS is 16 bytes
var LOG = process.env.BTV_HOME_LOG || __dirname + '/home-helper.log';
var KEY = process.env.BTV_HOME_KEY || LOG.replace(/\.log$/, '') + '.key';   // next to the log: the app's folder is read-only

function log(text) {
  try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + text + '\n'); } catch (e) {}
}

/** The decisions: home() for each Home key press, foreground(appId) for each app that comes to the front.
 *  watching(): the foreground watch is on, so LG Home landing on top is seen (and opens Better TV) without a 2nd open. */
function helper(launch, now, watching) {
  var pending = null, last = -Infinity, stayOnLG = false, noneSince = null, current = '';
  var ASLEEP = 3000;   // no app in front this long: the TV was off (between apps it's a moment)
  return {
    home: function () {
      var t = now();
      if (t - last < SAME_PRESS) return;
      last = t;
      if (pending) {   // second press while waiting: the person wants LG Home
        clearTimeout(pending);
        pending = null;
        stayOnLG = true;
        log('double Home: staying on LG Home');
        return;
      }
      stayOnLG = false;
      launch();
      pending = setTimeout(function () {
        pending = null;
        if (!watching || !watching() || current === LG_HOME) launch();   // LG Home after it lands: foreground() opens it
      }, DELAY);
    },
    foreground: function (id) {
      current = id;
      if (!id) { if (noneSince === null) noneSince = now(); return; }
      var woke = noneSince !== null && now() - noneSince >= ASLEEP;
      if (woke) stayOnLG = false;   // a double Home lasts until the TV sleeps
      noneSince = null;
      if (woke && id !== APP && id !== LG_HOME) { log('woke on ' + id); if (!pending) launch(); return; }
      if (id === LG_HOME) {
        if (!stayOnLG && !pending) launch();   // pending: the key press already opens it
      } else if (id !== APP) {
        stayOnLG = false;
      }
    }
  };
}

var apiLaunch = null;   // set while the remote control API is connected: opening through it skips starting a process

function launch(params) {
  params = Object.assign({ at: Date.now() }, params);   // a fresh open: a page the TV reloaded comes to the front (web/home.js)
  if (apiLaunch) { apiLaunch(params); return; }
  cp.execFile('luna-send-pub', ['-n', '1', 'luna://com.webos.applicationManager/launch', JSON.stringify({ id: APP, params: params })],
    { timeout: 5000 }, function (error, out) { log('launch ' + APP + ': ' + (error ? String(error) : out.trim())); });
}

/** A toast on the TV, over whatever app is in front (LG's own look and place, our text). */
function toast(text) {
  cp.execFile('luna-send-pub', ['-n', '1', 'luna://com.webos.notification/createToast',
    JSON.stringify({ sourceId: 'io.bettertv.homehelper', message: text })],
    { timeout: 5000 }, function (error, out) { log('toast: ' + (error ? String(error) : out.trim())); });
}

function remotes() {
  // "N: Name=..." then "H: Handlers=... eventN" for each device
  var list = [], name = '';
  try {
    fs.readFileSync('/proc/bus/input/devices', 'utf8').split('\n').forEach(function (line) {
      var n = /^N: Name="(.*)"/.exec(line), h = /^H: Handlers=.*\b(event\d+)/.exec(line);
      if (n) name = n[1];
      if (h && /^LGE /.test(name)) list.push({ name: name, path: '/dev/input/' + h[1] });
    });
  } catch (e) { log('cannot read the input devices: ' + e.code); }
  return list;
}

var reading = {};

function listen(device, home) {
  if (reading[device.path]) return;
  reading[device.path] = true;
  var stream = fs.createReadStream(device.path);
  stream.on('data', function (chunk) {
    for (var at = 0; at + SIZE <= chunk.length; at += SIZE) {
      var type = chunk.readUInt16LE(at + SIZE - 8), code = chunk.readUInt16LE(at + SIZE - 6);
      var value = chunk.readInt32LE(at + SIZE - 4);
      if (type === 1 && code === HOME && value === 1) { log('Home from ' + device.name); home(); }
    }
  });
  stream.on('error', function (e) { log('cannot read ' + device.path + ' (' + device.name + '): ' + e.code); });
  stream.on('close', function () { delete reading[device.path]; });   // a remote that came back is picked up by the next scan
}

/** Masked client text frame (as webos/service/service.js sends them). */
function frame(text) {
  var data = Buffer.from(text), n = data.length;
  var mask = Buffer.from([Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256]);
  for (var i = 0; i < n; i++) data[i] ^= mask[i % 4];
  return Buffer.concat([Buffer.from(n < 126 ? [0x81, 0x80 | n] : [0x81, 0xfe, n >> 8, n & 0xff]), mask, data]);
}

var askAgain = null;   // set while the TV said no to pairing: the next Home press asks again

/** Calls onApp(appId) for each app that comes to the front, reconnecting if the TV closes the connection. */
function watchForeground(onApp) {
  var key = '';
  try { key = fs.readFileSync(KEY, 'utf8').trim(); } catch (e) {}
  var socket = net.connect(3000, '127.0.0.1'), buf = Buffer.alloc(0), open = false, text = '', refused = false;
  function send(obj) { socket.write(frame(JSON.stringify(obj))); }
  var sentAt = 0, lastParams;
  function onMessage(m) {
    if (m.type === 'registered') {
      if (m.payload['client-key'] !== key) {
        key = m.payload['client-key'];
        try { fs.writeFileSync(KEY, key, { mode: 384 }); log('paired with the remote control API'); }
        catch (e) { log('paired, but cannot keep the key in ' + KEY + ': ' + e.code); }
      }
      send({ type: 'subscribe', id: 'fg', uri: 'ssap://com.webos.applicationManager/getForegroundAppInfo' });
      apiLaunch = function (params) {
        sentAt = Date.now();
        lastParams = params;
        send({ type: 'request', id: 'launch', uri: 'ssap://system.launcher/launch', payload: { id: APP, params: params } });
      };
    } else if (m.id === 'launch') {
      log('launch ' + APP + ' (API, ' + (Date.now() - sentAt) + ' ms): ' + (m.type === 'error' ? m.error : 'ok'));
      if (m.type === 'error') { apiLaunch = null; launch(lastParams); }   // without the LAUNCH permission: the usual way
    } else if (m.id === 'fg' && m.payload && typeof m.payload.appId === 'string') {
      log('foreground ' + (m.payload.appId || '(none)'));
      onApp(m.payload.appId);
    } else if (m.type === 'error') {
      log('remote control API: ' + m.error);
      // A "no" (or the prompt timing out, which says the same) is asked again only at the next Home press, when
      // someone is at the TV; "too many pairing requests" and the like pass by themselves.
      if (m.id === 'register') refused = /denied|reject|cancel/i.test(m.error);
      socket.destroy();
    } else if (m.payload && m.payload.pairingType) {
      log('waiting for "Allow" on the TV');
    }
  }
  socket.on('connect', function () {
    socket.write('GET / HTTP/1.1\r\nHost: 127.0.0.1:3000\r\nOrigin: file://\r\nUpgrade: websocket\r\n' +
      'Connection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ZnJlZW15dHYtaG9tZS1oZWxwZXI=\r\n\r\n');
  });
  socket.on('data', function (chunk) {
    buf = Buffer.concat([buf, chunk]);
    if (!open) {
      var end = buf.toString('binary').indexOf('\r\n\r\n');
      if (end < 0) return;
      if (!/^HTTP\/1\.1 101/.test(buf.toString('utf8', 0, 12))) { socket.destroy(); return; }
      open = true;
      buf = buf.slice(end + 4);
      var payload = { forcePairing: false, pairingType: 'PROMPT',
        manifest: { manifestVersion: 1, appVersion: '1.0', appId: 'io.bettertv.homehelper',
          localizedAppNames: { '': 'Better TV Home helper' }, permissions: ['READ_RUNNING_APPS', 'READ_CURRENT_CHANNEL', 'LAUNCH'] } };
      if (key) payload['client-key'] = key;
      send({ type: 'register', id: 'register', payload: payload });
    }
    while (buf.length >= 2) {   // server frames: unmasked, a message possibly in several (until FIN)
      var fin = buf[0] & 0x80, op = buf[0] & 0x0f, n = buf[1] & 0x7f, off = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); off = 4; }
      else if (n === 127) { if (buf.length < 10) return; n = buf.readUInt32BE(6); off = 10; }
      if (buf.length < off + n) return;
      var data = buf.slice(off, off + n);
      buf = buf.slice(off + n);
      if (op === 8) { socket.destroy(); return; }
      if (op === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, 0x80 | data.length, 0, 0, 0, 0]), data])); continue; }
      if (op !== 1 && op !== 0) continue;
      text += data.toString('utf8');
      if (!fin) continue;
      var m = null;
      try { m = JSON.parse(text); } catch (e) {}
      text = '';
      if (m) onMessage(m);
    }
  });
  socket.on('error', function (e) { log('remote control API connection: ' + e.code); });
  socket.on('close', function () {
    apiLaunch = null;
    var again = function () { askAgain = null; watchForeground(onApp); };
    if (refused) askAgain = again; else setTimeout(again, open ? 10000 : 60000);
  });
}

// LG's screensaver, over any app: Better TV's instead. The TV asks each signed-up client before it shows its own
// (about every 3 minutes), and a "no" keeps it away; any "yes", or a client silent for about 5 s, lets it in (seen on
// the TV). Better TV's page signs up only while in front. luna-send-pub only writes through a terminal (on a pipe its
// output waits in a buffer), so it runs under script(1).
var SAVER = 'luna://com.webos.service.tvpower/power/', SELF = 'io.bettertv.homehelper';
var saverChild = null;   // killed with the helper at an update: it outlived a SIGKILL of the helper (seen on the TV)
var INPUT = /^com\.webos\.app\.(hdmi|livetv|tvinput|externalinput)/;

/** take(done) for each request from the TV: done(true) keeps LG's screensaver away (the caller shows Better TV's). */
function watchSaver(take) {
  // A sign-up left by an earlier helper (an update kills it, its luna-send-pub can live on) would refuse ours (-3) and
  // stay silent: out first.
  cp.execFile('luna-send-pub', ['-n', '1', SAVER + 'registerScreenSaverRequest',
    JSON.stringify({ subscribe: false, clientName: SELF })], { timeout: 5000 }, function () {
    var c = saverChild = cp.spawn('script', ['-qc', 'luna-send-pub -i ' + SAVER + "registerScreenSaverRequest '" +
      JSON.stringify({ subscribe: true, clientName: SELF }) + "'", '/dev/null']), buf = '', again = false;
    function retry() { if (again) return; again = true; setTimeout(function () { watchSaver(take); }, 60000); }
    c.stdout.setEncoding('utf8');
    c.stdout.on('data', function (d) {
      var lines = (buf + d).split(/\r?\n/);
      buf = lines.pop();
      lines.forEach(function (line) {
        var m = null, at = Date.now();
        try { m = JSON.parse(line); } catch (e) {}
        if (m && m.returnValue === false) { log('screensaver watch: ' + line.trim()); c.kill(); return; }
        if (!m || m.timestamp === undefined) return;
        take(function (ours) {
          log('LG asked for its screensaver: ' + (ours ? 'no' : 'yes') + ' (' + (Date.now() - at) + ' ms)');
          cp.execFile('luna-send-pub', ['-n', '1', SAVER + 'responseScreenSaverRequest',
            JSON.stringify({ clientName: SELF, ack: !ours, timestamp: m.timestamp })], { timeout: 5000 }, function () {});
        });
      });
    });
    c.on('error', function (e) { log('screensaver watch: ' + e.code); retry(); });
    c.on('exit', retry);
  });
}

/** done(true) while a video plays in front: LG asks during a film too, and the film's app answers for itself. */
function playing(done) {
  cp.execFile('script', ['-qc', "luna-send-pub -n 1 luna://com.webos.media/getForegroundAppInfo '{}'", '/dev/null'],
    { timeout: 5000 }, function (e, out) {
      if (!/"returnValue"\s*:\s*true/.test(out)) log('video check failed: ' + (e ? e.code || e.message : String(out).trim().slice(0, 200)));
      done(!/"returnValue"\s*:\s*true/.test(out) || /"playState"\s*:\s*"playing"/.test(out));   // no answer: don't risk it
    });
}

/** Better TV's screensaver setting, from the copy of its settings (photos.js keeps it): 'photos', 'clock' or 'off'. */
function saverSetting(file) {
  try { return JSON.parse(JSON.parse(fs.readFileSync(file, 'utf8')).keys['btv.prefs']).saver || 'photos'; }
  catch (e) { return 'photos'; }
}

// Developer Mode's EXTEND, once a day: when the session runs out (about 40 days) the TV removes Better TV and this
// helper. The same call the Developer Mode app makes, with the TV's own session token (never logged).
var DEV_TOKEN = '/var/luna/preferences/devmode_enabled';
var DEV_RESET = 'https://developer.lge.com/secure/ResetDevModeSession.dev?sessionToken=';
var HOUR = 3600000, DAY = 24 * HOUR;

function keepDevMode() {
  var token = '', done = false;
  try { token = fs.readFileSync(DEV_TOKEN, 'utf8').trim(); } catch (e) {}
  if (!/^[0-9a-f]{64}$/i.test(token)) { log('dev mode: no session token'); return setTimeout(keepDevMode, DAY); }
  function next(text, wait) {
    if (done) return;
    done = true;
    log('dev mode: ' + text);
    setTimeout(keepDevMode, wait);
  }
  require('https').get(DEV_RESET + token, { timeout: 20000 }, function (res) {
    var body = '';
    res.setEncoding('utf8');
    res.on('data', function (c) { body += c; });
    res.on('end', function () {
      var r = {};
      try { r = JSON.parse(body); } catch (e) {}
      if (r.result === 'success') next('extended', DAY);   // back to about 1000 hours
      else next('extend failed: ' + res.statusCode + ' ' + (r.errorCode || '') + ' ' + (r.errorMsg || ''), HOUR);
    });
  }).on('timeout', function () { this.destroy(new Error('timeout')); })
    .on('error', function (e) { next('extend failed: ' + e.message, HOUR); });
}

function main() {
  // Nothing may stop the helper (the Home key): log and go on.
  process.on('uncaughtException', function (e) { log('uncaught: ' + (e && e.stack || e)); });
  process.on('unhandledRejection', function (e) { log('unhandled: ' + (e && e.stack || e)); });
  if (process.env.BTV_HOME_PID) fs.writeFileSync(process.env.BTV_HOME_PID, String(process.pid));
  // An update replaces this file: start the new one and leave (the Developer Mode user can't stop this process).
  // SIGKILL, not process.exit: exit waits for the blocked /dev/input reads, and the old process kept the photo port
  // (the new one got EADDRINUSE on the TV).
  fs.watchFile(__filename, { interval: 5000 }, function () {
    // A file that doesn't load would leave no helper at all: keep this one running.
    var ok = cp.spawnSync(process.execPath, ['--check', __filename], { timeout: 10000 });
    if (ok.status !== 0) return log('updated, but the new file does not load: staying');
    log('updated: restarting');
    if (saverChild) try { saverChild.kill('SIGKILL'); } catch (e) {}   // its luna-send-pub goes with the terminal
    cp.spawn(process.execPath, [__filename], { detached: true, stdio: 'ignore' }).unref();
    process.kill(process.pid, 'SIGKILL');
  });
  var h = helper(launch, Date.now, function () { return !!apiLaunch; });
  var list = remotes();
  log('start pid ' + process.pid + ', arch ' + process.arch + ', delay ' + DELAY + ' ms, devices: ' +
    list.map(function (d) { return d.path + ' ' + d.name; }).join(', '));
  function onHome() { h.home(); if (askAgain) askAgain(); }
  list.forEach(function (d) { listen(d, onHome); });
  // A remote that reconnects gets a new device: look again now and then (a read of one small file).
  setInterval(function () { remotes().forEach(function (d) { listen(d, onHome); }); }, 5 * 60000);
  setTimeout(keepDevMode, 2 * 60000);   // after the TV's network is up
  // Photos, game reminders and a copy of the home screen's settings are kept next to the log (the app's own folder is
  // read-only, and the TV's own storage is read-only to Developer Mode apps). webos/install.py copies them to the
  // computer at each install and puts them back after Developer Mode wiped them.
  var dir = require('path').dirname(LOG), remind = require('./reminders').reminders(dir + '/btv-reminders.json', toast, log);
  require('./photos').photos(dir + '/btv-photos', log, null, remind, require('./wiki').wiki(dir + '/btv-logos', log),
    dir + '/btv-settings.json').listen();
  // LG offers the Developer Mode app's update when it opens, and an update can turn Developer Mode off (the TV then
  // removes both apps). The helper can't read the TV's prompt, so it warns each time that app comes to the front.
  var warnedAt = 0, front = '', appAt = 0;
  setTimeout(function () { playing(function (busy) { log('video check: ' + (busy ? 'busy' : 'ok')); }); }, 5000);
  watchSaver(function (done) {
    // Over another app, with no video playing: Better TV opens on its screensaver, and a button takes the person back
    // to that app. Over Better TV, a "no" too: LG asks again every 3 minutes, and the page's own answer can be missing
    // (seen on the TV: LG's came over ours).
    var from = front, asked = Date.now();
    if (!from || saverSetting(dir + '/btv-settings.json') === 'off') return done(false);
    if (from === APP) return done(true);
    if (INPUT.test(from)) return done(false);   // a box or Live TV: no playState to tell a film from a menu
    playing(function (busy) {
      if (busy || from !== front) return done(false);
      log('screensaver over ' + from + ': Better TV');
      launch({ saver: true, from: from });
      done(true);
      // A closed Better TV takes a while to start, and LG's screensaver can come up first and keep it under: again.
      setTimeout(function () {
        if (front !== from || appAt >= asked) return;   // it came up (the person may be back in their app)
        log('screensaver: Better TV not in front, opening it again');
        launch({ saver: true, from: from });
      }, 4000);
    });
  });
  watchForeground(function (id) {
    front = id;
    if (id === APP) appAt = Date.now();
    h.foreground(id);
    if (id !== 'com.palmdts.devmode' || Date.now() - warnedAt < 10 * 60000) return;
    warnedAt = Date.now();
    toast(remind.devmode || 'Updating Developer Mode can remove Better TV with its photos and settings. Ask for a backup first.');
  });
}

function test() {
  var assert = require('assert'), clock = 0, launched = 0;
  require('./photos').sys(function (s) {   // the real machine: numbers in range
    assert.ok(s.cpu >= 0 && s.cpu <= 100 && s.cores > 0 && s.ram.used > 0 && s.ram.used < s.ram.total, 'CPU and RAM in use');
  });
  var wifi = require('./photos').wifiLevel, head = 'Inter-| sta-|   Quality        |   Discarded packets\n face | tus | link level noise |  nwid\n';
  assert.strictEqual(wifi(head + ' wlan0: 0000   50.  202.  -256        0      0      0      0      0        0\n'), -54, 'a byte level');
  assert.strictEqual(wifi(head + ' wlan0: 0000   60.  -48.  -95        0\n'), -48, 'a signed level');
  assert.strictEqual(wifi(head + ' wlan0: 0000    0.    0.  -256        0\n'), null, 'level 0: no signal data');
  assert.strictEqual(wifi(head), null, 'no wlan0 line');
  var h = helper(function () { launched++; }, function () { return clock; });
  h.foreground(LG_HOME);
  assert.strictEqual(launched, 1, 'LG Home in front opens Better TV');
  h.foreground('youtube.leanback.v4');
  h.home(); clock += 50; h.home();            // the same press from two devices
  assert.strictEqual(launched, 2, 'a press opens Better TV at once');
  h.foreground(LG_HOME);
  assert.strictEqual(launched, 2, 'not again while the press opens it');
  setTimeout(function () {
    assert.strictEqual(launched, 3, 'and once more after the delay');
    clock += 1000; h.home(); clock += 300; h.home();   // double press
    h.foreground(APP); h.foreground(LG_HOME);
    setTimeout(function () {
      assert.strictEqual(launched, 4, 'a double press opens it only at once, then stays on LG Home');
      h.foreground(LG_HOME);
      assert.strictEqual(launched, 4, 'and LG Home stays');
      h.foreground('youtube.leanback.v4'); h.foreground(LG_HOME);
      assert.strictEqual(launched, 5, 'until another app: then LG Home opens Better TV again');
      clock += 1000; h.home(); clock += 300; h.home();   // double press again, then the TV sleeps and wakes
      h.foreground(LG_HOME); h.foreground(''); clock += 500; h.foreground(LG_HOME);
      assert.strictEqual(launched, 6, 'a moment without an app keeps LG Home');
      h.foreground(''); clock += 8000; h.foreground(LG_HOME);
      assert.strictEqual(launched, 7, 'waking up on LG Home opens Better TV');
      h.foreground('com.webos.app.hdmi2'); h.foreground(''); clock += 8000; h.foreground('com.webos.app.hdmi2');
      assert.strictEqual(launched, 8, 'waking up on an input opens Better TV');
      h.foreground(''); clock += 500; h.foreground('com.webos.app.hdmi1');
      assert.strictEqual(launched, 8, 'a moment without an app keeps the input');
      var seen = true, w = helper(function () { launched++; }, function () { return clock; }, function () { return seen; });
      launched = 0;
      w.foreground('youtube.leanback.v4'); clock += 5000; w.home();
      setTimeout(function () {
        assert.strictEqual(launched, 1, 'watching: one open per press, not a second one after the delay');
        w.foreground(LG_HOME);
        assert.strictEqual(launched, 2, 'and LG Home landing later opens it once');
        w.foreground(APP); clock += 5000; w.home(); w.foreground(LG_HOME);
        setTimeout(function () {
          assert.strictEqual(launched, 4, 'LG Home landing during the delay: opened when the delay ends');
      testPhotos(function () { testReminders(function () { testWiki(function () { console.log('home-helper self-check passed'); }); }); });
        }, DELAY + 50);
      }, DELAY + 50);
    }, DELAY + 50);
  }, DELAY + 50);
}

/** Liquipedia (wiki.js), with a stand-in for the web: its name and gzip go out, the same answer isn't asked twice, a 429
 *  stops the next call, a logo is fetched once and then read from the disk, a bad address is refused. */
function testWiki(done) {
  var assert = require('assert'), os = require('os'), path = require('path'), W = require('./wiki');
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btv-wiki-')), calls = [], answer = 200;
  var lp = W.wiki(dir, function () {}, function (url, cb) { calls.push(url); setImmediate(function () { cb(null, answer, Buffer.from('{"ok":1}')); }); });
  assert.ok(/^BetterTV\/\d/.test(W.UA), 'the app names itself');
  lp.api('Bad Name', 'action=parse', function (code) {
    assert.strictEqual(code, 400, 'only a wiki name');
    lp.api('rainbowsix', 'action=query&list=x&format=json&origin=*', function (code, body) {
      assert.strictEqual(code, 200);
      assert.strictEqual(calls[0], 'https://liquipedia.net/rainbowsix/api.php?action=query&list=x&format=json', 'its own format, no origin');
      lp.api('rainbowsix', 'action=query&list=x', function (code2, body2) {
        assert.strictEqual(calls.length, 1, 'the same question, answered from what was kept');
        assert.strictEqual(String(body2), String(body));
        answer = 429;
        lp.api('dota2', 'action=query&list=y', function (code3) {
          assert.strictEqual(code3, 429);
          lp.api('dota2', 'action=query&list=z', function (code4) {
            assert.strictEqual(code4, 429, 'blocked: nothing asked');
            assert.strictEqual(calls.length, 2, 'the call after a 429 never went out');
            var lp2 = W.wiki(dir, function () {}, function (url, cb) { calls.push(url); cb(null, 200, Buffer.from('PNG')); });
            var logo = 'https://liquipedia.net/commons/images/thumb/a/ab/Team_X_darkmode.png/100px-Team_X_darkmode.png';
            lp2.image(logo, function (c1, b1, type) {
              assert.strictEqual(c1, 200); assert.strictEqual(type, 'image/png');
              lp2.image(logo, function (c2, b2) {
                assert.strictEqual(calls.length, 3, 'a logo once, then from the disk');
                assert.strictEqual(String(b2), 'PNG');
                lp2.image('https://example.com/x.png', function (c3) {
                  assert.strictEqual(c3, 400, 'only Liquipedia\'s images');
                  fs.rmSync(dir, { recursive: true, force: true });
                  done();
                });
              });
            });
          });
        });
      });
    });
  });
}

/** Reminders: one soon fires once, one past goes, one far waits; a restart (a new list, a new process) adds none. */
function testReminders(done) {
  var assert = require('assert'), os = require('os'), path = require('path'), R = require('./reminders');
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btv-remind-')), file = path.join(dir, 'r.json'), shown = [];
  var list = [{ at: Date.now() + R.BEFORE + 30, text: 'soon' }, { at: Date.now() - 1000, text: 'gone' },
    { at: Date.now() + 86400000, text: 'later' }, { at: 'x', text: 'bad' }];
  var r = R.reminders(file, function (t) { shown.push(t); }, function () {});
  assert.deepStrictEqual(r.set(list).map(function (x) { return x.text; }), ['soon', 'later'], 'a past or a bad one goes');
  setTimeout(function () {
    assert.deepStrictEqual(shown, ['soon'], 'the one in 10 minutes shows');
    r.set(list);
    R.reminders(file, function (t) { shown.push(t); }, function () {});
    setTimeout(function () {
      assert.deepStrictEqual(shown, ['soon'], 'and only once, through a new list and a restart');
      fs.unlinkSync(file);
      fs.rmdirSync(dir);
      done();
    }, 80);
  }, 80);
}

/** The photo server, on a free port with a folder in the system's temp dir and a fake disk. */
function testPhotos(done) {
  var assert = require('assert'), http = require('http'), os = require('os'), path = require('path');
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btv-photos-'));
  var free = 600 * 1024 * 1024;
  var p = require('./photos').photos(dir, function () {}, function (cb) { cb(null, { total: 4e9, free: free }); }, null, { image: function (u, cb) { cb(404); } }, dir + '.settings');
  function call(method, url, body, type, cb, origin, host) {
    var headers = body ? { 'Content-Type': type || 'image/jpeg', 'Content-Length': body.length } : {};
    if (origin) headers.Origin = origin;
    if (host) headers.Host = host;
    var req = http.request({ host: '127.0.0.1', port: p.server.address().port, method: method, path: url,
      headers: headers }, function (res) {
      var data = '';
      res.on('data', function (c) { data += c; });
      res.on('end', function () { cb(res.statusCode, data); });
    });
    req.end(body);
  }
  var u = '/u/' + p.token, jpeg = Buffer.alloc(50 * 1024, 7);
  function edit(change, cb) { call('POST', u + '/edit', Buffer.from(JSON.stringify(change)), 'application/json', function (code, body) { cb(code, JSON.parse(body).status); }); }
  p.listen(0, function () {
    call('GET', '/u/' + '0'.repeat(32) + '/status', null, null, function (code) {
      assert.strictEqual(code, 404, 'a wrong token gets nothing');
      call('GET', u, null, null, function (code) {
        assert.strictEqual(code, 302, 'the page moves to .../<token>/, where its font is found');
      });
      var kept = JSON.stringify({ keys: { 'btv.prefs': '{"cards":5}' } });
      call('GET', '/api/settings', null, null, function (code) {
        assert.strictEqual(code, 404, 'no settings kept yet');
        call('POST', '/api/settings', Buffer.from(kept), 'text/plain', function (code) {
          assert.strictEqual(code, 200, 'the home screen keeps its settings');
          call('GET', '/api/settings', null, null, function (code, body) {
            assert.strictEqual(body, kept, 'and gets them back');
            call('POST', '/api/settings', Buffer.from('{"keys":{"other":"x"}}'), 'text/plain', function (code) {
              assert.strictEqual(code, 400, 'only btv. keys');
              call('GET', '/api/settings', null, null, function (code) {
                assert.strictEqual(code, 403, 'a web page gets nothing');
                fs.unlinkSync(dir + '.settings');
              }, 'http://evil.example');
            });
          });
        }, 'null');
      });
      call('POST', u + '/photos?date=2018-03-25&place=S%C3%A3o%20Jos%C3%A9%0A%2C%20PR', jpeg, null, function (code, body) {
        assert.strictEqual(code, 200, 'a photo goes in');
        var name = JSON.parse(body).name;
        call('GET', '/api/status', null, null, function (code, body) {
          var s = JSON.parse(body);
          assert.deepStrictEqual(s.photos, [name], 'the TV lists it');
          assert.deepStrictEqual(s.info[name], { date: '2018-03-25', place: 'São José, PR' }, 'with its day and place');
          call('GET', '/api/img?u=%E0%A4%A', null, null, function (code) {
            assert.strictEqual(code, 400, 'bad %-encoding is answered, not thrown');
          });
          call('GET', '/api/status', null, null, function (code) {
            assert.strictEqual(code, 403, 'a Host that is a name gets nothing');
          }, null, 'evil.com');
          assert.strictEqual(require('./photos').about('/p?date=2018-3-25&place=%E0'), null, 'a bad date or place is dropped');
          assert.strictEqual(s.used, jpeg.length);
          call('GET', '/api/sys', null, null, function (code, body) {
            assert.deepStrictEqual(JSON.parse(body).disk, { total: 4e9, used: 4e9 - free }, 'the system card gets the disk');
          });
          call('GET', '/api/status', null, null, function (code) {
            assert.strictEqual(code, 403, 'a web page in the TV browser gets no token');
          }, 'http://example.com');
          setTimeout(function () {   // the next name is a later time
          call('POST', u + '/photos', jpeg, null, function (code, body) {
            var second = JSON.parse(body).name;
            assert.deepStrictEqual(JSON.parse(body).status.photos, [second, name], 'a new photo comes first');
            call('POST', u + '/photos/' + second + '/thumb', Buffer.alloc(900, 3), null, function (code) {
            assert.strictEqual(code, 200, 'its small copy goes in');
            call('GET', u + '/photos/' + second + '/thumb', null, null, function (code, body) {
            assert.strictEqual(body.length, 900, 'and is what the list gets');
            call('GET', u + '/photos/' + name + '/thumb', null, null, function (code, body) {
            assert.strictEqual(body.length, jpeg.length, 'a photo without one gives itself');
            edit({ order: [name, second], hide: [second, 'nope.jpg', '../x.jpg'] }, function (code, s) {
              assert.strictEqual(code, 200);
              assert.deepStrictEqual(s.photos, [name, second], 'the order from the phone is kept');
              assert.deepStrictEqual(s.hidden, [second], 'a photo off the TV, only one that exists');
              edit({ show: [second] }, function (code, s) {
                assert.deepStrictEqual(s.hidden, [], 'and back on');
                assert.deepStrictEqual(s.photos, [name, second], 'in the same order');
          call('POST', u + '/photos', Buffer.from('x'), 'text/plain', function (code) {
            assert.strictEqual(code, 415, 'only images');
            free = 500 * 1024 * 1024 + 10 * 1024;   // less than RESERVE once this photo is in
            call('POST', u + '/photos', jpeg, null, function (code) {
              assert.strictEqual(code, 507, 'the TV keeps its reserve free');
              edit({ remove: [name, second] }, function (code, s) {
                assert.strictEqual(code, 200, 'photos go out');
                assert.deepStrictEqual(s.photos, []);
                assert.deepStrictEqual(fs.readdirSync(dir), ['order.json'], 'and their files too');
                fs.unlinkSync(path.join(dir, 'order.json'));
                p.server.close();
                require('./photos').df(dir)(function (error, d) {   // the real disk, as on the TV
                  assert.ok(!error && d.free > 0 && d.total >= d.free, 'df reads the disk');
                  fs.rmdirSync(dir);
                  done();
                });
              });
            });
          });
              });
            });
          });
            });
            });
            });
          }, 5);
        });
      });
    });
  });
}

if (process.argv[2] === '--test') test(); else main();
