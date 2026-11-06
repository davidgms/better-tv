'use strict';
// Game reminders (the games page: OK on a game, "Remind me of this game"): the TV's own toast 10 minutes before the
// game starts, whatever app is in front. The home screen sends its whole list (POST /api/remind, photos.js) when it
// starts and when a reminder changes; the list is kept in a file, so a TV restart keeps it. One timer per reminder,
// none when the list is empty: nothing runs in between.
var fs = require('fs');

var BEFORE = 10 * 60000;
var MAX_DELAY = 2147483647;   // setTimeout's limit, about 24 days

/** file: where the list is kept. toast(text): shows it on the TV. now(): the clock (a test's own). */
function reminders(file, toast, log, now) {
  now = now || Date.now;
  var list = [], timers = [];

  function save() {
    try { fs.writeFileSync(file, JSON.stringify(list)); } catch (e) { log('reminders file: ' + e.code); }
  }

  function arm() {
    timers.forEach(clearTimeout);
    timers = [];
    list = list.filter(function (r) { return r.at > now(); });   // a game that started: its reminder goes
    list.forEach(function (r) {
      var wait = r.at - BEFORE - now();
      // ponytail: further than setTimeout reaches waits for the next list; games are 3 weeks ahead at most
      if (r.done || wait > MAX_DELAY) return;
      var t = setTimeout(function () {
        r.done = true;   // once: a list sent again (the home screen restarting) doesn't show it twice
        save();
        log('reminder: ' + r.text);
        toast(r.text);
      }, Math.max(0, wait));
      if (t.unref) t.unref();   // a reminder alone doesn't keep the process up (the servers do; a test ends)
      timers.push(t);
    });
  }

  /** The home screen's list, [{at: the game's start (ms), text}], checked: it comes over HTTP. */
  function set(next) {
    var was = {};
    list.forEach(function (r) { if (r.done) was[r.at + r.text] = true; });
    list = (Array.isArray(next) ? next : []).filter(function (r) {
      return r && typeof r.at === 'number' && isFinite(r.at) && typeof r.text === 'string' && r.text.length <= 200;
    }).slice(0, 50).map(function (r) { return { at: r.at, text: r.text, done: !!was[r.at + r.text] }; });
    arm();
    save();
    return list;
  }

  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  if (!Array.isArray(list)) list = [];
  arm();
  return { set: set, list: function () { return list; } };
}

module.exports = { reminders: reminders, BEFORE: BEFORE };
