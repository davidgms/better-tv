/*
 * The home screen (LG webOS): the banner of your photos, the recent app, the next games, the shelf of apps, the drawer,
 * the games page and the screensaver. Plain ES5 for webOS 3 (Chrome 38).
 * The remote's arrows, OK and Back move the focus; a pointer (LG's Magic Remote) focuses what it points at.
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function sym(name, parent, size) {
    var s = el('span', 'sym', parent);
    s.style.webkitMaskImage = 'url(symbols/' + name + '.png)';
    s.style.maskImage = 'url(symbols/' + name + '.png)';
    if (size) { s.style.width = size + 'px'; s.style.height = size + 'px'; }
    return s;
  }

  function coin(i, parent) {
    var c = window.COINS && window.COINS[i];
    if (!c) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    // Old WebKit draws an SVG without them at 300×150; the CSS still sets the size everywhere it's shown.
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    for (var k = 0; k < c.length; k++) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', c[k]);
      p.setAttribute('fill-rule', 'evenodd');
      svg.appendChild(p);
    }
    parent.appendChild(svg);
  }

  function hasClass(e, c) { return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (!e) return;
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  var stage = $('stage'), body = document.body;

  /**
   * Fits the 1920 × 1080 stage to the window. A short window (the keyboard, while a field has focus) keeps the stage's
   * width: fitted to its height, the stage shrank into the top left beside a white band.
   */
  function fit() {
    var s = TV.name !== 'browser' ? window.innerWidth / 1920 : Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.webkitTransform = stage.style.transform = s === 1 ? '' : 'scale(' + s + ')';
  }

  // MARK: - Apps on the shelf

  /** Shelf apps in this order when installed, like the Android app: key, LG app id, name on the TV, brand gradient. */
  var SHELF = [
    ['netflix', /^netflix$/, /netflix/i, ['#0A0A0A', '#000000']],
    ['youtube', /youtube/, /^youtube$/i, ['#1C1C1E', '#09090A']],
    ['prime', /^amazon$/, /prime video|amazon/i, ['#2AA8FF', '#0A68D4']],
    ['disney', /disney/, /disney/i, ['#173584', '#08143F']],
    ['max', /hbo|wbd/, /^(hbo )?max$|hbo max/i, ['#5C30E8', '#221684']],
    ['appletv', /appletv|apple\.tv/, /apple tv/i, ['#1C1C1E', '#000000']],
    ['hulu', /^hulu/, /hulu/i, ['#1CE783', '#0B8F4E']],
    ['paramount', /paramount|cbs/, /paramount/i, ['#0064FF', '#002A86']],
    ['peacock', /peacock/, /peacock/i, ['#1C1C1E', '#000000']],
    ['nfl', /nfl/, /^nfl/i, ['#013369', '#00163D']],
    ['globoplay', /globoplay/, /globoplay/i, ['#FF8A1F', '#FF2D5A']],
    ['jellyfin', /jellyfin/i, /jellyfin/i, ['#AA5CC3', '#00A4DC']],
    ['spotify', /spotify/, /spotify/i, ['#1C1C1E', '#000000']]   // its green logo on black, as in the app
  ];
  // Apps shown at once; the shelf scrolls for the rest.
  var SHELF_VISIBLE = 10, FEW_APPS = 10;

  function shelfKey(app) {
    for (var i = 0; i < SHELF.length; i++) if (SHELF[i][1].test(app.id) || SHELF[i][2].test(app.title)) return SHELF[i];
    return null;
  }

  function darken(hex, f) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#161618';
    var n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }

  /** A name that fits the tile on one line (the font shrinks for long names). */
  function wordFit(title, width, max) {
    return Math.max(18, Math.min(max, Math.floor(width * 0.8 / (Math.max(4, title.length) * 0.56))));
  }

  // MARK: - Logos

  // The TV's icons are small squares on their own background (white behind Netflix, black behind Max). The logo is lifted
  // off it once: the background goes transparent, the rest is cropped to the logo, which fills the tile on the brand's color.
  var STARTED = Date.now();
  var lifted = {};   // icon url -> {src, bg: [r, g, b], ink: luminance histogram} or false (keep the icon as it is)
  // The same, by app id, kept between starts: the TV's icon urls change at each restart, the logos don't.
  var LOGOS_KEY = 'btv.logos', logos = {};
  try { logos = JSON.parse(localStorage.getItem(LOGOS_KEY) || '{}') || {}; } catch (e) {}
  var saveLogosTimer = 0;
  function keepLogo(id, logo) {
    if (!id || !logo || (logos[id] && logos[id].src === logo.src)) return;
    logos[id] = logo;
    clearTimeout(saveLogosTimer);
    saveLogosTimer = setTimeout(function () {
      if (allApps.length) {   // an uninstalled app's logo goes, or the blob only ever grows
        var have = {};
        allApps.forEach(function (x) { have[x.id] = 1; });   // hidden apps keep theirs
        for (var k in logos) if (!have[k]) delete logos[k];
      }
      try { localStorage.setItem(LOGOS_KEY, JSON.stringify(logos)); } catch (e) {}
    }, 1000);
  }

  /** A loading placeholder: a dark shape with a light sweeping across it. */
  function skeleton(box, on) {
    setClass(box, 'skel', on);
    if (on && !box.querySelector('.shine')) el('div', 'shine', box);
  }
  var LIFT_SIZE = 240;

  // sRGB (0-255) to linear light, computed once: lift() needs it for every pixel, and old TVs are slow at Math.pow.
  var LINEAR = [];
  for (var li = 0; li < 256; li++) LINEAR[li] = li <= 10 ? li / 255 / 12.92 : Math.pow((li / 255 + 0.055) / 1.055, 2.4);

  /** Relative luminance (0-1) of an sRGB color (whole numbers, as read from the canvas). */
  function luminance(r, g, b) {
    return 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];
  }

  function rgbOf(color) {
    var m = /^#?([0-9a-f]{6})$/i.exec(color || '');
    if (m) { var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(color || '');
    return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  }

  function lift(img) {
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return false;
    var f = Math.min(1, LIFT_SIZE / Math.max(w, h));
    w = Math.max(1, Math.round(w * f));
    h = Math.max(1, Math.round(h * f));
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var g = canvas.getContext('2d');
    var data;
    try {
      g.drawImage(img, 0, 0, w, h);
      data = g.getImageData(0, 0, w, h);
    } catch (e) {
      return false;   // a TV that doesn't let the page read its icons
    }
    var px = data.data;
    // The background: the most common color a little inside the edges (rounded icons have transparent corners).
    var votes = {}, best = null, bestN = 0, inset = Math.round(Math.min(w, h) * 0.08);
    for (var s = 0; s < 64; s++) {
      var t = s % 16 / 16, side = s >> 4;
      var x = side < 2 ? Math.round(inset + t * (w - 2 * inset)) : side === 2 ? inset : w - 1 - inset;
      var y = side < 2 ? (side === 0 ? inset : h - 1 - inset) : Math.round(inset + t * (h - 2 * inset));
      var i = (y * w + x) * 4;
      var key = px[i + 3] < 128 ? 'clear' : (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4);
      votes[key] = (votes[key] || 0) + 1;
      if (votes[key] > bestN) { bestN = votes[key]; best = key === 'clear' ? null : [px[i], px[i + 1], px[i + 2]]; }
    }
    var minX = w, minY = h, maxX = -1, maxY = -1, ink = [0, 0, 0, 0, 0, 0, 0, 0], inkSum = 0;
    for (var p = 0; p < w * h; p++) {
      var j = p * 4, a = px[j + 3] / 255;
      if (best) {
        // color to alpha: how far each channel is from the background, as a share of how far it could go, so the
        // anti-aliased edges come out as the logo's color, partly clear, without a fringe of the background
        var k = 0, c;
        for (c = 0; c < 3; c++) {
          var v = px[j + c], o = best[c];
          k = Math.max(k, v > o ? (v - o) / Math.max(1, 255 - o) : (o - v) / Math.max(1, o));
        }
        k = Math.max(0, Math.min(1, (k - 0.1) / 0.9));   // compression noise stays clear
        if (k > 0 && k < 1) {
          for (c = 0; c < 3; c++) px[j + c] = Math.max(0, Math.min(255, best[c] + (px[j + c] - best[c]) / k));
        }
        a *= k;
      }
      px[j + 3] = Math.round(a * 255);
      if (a > 0.3) {
        var px0 = p % w, py0 = (p / w) | 0;
        if (px0 < minX) minX = px0;
        if (px0 > maxX) maxX = px0;
        if (py0 < minY) minY = py0;
        if (py0 > maxY) maxY = py0;
        ink[Math.min(7, Math.floor(Math.sqrt(luminance(px[j], px[j + 1], px[j + 2])) * 8))] += a;
        inkSum += a;
      }
    }
    // Nothing left, or nothing taken away (a picture rather than a logo on a background): keep the icon.
    if (maxX < 0 || (maxX - minX > w * 0.96 && maxY - minY > h * 0.96)) return false;
    var crop = document.createElement('canvas');
    crop.width = maxX - minX + 1;
    crop.height = maxY - minY + 1;
    g.putImageData(data, 0, 0);
    crop.getContext('2d').drawImage(canvas, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
    for (var b = 0; b < 8; b++) ink[b] /= inkSum;
    try {
      return {src: crop.toDataURL('image/png'), bg: best, ink: ink};
    } catch (e2) {
      return false;
    }
  }

  /**
   * Share of the logo that hardly shows on a tile of this luminance (YouTube's black type on a dark tile). Each bin
   * of the histogram holds the ink whose square-root luminance falls in it.
   */
  function unseen(ink, tileLum) {
    var share = 0;
    for (var b = 0; b < 8; b++) {
      var l = Math.pow((b + 0.5) / 8, 2);
      if ((Math.max(l, tileLum) + 0.05) / (Math.min(l, tileLum) + 0.05) < 1.8) share += ink[b];
    }
    return share;
  }

  function paint(box, top, bottom) {
    box.style.background = '-webkit-linear-gradient(top, ' + top + ', ' + bottom + ')';
    box.style.background = 'linear-gradient(' + top + ', ' + bottom + ')';
  }

  /** A color that is clearly a hue (Crunchyroll's orange), not black, white or a gray. */
  function colorful(rgb) {
    return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) >= 96;
  }

  /**
   * The logo's box in its own proportions, as large as object-fit: contain draws it. Chrome 38 (webOS 3) ignores
   * object-fit while a tile next to it animates, and the logo stretched to its 70% x 50% box until the move ended.
   * Not laid out yet (a closed sheet): object-fit stays, and fitLogos() runs when the sheet opens.
   */
  function fitLogo(img) {
    var box = img.parentNode, bw = img.offsetWidth, bh = img.offsetHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!box || !bw || !bh || !nw || !nh || img.style.width) return;
    var s = Math.min(bw / nw, bh / nh);
    img.style.width = nw * s / box.offsetWidth * 100 + '%';
    img.style.height = nh * s / box.offsetHeight * 100 + '%';
  }

  function fitLogos(root) {
    var imgs = root.querySelectorAll('img.logo');
    for (var i = 0; i < imgs.length; i++) if (imgs[i].complete) fitLogo(imgs[i]);
  }

  /** own: the tile has the TV's color for the app, not one of SHELF's. */
  function showLogo(img, box, top, bottom, logo, own) {
    img.className = 'logo';
    img.onload = function () { img.onload = null; fitLogo(img); };
    img.src = logo.src;
    if (img.complete) fitLogo(img);
    var a = rgbOf(top), z = rgbOf(bottom);
    var tileLum = (luminance(a[0], a[1], a[2]) + luminance(z[0], z[1], z[2])) / 2;
    // The tile takes the icon's background when the logo only reads on it, and when that background is the brand's
    // color: LG's bgColor isn't always the icon's (Crunchyroll's is black, on an orange icon).
    if (logo.bg && ((own && colorful(logo.bg)) || unseen(logo.ink, tileLum) > 0.35)) {
      var bg = 'rgb(' + logo.bg.join(',') + ')';
      var hex = '#' + ((1 << 24) | (logo.bg[0] << 16) | (logo.bg[1] << 8) | logo.bg[2]).toString(16).slice(1);
      paint(box, bg, darken(hex, 0.93));
    }
  }

  /** An app's face: its logo on its brand color (or its name, when the icon can't be read). */
  function face(app, box, wordSize) {
    if (app.skel) { skeleton(box, true); return; }
    var k = shelfKey(app);
    var top = k ? k[3][0] : app.color ? darken(app.color, 0.92) : '#2A2A2E';
    var bottom = k ? k[3][1] : app.color ? darken(app.color, 0.62) : '#161618';
    paint(box, top, bottom);
    var word = el('div', 'word', box, app.title);
    if (wordSize) word.style.fontSize = wordSize + 'px';
    if (logos[app.id]) {   // kept from an earlier start: at once, and the same logo the TV's icon would give
      word.style.visibility = 'hidden';
      showLogo(el('img', '', box), box, top, bottom, logos[app.id], !k);
      return;
    }
    if (!app.icon && app.cached) { word.style.visibility = 'hidden'; skeleton(box, true); return; }
    if (app.icon) {
      var img = el('img', '', box), url = app.icon;
      word.style.visibility = 'hidden';
      img.style.visibility = 'hidden';   // the TV's raw icon shows only if no logo can be lifted off it
      img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); word.style.visibility = ''; };
      if (lifted[url] !== undefined) {   // this icon was read already
        img.style.visibility = '';
        if (lifted[url]) { keepLogo(app.id, lifted[url]); showLogo(img, box, top, bottom, lifted[url], !k); return; }
      } else {
        img.onload = function () {
          img.onload = null;
          if (lifted[url] === undefined) lifted[url] = lift(img);
          if (lifted[url]) { keepLogo(app.id, lifted[url]); showLogo(img, box, top, bottom, lifted[url], !k); }
          img.style.visibility = '';
        };
      }
      img.src = url;
    }
  }

  var apps = [], shelf = [], others = [], inputs = [];

  /** shelf_apps in config.properties: the shelf in that order, by id or name (part of it). */
  var WANTED = (CONFIG.shelfApps || []).map(function (s) { return s.toLowerCase(); });

  function pickShelf() {
    if (WANTED.length && Prefs.shelfConfig() !== WANTED.join(',')) {
      Prefs.set('shelf', null);
      Prefs.set('shelfConfig', WANTED.join(','));
    }
    var chosen = Prefs.shelf(), out = [];
    if (chosen) {
      for (var i = 0; i < chosen.length; i++) {
        for (var j = 0; j < apps.length; j++) if (apps[j].id === chosen[i]) out.push(apps[j]);
      }
    } else if (WANTED.length) {
      for (var w = 0; w < WANTED.length; w++) {
        for (var k = 0; k < apps.length; k++) {
          var id = apps[k].id.toLowerCase(), title = apps[k].title.toLowerCase();
          if ((id.indexOf(WANTED[w]) >= 0 || title.indexOf(WANTED[w]) >= 0) && out.indexOf(apps[k]) < 0) { out.push(apps[k]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    } else {
      for (var s = 0; s < SHELF.length && out.length < FEW_APPS; s++) {
        for (var a = 0; a < apps.length; a++) {
          if ((SHELF[s][1].test(apps[a].id) || SHELF[s][2].test(apps[a].title)) && out.indexOf(apps[a]) < 0) { out.push(apps[a]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    }
    shelf = out;
    others = apps.filter(function (x) { return shelf.indexOf(x) < 0; });
  }

  // MARK: - Focus

  var Z = {TOP: 'top', CARDS: 'cards', RECENT: 'recent', FILMS: 'films', FILM: 'film', LBX: 'lbx', RTX: 'rtx', LBF: 'lbf', SPORTS: 'sports', SPORTSET: 'sportset', GAMES: 'games', FAVS: 'favs', SHELF: 'shelf', DRAWER: 'drawer', APPS: 'apps', SETTINGS: 'settings', EDIT: 'edit', LANG: 'lang', CITY: 'city', KEY: 'key', ABOUT: 'about', PHOTOS: 'photos', BANNER: 'banner', GALLERY: 'gallery'};
  var WIFI_BUTTON = 3, MODE_BUTTON = 4, SAVER_BUTTON = 5, SETTINGS_BUTTON = 6;   // st.top: 0 to 2 the tabs (off with the picks), then the buttons on the right
  function firstButton() { return network ? WIFI_BUTTON : MODE_BUTTON; }   // no Wi-Fi button when the TV doesn't say
  var st = {sect: 0, pane: false, sub: '', epop: -1, zone: Z.SHELF, top: 0, tab: 0, card: 0, sport: 0, stab: 0, sgame: -1, srow: 0, grow: 0, gkind: 0, gday: 0, gdrop: -1, gmenu: 'kind', gact: -1, ginfo: -1, fpos: 0, frow: 0, fbrowse: false, lrow: -1, ltab: 0, rrow: -1, rtab: 0, lbf: 0, shelf: 0, drawer: 0, grid: 0, row: 0, edit: 0, held: false, lang: 0, city: 0, key: 0};
  var cards = [];

  function sheetZone(z) { return z === Z.APPS || z === Z.SETTINGS || z === Z.EDIT || z === Z.LANG || z === Z.CITY || z === Z.KEY || z === Z.ABOUT || z === Z.PHOTOS || z === Z.SPORTSET || z === Z.GAMES || z === Z.FAVS || z === Z.GALLERY || z === Z.FILM || z === Z.LBF; }
  function sheetOpen() { return sheetZone(st.zone); }

  var focusedZone = -1;

  function updateFocus() {
    var i, list;
    list = $('tabs').children;
    for (i = 0; i < list.length; i++) {
      setClass(list[i], 'on', i === st.tab);
      setClass(list[i], 'focus', st.zone === Z.TOP && st.top === i);
    }
    list = $('buttons').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.TOP && st.top === list[i].topIndex);
    layoutCards();
    list = $('cards').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.CARDS && st.card === i);
    setClass($('recent'), 'focus', st.zone === Z.RECENT);
    setClass($('banner'), 'focus', st.zone === Z.BANNER);
    if (st.zone !== Z.FILMS && st.zone !== Z.FILM) st.fbrowse = false;   // browsing the films ends when the focus leaves
    setClass($('films'), 'focus', st.zone === Z.FILMS);
    setClass($('films'), 'browse', st.zone === Z.FILMS && st.fbrowse);
    filmChip();
    focusList(lbx);
    focusList(rtx);
    setClass(document.querySelector('#sports .more'), 'focus', st.zone === Z.SPORTS && st.sport === 0);
    setClass(document.querySelector('#sports .favbtn'), 'focus', st.zone === Z.SPORTS && st.sport === 1);
    list = $('tiles').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.SHELF && st.shelf === i);
    revealShelf();
    // The sheets and the drawer are touched only while one is open, and once more when it closes (to clear its focus).
    var was = focusedZone;
    focusedZone = st.zone;
    function mine(z) { return st.zone === z || was === z; }
    if (mine(Z.DRAWER)) {
      list = document.querySelectorAll('#drawer .key');
      for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.DRAWER && st.drawer === i);
    }
    if (mine(Z.APPS)) {
      list = document.querySelectorAll('#apps .cell');
      for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.APPS && st.grid === i);
      var rows = Math.max(1, Math.ceil(others.length / 5)), r = Math.floor(st.grid / 5), first = Math.max(0, Math.min(rows - 3, r - 1));
      $('apps').lastChild.style.webkitTransform = $('apps').lastChild.style.transform = 'translateY(' + (-first * 239) + 'px)';
    }
    if (mine(Z.SETTINGS)) focusSettings(st.zone === Z.SETTINGS);
    if (mine(Z.EDIT)) focusEdit(st.zone === Z.EDIT);
    if (mine(Z.LANG)) focusRows($('langpick'), st.lang, st.zone === Z.LANG);
    if (mine(Z.SPORTSET)) focusRows($('sportspick'), st.srow, st.zone === Z.SPORTSET);
    if (mine(Z.CITY)) focusRows($('citypick'), st.city, st.zone === Z.CITY);
    if (mine(Z.KEY)) focusRows($('keypick'), st.key, st.zone === Z.KEY);
    if (mine(Z.FILM)) focusRows($('filmsheet'), st.frow, st.zone === Z.FILM);
    if (mine(Z.LBF)) focusRows($('lbfriends'), st.lbf, st.zone === Z.LBF);
    updateKeys();
    setClass(body, 'drawer-open', st.zone === Z.DRAWER);
    watchSystem(st.zone === Z.DRAWER);
    followSoon();
  }

  // MARK: - Key hints: under a sheet, the keys that do something now (OK, the arrows, Back), each with its word

  /** Fills a .keys bar: ok, lr (left/right), back, ud (up/down) and all (the 4 arrows) are words ('' for none); count goes
   *  at its right end. */
  function showKeys(bar, ok, lr, back, count, ud, all) {
    var sig = [ok, lr, back, count, ud, all].join('|');
    if (!bar || bar.sig === sig) return;
    bar.sig = sig;
    bar.innerHTML = '';
    if (all) sym('key_arrows', prompt(bar, 'all', all).firstChild);   // the 4 arrows, first: what moves the app
    if (ok) {
      var p = prompt(bar, '', ok);
      p.firstChild.textContent = 'OK';
      if (lr === ok) { sym('key_lr', p.insertBefore(el('span', 'kc lr'), p.lastChild)); lr = ''; }   // OK and ◀▶ do the same: one word
    }
    if (lr) sym('key_lr', prompt(bar, 'lr', lr).firstChild);
    if (ud) sym('key_ud', prompt(bar, 'ud', ud).firstChild);
    if (back) sym('key_back', prompt(bar, 'back', back).firstChild);
    if (count) el('span', 'count', bar, count);
  }

  function prompt(bar, key, word) {
    var p = el('span', 'prompt', bar);
    el('span', 'kc' + (key ? ' ' + key : ''), p);
    el('span', 'word', p, word);
    return p;
  }

  /** The open sheet's bar, for what its focus can do. */
  function updateKeys() {
    var z = st.zone, bar = function (id) { return $(id).querySelector('.keys'); }, r;
    if (z === Z.SETTINGS && !st.pane) {
      showKeys(bar('settings'), tr('key|Open'), '', tr('key|Close'));
    } else if (z === Z.SETTINGS && (r = rowsNow[st.row])) {
      var picks = cycler(r);   // ‹ value ›: OK and left/right both change it
      showKeys(bar('settings'), picks ? tr('key|Change') : r.toggle !== undefined ? (r.toggle ? tr('key|Turn off') : tr('key|Turn on')) : tr('key|Open'),
        picks ? tr('key|Change') : '', tr('key|Back'));
    } else if (z === Z.EDIT && editApps[st.edit]) {
      // A shown app: OK, its menu (Remove, Reorder); a hidden one: OK adds it. Held: the 4 arrows move it, OK puts it down.
      if (st.held) showKeys(bar('shelfedit'), tr('key|Done'), '', tr('key|Done'), '', '', tr('key|Move'));   // Back puts it down too
      else if (st.epop >= 0) showKeys(bar('shelfedit'), tr('key|Choose'), '', tr('key|Close'));
      else showKeys(bar('shelfedit'), st.edit < editShown ? tr('key|Options') : tr('key|Add'), '', tr('key|Back'));
    } else if (z === Z.LANG) {
      showKeys(bar('langpick'), tr('key|Choose'), '', tr('Cancel'), (st.lang + 1) + ' / ' + languageChoices().length);
    } else if (z === Z.CITY) {
      showKeys(bar('citypick'), st.city === 1 || typingIn('citypick') ? tr('Search') : st.city === 0 ? tr('key|Type') : tr('key|Choose'), '', tr('Cancel'));
    } else if (z === Z.SPORTSET && (r = gamesRows()[st.srow])) {
      if (st.sgame < 0) showKeys(bar('sportspick'), tr('key|Open'), tr('key|Switch tab'), tr('key|Back'));   // Back: to Ajustes
      else showKeys(bar('sportspick'), Prefs.leaguesOn().indexOf(r.id) >= 0 ? tr('key|Turn off') : tr('key|Turn on'), '', tr('key|Back'));
    } else if (z === Z.KEY) {
      showKeys(bar('keypick'), typingIn('keypick') ? tr('Save') : keyAsking || st.key ? tr('key|Choose') : tr('key|Type'), '',
        keyAsking ? tr('Cancel') : tr('key|Back'));
    } else if (z === Z.ABOUT) {
      showKeys(bar('about'), '', '', tr('key|Back'));
    } else if (z === Z.PHOTOS) {
      showKeys(bar('photopick'), '', '', tr('key|Back'));
    } else if (z === Z.LBF) {
      showKeys(bar('lbfriends'), typingIn('lbfriends') ? tr('key|Add') : st.lbf ? tr('Remove') : tr('key|Type'), '', tr('key|Back'));
    } else if (z === Z.FILM) {
      showKeys(bar('filmsheet'), sheetFilm && filmRows(sheetFilm).length ? tr('key|Open') : '', '', tr('key|Back'));
    } else if (z === Z.FAVS) {
      var t = favCells[st.fpos], nd = st.fpos <= -100 ? favNodesNow[-100 - st.fpos] : null;
      showKeys(bar('favpage'), typingIn('favpage') ? tr('key|Done') : st.fpos === -1 ? tr('key|Type') : st.fpos === -2 ? tr('Try again') :
        nd ? (nd.leaf ? tr('key|View') : favIsOpen(nd) ? tr('key|Close') : tr('key|Open')) :
        t && favOf(t) ? tr('key|Unfavorite') : tr('key|Favorite'), '', tr('key|Back'));
    } else if (z === Z.GAMES && (r = $('gamespage').querySelector('.box > .keys'))) {   // none while a popup has its own
      var gn = st.grow === -5 ? focusable(treeNodes())[st.gtree] : null, open = gn && (gn.t === 'section' ? gn.open :
        gn.t === 'sport' ? tree.kind === gn.kind : gn.t === 'region' && tree.kind === gn.kind && tree.region === gn.region);
      showKeys(r, typingIn('gamespage') ? tr('key|Done') : st.gdrop >= 0 ? tr('key|Choose') :
        gn ? (gn.t === 'all' || gn.t === 'league' ? tr('key|View') : open ? tr('key|Close') : tr('key|Open')) :
        st.grow >= 0 ? tr('key|Options') : st.grow === -1 ? tr('key|Type') : st.grow === -6 ? tr('Try again') :
        st.grow === -2 ? (Prefs.favOnly('Page') ? tr('key|Turn off') : tr('key|Turn on')) : tr('key|Open'), '', tr('key|Back'));
    }
  }

  function focusRows(sheet, index, on) {
    var rows = sheet.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) setClass(rows[i], 'focus', on && i === index);
    var holder = sheet.querySelector('.rows');
    if (!holder) return;
    var visible = hasClass(sheet, 'inpane') ? 8 : 9, first = Math.max(0, Math.min(rows.length - visible, index - 4));   // 8 in Settings' pane
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-first * 78) + 'px)';
  }

  /** Home Settings scrolls in px (its section titles): as little as keeps the focused row in view, and its title too
   *  when it's the first row of its section; then on to where an item starts (a title or a row), so the top edge never
   *  cuts one: down to the next start, up to the one before. At the end that may leave room below the last row. */
  function scrollSettings(holder, row) {
    var s = {off: settingsOff, shown: settingsShown};
    snapScroll(holder, row, s);
    settingsOff = s.off;
    settingsShown = s.shown;
  }

  /** The snap scroll of a list with section titles (.sect), in s = {off: wanted, shown: on screen}. */
  function snapScroll(holder, row, s) {
    var h = holder.parentNode.offsetHeight, max = Math.max(0, holder.offsetHeight - h), to = s.off, i;
    if (row) {
      var prev = row.previousSibling, top = prev && hasClass(prev, 'sect') ? prev.offsetTop : row.offsetTop;
      if (top < to) to = top;
      if (row.offsetTop + row.offsetHeight > to + h) to = row.offsetTop + row.offsetHeight - h;
    }
    var items = holder.children;
    for (i = 0; i < items.length; i++) if (items[i].offsetTop >= max) { max = items[i].offsetTop; break; }   // the end snaps too
    to = Math.max(0, Math.min(max, to));
    if (to > s.shown) { for (i = 0; i < items.length; i++) if (items[i].offsetTop >= to) { to = items[i].offsetTop; break; } }
    else if (to < s.shown) { for (i = items.length - 1; i >= 0; i--) if (items[i].offsetTop <= to) { to = items[i].offsetTop; break; } }
    s.off = s.shown = to;
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-to) + 'px)';
  }

  function nearest(nodes, x) {
    var best = 0, bestD = 1e9;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - x);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  // MARK: - Panels: one or two cards between the header and the shelf, each showing one kind (Ajustes › Seções › Layout)

  /** Each kind: its element and its focus zone. */
  var PANELS = {photos: {id: 'banner', zone: Z.BANNER}, films: {id: 'films', zone: Z.FILMS}, letterboxd: {id: 'lbx', zone: Z.LBX},
    rottentomatoes: {id: 'rtx', zone: Z.RTX}, games: {id: 'sports', zone: Z.SPORTS}};

  /** The kinds shown, left to right: the saved ones, or the home as it always was (photos, then games). */
  function panelKinds() {
    var l = Prefs.panel('L'), r = Prefs.panel('R');
    if (!PANELS[l]) l = 'photos';
    if (!PANELS[r] || r === l) for (r in PANELS) if (r !== l) break;
    return Prefs.panels() === 1 ? [l] : [l, r];
  }

  function panelZones() { return panelKinds().map(function (k) { return PANELS[k].zone; }); }

  /** Places the cards: 1768 px from x 76, a 36 px gap between two. 60 / 40 keeps today's 1055 + 677. Only the shown
   *  ones are drawn again (a hidden card measured nothing: its names fit again once it shows). */
  var panelsShown = '';
  function layoutPanels() {
    var kinds = panelKinds(), pct = Prefs.split(), wl = kinds.length === 1 ? 1768 : pct === 60 ? 1055 : Math.round(1732 * pct / 100);
    if (kinds.join() + wl === panelsShown) return;
    panelsShown = kinds.join() + wl;
    for (var k in PANELS) {
      var e = $(PANELS[k].id), i = kinds.indexOf(k);
      e.style.display = i < 0 ? 'none' : '';
      if (i < 0) continue;
      e.style.left = (i ? 76 + wl + 36 : 76) + 'px';
      e.style.width = (kinds.length === 1 ? 1768 : i ? 1732 - wl : wl) + 'px';
      setClass(e, 'narrow', parseInt(e.style.width, 10) < 600);   // games: a team per line, no league
    }
    if (kinds.indexOf('photos') >= 0) { bannerShown = null; renderBanner(); }
    if (kinds.indexOf('games') >= 0) { sportsShown = ''; renderSports(); }
    if (kinds.indexOf('films') >= 0) { filmsShown = null; renderFilms(); } else clearInterval(filmTimer);
    if (kinds.indexOf('letterboxd') >= 0) { lbx.shown = null; renderList(lbx); }
    if (kinds.indexOf('rottentomatoes') >= 0) { rtx.shown = null; renderList(rtx); }
    var zones = panelZones(), all = [];
    for (k in PANELS) all.push(PANELS[k].zone);
    if (all.indexOf(st.zone) >= 0 && zones.indexOf(st.zone) < 0) st.zone = zones[0];
  }

  /** The card a shelf tile at x goes up to: the one above it (left of the middle of the gap: the left one). */
  function panelAbove(x) {
    var kinds = panelKinds();
    if (kinds.length === 1) return PANELS[kinds[0]].zone;
    var split = ($(PANELS[kinds[0]].id).getBoundingClientRect().right + $(PANELS[kinds[1]].id).getBoundingClientRect().left) / 2;
    return PANELS[kinds[x < split ? 0 : 1]].zone;
  }

  /** Left or right out of a card to the one beside it, if any (false when there's none that way). The games card is
   *  entered on its button nearest the side it came from. */
  function besidePanel(dx) {
    var zones = panelZones(), to = zones[zones.indexOf(st.zone) + dx];
    if (!to) return false;
    st.zone = to;
    if (to === Z.SPORTS) st.sport = dx > 0 ? 1 : 0;
    var c = listOf(to);
    if (c) st[c.rowKey] = Math.max(0, Math.min(st[c.rowKey], c.items.length - 1));
    return true;
  }

  function centerX(node) {
    if (!node) return 960;
    var r = node.getBoundingClientRect();
    return (r.left + r.right) / 2;
  }

  // MARK: - Top: title, tabs, buttons

  var TAB_KIND = [null, 'movie', 'tv'];

  function renderTop() {
    $('title').textContent = tr('For You');
    var tabs = $('tabs');
    tabs.innerHTML = '';
    var names = [tr('Explore'), tr('Movies'), tr('Shows')];
    for (var i = 0; i < 3; i++) {
      var t = el('button', 'tab', tabs, names[i]);
      hover(t, Z.TOP, i);
    }
    var buttons = $('buttons');
    buttons.innerHTML = '';
    // The connection (focus shows it in words; OK does nothing: LG's network page can't be opened from here, and the
    // whole settings panel would confuse), the light or dark mode (the icon shows where it goes), the
    // screensaver at once, and Settings: Live TV and the inputs are in the drawer below the shelf.
    if (network) {
      var n = el('button', 'round net', buttons);
      n.id = 'netbtn';
      n.style.left = '1520px';
      n.topIndex = WIFI_BUTTON;
      hover(n, Z.TOP, WIFI_BUTTON);
      showNet();
    }
    var light = Prefs.light(), m = el('button', 'round', buttons);
    m.topIndex = MODE_BUTTON;
    m.style.left = '1604px';
    sym(light ? 'clear_night' : 'sunny', m);
    el('div', 'tip', m, light ? tr('Dark mode') : tr('Light mode'));
    hover(m, Z.TOP, MODE_BUTTON);
    var z = el('button', 'round', buttons);
    z.style.left = '1688px';
    z.topIndex = SAVER_BUTTON;
    sym('slideshow', z);
    el('div', 'tip', z, tr('Screensaver'));
    hover(z, Z.TOP, SAVER_BUTTON);
    var r = el('button', 'round last', buttons);
    r.style.left = '1772px';
    r.topIndex = SETTINGS_BUTTON;
    sym('settings', r);
    el('div', 'tip', r, tr('light|Settings'));
    hover(r, Z.TOP, SETTINGS_BUTTON);
  }

  // MARK: - Picks and background

  function renderCards() {
    // This home screen shows your photos and your last app where the picks were: no picks.
    var list = [];
    var holder = $('cards');
    setClass(body, 'no-picks', !list.length);
    setClass(body, 'no-key', true);   // no title or tabs: the films have their own card now (Layout)
    if (st.zone === Z.TOP && st.top < 3) st.top = SETTINGS_BUTTON;
    var same = list.length === cards.length;
    for (var i = 0; same && i < list.length; i++) same = list[i].id === cards[i].id && list[i].backdrop === cards[i].backdrop && list[i].meta === cards[i].meta;
    if (same && holder.children.length === list.length) return;
    cards = list;
    holder.innerHTML = '';
    for (var c = 0; c < list.length; c++) {
      var p = list[c], card = el('div', 'card', holder);
      var img = el('div', 'img', card);
      // Narrow: the poster (the backdrop cropped without one); the wide card fades its backdrop in over it, loaded then.
      var poster = el('div', 'layer', img);
      poster.style.backgroundImage = 'url(' + (p.poster ? Data.image(p.poster, 'w342') : Data.image(p.backdrop, 'w780')) + ')';
      el('div', 'layer back', img);
      el('div', 'name', card, p.title);
      if (p.meta) el('div', 'meta', card, p.meta);
      hover(card, Z.CARDS, c);
    }
    st.card = Math.min(st.card, Math.max(0, list.length - 1));
    if (!list.length && st.zone === Z.CARDS) st.zone = Z.SHELF;
    backdrop(list.length ? Data.image(list[st.card].backdrop, 'w300') : '');
    updateFocus();
  }

  /** The focused card is the wide one, the others narrow; only the holder's transform and the backdrop's opacity animate (older TVs). */
  function layoutCards() {
    var holder = $('cards'), nodes = holder.children, left = 80, scroll = Math.max(0, st.card - 2) * 360;
    for (var i = 0; i < nodes.length; i++) {
      var wide = i === st.card, w = wide ? 1040 : 320, n = nodes[i], at = left - scroll;
      n.style.left = left + 'px';
      n.style.width = w + 'px';
      setClass(n, 'wide', wide);
      setClass(n, 'edge', at < 0 || at > 1740);
      if (wide && !n.getAttribute('data-back') && cards[i]) {
        n.setAttribute('data-back', '1');
        n.querySelector('.back').style.backgroundImage = 'url(' + Data.image(cards[i].backdrop, 'w1280') + ')';
      }
      left += w + 40;
    }
    holder.style.webkitTransform = holder.style.transform = 'translateX(' + (-scroll) + 'px)';
  }

  var bgUrl = null, bgFront = 'bgA';

  /** The focused pick's photo as the background: drawn tiny and stretched, it's already as soft as a heavy blur. */
  function backdrop(url) {
    if (url === bgUrl) return;
    bgUrl = url;
    var next = bgFront === 'bgA' ? 'bgB' : 'bgA';
    if (!url) {
      setClass($('bgA'), 'on', false);
      setClass($('bgB'), 'on', false);
      return;
    }
    var img = new Image();
    img.onload = function () {
      if (bgUrl !== url) return;
      var canvas = $(next), ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setClass(canvas, 'on', true);
      setClass($(bgFront), 'on', false);
      bgFront = next;
    };
    img.src = url;
  }

  var BG_FOLLOW_MS = 500, bgTimer = 0;

  /** The focused pick's photo as the background once the focus has rested on it: a quick run along the row fades once. */
  function followSoon() {
    clearTimeout(bgTimer);
    if (!cards.length) return;   // no picks, no backdrop to follow: no timer per key
    bgTimer = setTimeout(function () {
      if (cards.length) backdrop(Data.image(cards[Math.min(st.card, cards.length - 1)].backdrop, 'w300'));
    }, BG_FOLLOW_MS);
  }

  function renderClock() {
    var d = new Date(), c = $('clock');
    c.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    var h = d.getHours(), hi = h < 5 || h >= 18 ? tr('Good evening') : h < 12 ? tr('Good morning') : tr('Good afternoon');
    c.lastChild.textContent = hi + ' · ' + formatDate('format|EEEE, MMMM d', d.getTime());
  }

  // MARK: - Status: the weather and the connection, left of the buttons

  var network = null;

  function renderStatus() {
    var box = $('status'), w = Data.weather;
    box.innerHTML = '';
    var weather = el('div', 'chip', box);
    if (!Prefs.weather()) {   // the Weather widget setting hides it here too
      box.removeChild(weather);
    } else if (w) {
      sym(Data.symbol(w.code, w.isDay), weather).className += ' warm';
      el('span', 'temp', weather, Data.degrees(w.temp));
      if (Data.city) el('span', 'dim', weather, Data.city);
    } else if (Date.now() - STARTED < 20000) {
      skeleton(weather, true);   // still loading
    } else {
      box.removeChild(weather);
    }
    setClass(box, 'net', !!network);   // room for the Wi-Fi button on its right
  }

  // MARK: - The connection: a header button with the signal and a status dot (TV.network; the signal from the helper)

  var wifiDbm = null;

  /** The Wi-Fi button's icon, dot and tip, from network and wifiDbm. */
  function showNet() {
    var b = $('netbtn');
    if (!b || !network) return;
    var type = network.type, d = wifiDbm, level = d == null || d >= -60 ? 3 : d >= -70 ? 2 : d >= -80 ? 1 : 0;
    var tip = !type ? tr('Disconnected') : !network.online ? tr('Connected, no internet') :
      type === 'wired' ? tr('Connected by cable') : d == null ? tr('Connected') :
      tr('Connected') + ' · ' + [tr('Very weak signal'), tr('Weak signal'), tr('Good signal'), tr('Excellent signal')][level];
    b.innerHTML = '';
    if (type === 'wired') sym('ethernet', b);
    else sym(!type ? 'wifi_off' : 'wifi_' + level, b).className += ' wide';   // its ink as wide as the other icons'
    el('span', 'dot ' + (!type ? 'down' : network.online ? 'up' : 'warn'), b);
    el('div', 'tip', b, tip);
  }

  /** The signal, with the 30-second refresh (no timer of its own), only while the connection is Wi-Fi. */
  function askWifi() {
    if (!network || network.type !== 'wifi' || document.hidden) return;
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var v = null;
      try { v = x.status === 200 ? JSON.parse(x.responseText).wifi : null; } catch (e) {}
      if (v === undefined) v = null;
      if (v !== wifiDbm) { wifiDbm = v; showNet(); }
    };
    x.timeout = 3000;
    try { x.open('GET', HELPER + '/api/sys'); x.send(); } catch (e) {}
  }

  /** On the minute, so the clock never runs late (the 30-second refresh could, by up to 30 s). */
  function tickClock() {
    if (!document.hidden) renderClock();   // the wake redraws it
    setTimeout(tickClock, 60000 - Date.now() % 60000 + 50);
  }

  // MARK: - Banner: your photos (photos.local/ on the computer, packed by webos/build.py), one after another

  var BANNER_EVERY = 8000, bannerIndex = 0, bannerTimer = 0, bannerAt = 0;   // bannerAt: the photo it shows

  // The Home helper keeps the photos sent from a phone and serves them here (webos/home-helper/photos.js).
  var HELPER = 'http://127.0.0.1:8090', helperPhotos = [], photoInfo = {}, bannerShown = null;

  /** The helper's photos and disk: done(status) or done(null) without the helper. */
  function photoStatus(done) {
    var x = new XMLHttpRequest(), finished = false;
    function end(v) { if (!finished) { finished = true; done(v); } }
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var s = null;
      try { s = x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) {}
      end(s);
    };
    x.timeout = 3000;
    x.ontimeout = function () { end(null); };
    try { x.open('GET', HELPER + '/api/status'); x.send(); } catch (e) { end(null); }
  }

  /** Fresh photos from the helper; the banner changes only when the list does. */
  function loadPhotos(done) {
    photoStatus(function (s) {
      // No answer (busy, a timeout): the last list stays, so the banner doesn't drop the photos and start over.
      Data.helper(s ? (s.wiki ? HELPER : '') : undefined);   // Liquipedia through it (wiki.js), if it can
      if (s && s.photos) {
        // In the order set on the phone, without the ones kept off the TV there.
        var off = s.hidden || [];
        helperPhotos = [];
        for (var i = 0; i < s.photos.length; i++) if (off.indexOf(s.photos[i]) < 0) helperPhotos.push(HELPER + '/photos/' + s.photos[i]);
        photoInfo = {};
        for (var n in s.info || {}) photoInfo[HELPER + '/photos/' + n] = s.info[n];
      }
      renderBanner();
      if (s) keepSettings();
      if (done) done(s);
    });
  }

  // The TV deletes an app's localStorage with the app (Developer Mode turning off removes it). The helper keeps a copy
  // in the TV's own storage (photos.js, /api/settings): a new install takes it back once, then each change goes there.
  var KEPT = ['btv.prefs', 'btv.lists', 'btv.recent', 'btv.light', 'btv.ssapKey', 'btv.ssapRefused'], keptSent = null;

  function settingsCall(method, body, done) {
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () { if (x.readyState === 4) done(x.status, x.responseText); };
    x.timeout = 3000;
    try {
      x.open(method, HELPER + '/api/settings');
      if (body) x.setRequestHeader('Content-Type', 'text/plain');   // a simple request: no preflight
      x.send(body);
    } catch (e) { done(0, ''); }
  }

  function keepSettings() {
    var flag = null;
    try { flag = localStorage.getItem('btv.kept'); } catch (e) { return; }
    if (!flag) {
      // The first time this install meets the helper: a copy from an install before wins.
      settingsCall('GET', null, function (code, text) {
        var keys = null;
        try { keys = code === 200 ? JSON.parse(text).keys : null; } catch (e) {}
        if (code !== 200 && code !== 404) return;   // no answer: ask again next time
        try {
          for (var k in keys || {}) if (KEPT.indexOf(k) >= 0) localStorage.setItem(k, keys[k]);
          localStorage.setItem('btv.kept', '1');
        } catch (e) { return; }
        if (keys) location.reload(); else keepSettings();
      });
      return;
    }
    var now = {};
    KEPT.forEach(function (k) { var v = localStorage.getItem(k); if (v !== null) now[k] = v; });
    now = JSON.stringify({keys: now});
    if (now !== keptSent) settingsCall('POST', now, function (code) { if (code === 200) keptSent = now; });
  }

  /** The person's own photos: the ones packed with the app, then the ones sent from a phone. */
  function myPhotos() {
    return (CONFIG.photos || []).map(function (n) { return 'photos/' + n; }).concat(helperPhotos);
  }

  function renderBanner() {
    var b = $('banner'), photos = myPhotos();
    if (photos.join('\n') === bannerShown) return;
    bannerShown = photos.join('\n');
    b.innerHTML = '';
    clearInterval(bannerTimer);
    if (!photos.length) {
      el('div', 'empty', b, tr('My Photos'));
      bannerChip(b, tr('Send photos from your phone'));
      return;
    }
    // Two slides take turns: the next one comes in from the right as the shown one leaves to the left. Each is the
    // photo whole (its own shape), on the same photo drawn tiny and stretched, which is as soft as a heavy blur.
    var slides = [slide(b), slide(b)], front = -1;
    var dots = el('div', 'dots', b), n = Math.min(photos.length, 10);   // ponytail: 10 dots at most, the rest share them
    for (var d = 0; d < n && photos.length > 1; d++) el('span', '', dots);
    skeleton(b, true);
    bannerChip(b, tr('See photos'));
    function show() {
      if (saverOn || st.zone === Z.GALLERY || b.style.display === 'none') return;   // nobody sees it slide: under the screensaver or the gallery, or off the home (Layout)
      var at = bannerIndex++ % photos.length, url = photos[at], img = new Image();
      // Deleted from the phone since the list was read: read it again (the banner changes only if the list does).
      img.onerror = function () { if (url.indexOf(HELPER) === 0) loadPhotos(); };
      img.onload = function () {
        // Decoded before it moves: a 4K photo decoded mid-slide would stutter.
        if (img.decode) img.decode().then(go, go); else go();
        function go() {
          if (bannerShown !== photos.join('\n')) return;   // the list changed meanwhile: a new banner is up
          var next = slides[front < 0 ? 0 : 1 - front], shown = front < 0 ? null : slides[front];
          fillSlide(next, img, url, photoInfo[url]);
          bannerAt = at;
          for (var k = 0; k < dots.children.length; k++) setClass(dots.children[k], 'on', k === at % n);
          if (shown) {
            setClass(next, 'go', false);
            slideTo(next, 100);
            next.offsetWidth;   // the start place is drawn before it moves
            setClass(next, 'go', true);
            slideTo(shown, -100);
          }
          slideTo(next, 0);
          front = slides.indexOf(next);
          skeleton(b, false);
        }
      };
      img.src = url;
    }
    show();
    if (photos.length > 1) bannerTimer = setInterval(show, BANNER_EVERY);
  }

  /** What OK does on the focused banner, on a dark chip at its corner (it sits on a photo in both modes). */
  function bannerChip(b, word) {
    showKeys(el('div', 'keys chip', b), word, '', '');
  }

  /** One banner slide: the blurred fill, the photo, its day and place. The fill is the photo drawn small and blurred on a
   *  192 × 108 canvas, then stretched: blurred at that size it stays smooth (a tiny canvas stretched alone shows blocks).
   *  Drawn once per photo, so the TV doesn't blur anything while it moves. */
  function slide(b) {
    var s = el('div', 'slide', b), c = el('canvas', 'fill', s);
    c.width = 192;
    c.height = 108;
    el('div', 'photo', s);
    el('div', 'info', s);
    slideTo(s, 100);
    return s;
  }

  function slideTo(e, percent) {
    e.style.webkitTransform = e.style.transform = 'translate3d(' + percent + '%, 0, 0)';
  }

  function fillSlide(s, img, url, info) {
    blurFill(s.firstChild, img);
    s.children[1].style.backgroundImage = 'url("' + url + '")';
    infoPill(s.children[2], info);
  }

  /** A photo's day and place, as the phone read them; hidden when it has neither. */
  function infoPill(box, info) {
    var parts = [];
    if (info && info.date) {
      var d = info.date.split('-');
      parts.push(new Date(+d[0], d[1] - 1, +d[2]).toLocaleDateString(I18N.locale(), {day: 'numeric', month: 'long', year: 'numeric'}));
    }
    if (info && info.place) parts.push(info.place);
    box.textContent = parts.join(' · ');
    box.style.display = parts.length ? '' : 'none';
  }

  /** The photo, small and blurred, on a 192 × 108 canvas stretched behind it: the fill around a tall photo. */
  function blurFill(c, img, veil) {
    var ctx = c.getContext('2d');
    // The middle of the photo in the canvas's shape, so the fill around a tall photo shows its own colors.
    var f = Math.max(c.width / img.width, c.height / img.height), w = c.width / f, h = c.height / f;
    // Older TVs have no canvas filter: there the plain small copy, which is still soft.
    ctx.filter = 'blur(7px)';
    // A little bigger than the canvas, so the blur doesn't fade into the edges.
    ctx.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, -12, -12, c.width + 24, c.height + 24);
    ctx.filter = 'none';
    ctx.fillStyle = veil || 'rgba(14, 13, 16, 0.35)';   // darker, so the photo and the text stand out from it
    ctx.fillRect(0, 0, c.width, c.height);
  }

  // MARK: - Films: one film at a time from the TV's own apps (TMDB), on its backdrop; a new one every 8 s, like the
  // photos, unless the card has the focus. OK browses them (left and right, round), OK again opens the film, Back stops.
  // Only the film on screen and the ones beside it load (their backdrop and their notes).

  var FILMS_EVERY = 8000, filmIndex = 0, filmTimer = 0, filmsShown = null, filmFront = -1, filmSlides = [], filmShownId = null;
  var filmImgs = {};   // backdrop url → its Image, asked ahead

  function filmList() { return Data.hasKey() ? Data.films() : []; }

  function renderFilms() {
    var box = $('films');
    if (box.style.display === 'none') return;   // off the home: nothing drawn, nothing loaded
    var list = filmList(), sig = [Data.hasKey(), Data.hasMdbKey(), I18N.lang, box.style.width].concat(list.map(function (p) { return p.id; })).join(',');
    if (sig === filmsShown) { filmNotes(); return; }
    filmsShown = sig;
    clearInterval(filmTimer);
    box.innerHTML = '';
    filmSlides = [];
    filmFront = -1;
    filmShownId = null;
    filmImgs = {};
    skeleton(box, false);
    if (!Data.hasKey()) {   // the first step: a key, typed on the TV
      var nk = el('div', 'nokey', box);
      el('div', 'big', nk, tr('Films need a free TMDB key'));
      el('div', 'small', nk, tr('It takes about 2 minutes. The steps show on the screen.'));
      el('div', 'add', nk, tr('Add key'));
      return;
    }
    if (!list.length) {
      if (Data.recsError()) el('div', 'empty', box, tr('No films on your apps right now'));
      else skeleton(box, true);   // the first list is on its way
      return;
    }
    filmSlides = [filmSlide(box), filmSlide(box)];
    var dots = el('div', 'dots', box);
    for (var d = 0; d < Math.min(list.length, 10) && list.length > 1; d++) el('span', '', dots);
    el('div', 'arrow left', box);
    el('div', 'arrow right', box);
    el('div', 'keys chip', box);
    filmChip();
    filmIndex = Math.min(filmIndex, list.length - 1);
    showFilm(0);
    if (list.length > 1) filmTimer = setInterval(function () {
      if (st.zone !== Z.FILMS && st.zone !== Z.FILM && !saverOn && !document.hidden) showFilm(1);
    }, FILMS_EVERY);
  }

  function filmSlide(box) {
    var s = el('div', 'slide', box);
    el('div', 'bd', s);   // not 'back': the key hints' Back keycap has that class
    el('div', 'bd late', s);   // a backdrop that came after its film showed, faded in over the last one
    el('div', 'scrim', s);
    var text = el('div', 'text', s);
    el('div', 'pill', text);
    el('div', 'name', text);
    el('div', 'meta', text);
    el('div', 'notes', text);
    slideTo(s, 100);
    return s;
  }

  /** The focused card's chip: OK to browse; browsing, ◀▶ another film, OK to see it, Back to stop. */
  function filmChip() {
    var box = $('films'), bar = box.querySelector('.chip'), sig = st.fbrowse + I18N.lang + box.style.width;
    if (!bar || bar.btvSig === sig) return;
    bar.btvSig = sig;
    bar.innerHTML = '';
    if (st.fbrowse) sym('key_lr', prompt(bar, 'lr', tr('key|Another film')).firstChild);
    prompt(bar, '', st.fbrowse ? tr('key|View') : tr('Choose a film')).firstChild.textContent = 'OK';
    if (!st.fbrowse) return;
    var leave = prompt(bar, 'back', tr('key|Leave'));
    sym('key_back', leave.firstChild);
    if (bar.offsetWidth > box.offsetWidth - 52) bar.removeChild(leave);   // a narrow card: Back works anyway, every screen has it
  }

  /** A film's backdrop, asked once. */
  function filmImg(p) {
    var url = Data.image(p.backdrop, $('films').offsetWidth > 1100 ? 'w1280' : 'w780');
    if (!filmImgs[url]) { filmImgs[url] = new Image(); filmImgs[url].src = url; }
    return filmImgs[url];
  }

  function loaded(img) { return img.complete && img.naturalWidth > 0; }

  /** The film dx away (0: the one shown), sliding in from that side. The 8 s change waits for its backdrop; a key
   *  doesn't (the last backdrop stays until the new one comes). */
  function showFilm(dx, key) {
    var list = filmList();
    if (!list.length || !filmSlides.length) return;
    filmIndex = (filmIndex + dx + list.length) % list.length;
    var p = list[filmIndex], at = filmIndex, img = filmImg(p);
    if (key || img.complete) { placeFilm(list, at, img, dx, key); return; }
    function go() {
      img.removeEventListener('load', go);
      img.removeEventListener('error', go);
      if (at === filmIndex && list[at] === filmList()[at] && filmShownId !== p.id) placeFilm(list, at, img, dx, false);
    }
    img.addEventListener('load', go);
    img.addEventListener('error', go);
  }

  function placeFilm(list, at, img, dx, key) {
    var p = list[at], next = filmSlides[filmFront < 0 ? 0 : 1 - filmFront], shown = filmFront < 0 ? null : filmSlides[filmFront];
    if (shown) {   // a slide still moving ends at once: never two half cards with the card's background between them
      setClass(shown, 'go', false);
      setClass(next, 'go', false);
      slideTo(shown, 0);
      slideTo(next, 100);
    }
    fillFilm(next, p, img, shown);
    if (shown && dx) {
      setClass(next, 'fast', !!key);
      setClass(shown, 'fast', !!key);
      slideTo(next, dx > 0 ? 100 : -100);
      next.offsetWidth;   // the start place is drawn before it moves
      setClass(next, 'go', true);
      setClass(shown, 'go', true);
      slideTo(shown, dx > 0 ? -100 : 100);
    } else if (shown) slideTo(shown, 100);
    slideTo(next, 0);
    filmFront = filmSlides.indexOf(next);
    filmShownId = p.id;
    var dots = $('films').querySelector('.dots');
    for (var k = 0; dots && k < dots.children.length; k++) setClass(dots.children[k], 'on', k === at % dots.children.length);
    var after = list[(at + 1) % list.length], before = list[(at - 1 + list.length) % list.length];   // the ones beside, ready
    if (after !== p) { filmImg(after); Data.note(after.id); }
    if (st.fbrowse && before !== p) { filmImg(before); Data.note(before.id); }
  }

  /** A slide's film. Without its backdrop yet, the one shown stays under it and the new one fades in when it comes. */
  function fillFilm(s, p, img, shown) {
    var back = s.children[0], late = s.children[1];
    s.btvFilm = p.id;
    setClass(late, 'in', false);
    late.style.backgroundImage = '';
    if (loaded(img) || !shown) back.style.backgroundImage = 'url("' + img.src + '")';
    else {
      var was = shown.children[1].className.indexOf(' in') >= 0 ? shown.children[1] : shown.children[0];
      back.style.backgroundImage = was.style.backgroundImage;
      var come = function () {
        img.removeEventListener('load', come);
        if (s.btvFilm !== p.id) return;
        late.style.backgroundImage = 'url("' + img.src + '")';
        late.offsetWidth;
        setClass(late, 'in', true);
      };
      img.addEventListener('load', come);
    }
    var text = s.lastChild, app = Data.appFor(p.app), w = $('films').offsetWidth;
    text.className = 'text ' + (w >= 900 ? 'l' : w >= 650 ? 'm' : 's');
    var pill = text.children[0];
    pill.innerHTML = '';
    whereTo(pill, p);
    text.children[1].textContent = p.title;
    text.children[2].textContent = p.meta;
    noteLine(text.children[3], p);
  }

  /** "Rotten Tomatoes 97%  IMDb 8,2": hidden without an MDBList key, empty until the notes come. */
  function noteLine(box, p) {
    box.innerHTML = '';
    box.style.display = Data.hasMdbKey() ? '' : 'none';
    var n = Data.note(p.id) || {};
    if (n.rt != null) { el('span', 'src', box, 'Rotten Tomatoes'); el('span', 'v', box, n.rt + '%'); }
    if (n.imdb != null) { el('span', 'src', box, 'IMDb'); el('span', 'v', box, Data.decimal(n.imdb)); }
  }

  /** The notes came (Data changed): the film on screen shows them. */
  function filmNotes() {
    var list = filmList();
    if (filmFront < 0 || !filmSlides.length) return;
    for (var i = 0; i < list.length; i++) if (list[i].id === filmShownId) noteLine(filmSlides[filmFront].lastChild.children[3], list[i]);
  }

  /** Left and right on the films: browsing, the next or last one at once (round); else the card beside (if any). */
  function moveFilms(dx) {
    if (!st.fbrowse) { besidePanel(dx); return; }
    if (filmList().length > 1) showFilm(dx, true);
  }

  // MARK: - List cards: Letterboxd (two tabs, four films a column) and Rotten Tomatoes (a highlight, then two films a
  // column). The tabs (or the highlight) take the focus first, then the rows; focusing a tab picks it.

  /** Letterboxd: Em alta (TMDB's trending films, with their Letterboxd note) and Amigos (the friends' public diaries).
   *  Rotten Tomatoes: the films Certified Fresh lately, the first one big (lead). Each keeps its tab and row in st, its
   *  rows a column (per), what it drew (shown), its rows (items) and its columns (2 from 1100 px wide). */
  var lbx = {id: 'lbx', zone: Z.LBX, tabKey: 'ltab', rowKey: 'lrow', name: 'Letterboxd', tabs: function () { return [tr('lb|Trending'), tr('lb|Friends')]; },
    rows: lbRows, empty: lbEmpty, per: 4, shown: null, items: [], cols: 1};
  var rtx = {id: 'rtx', zone: Z.RTX, tabKey: 'rtab', rowKey: 'rrow', name: 'Rotten Tomatoes', tabs: function () { return []; },
    sub: function () { return tr('New with the Certified Fresh seal'); }, lead: true, rows: rtRows, empty: rtEmpty, per: 2, shown: null, items: [], cols: 1};

  /** Where the focus enters a card from above: its tab, or its first item. */
  function listTop(c) { return c.tabs().length ? -1 - st[c.tabKey] : 0; }

  function listOf(zone) { return zone === Z.LBX ? lbx : zone === Z.RTX ? rtx : null; }

  /** The rows of the tab shown: {title, poster, lead, stars, tail, id, film (detailed) or entry (a friend's)}. */
  function lbRows(tab, max) {
    if (tab === 0) {
      return Data.trending().slice(0, max).map(function (p) {
        var n = Data.note(p.id) || {};
        return {title: p.title, poster: Data.image(p.poster, 'w92'), lead: '', stars: n.lb != null ? '★ ' + Data.decimal(n.lb) : '',
          tail: n.lb != null ? ' · ' : '', where: p, id: p.id, film: p};
      });
    }
    return Data.friendsFeed().slice(0, max).map(function (e) {
      return {title: e.title, poster: e.poster, lead: e.user + ' ', stars: starsText(e.stars), tail: ' · ' + ago(e.at), id: e.id, entry: e};
    });
  }

  /** What the tab says instead of its rows ('' when it has rows to show, or a skeleton while they come). */
  function lbEmpty(tab) {
    if (tab === 0 && !Data.hasKey()) return tr('Films need a free TMDB key');
    if (tab === 1 && !Prefs.lbFriends().length) return trf('Add friends in {path}.', {path: [tr('Home Settings'), tr('Sections'), tr('Films')].join(' › ')});
    return '';
  }

  /** "93% · 2024 · Prime Video" (without a % when RT has none). */
  function rtRows(tab, max) {
    return (Data.rtFilms() || []).slice(0, max).map(function (p) {
      var n = Data.note(p.id) || {};
      return {title: p.title, poster: Data.image(p.poster, 'w92'), lead: '', stars: n.rt != null ? n.rt + '%' : '',
        tail: (n.rt != null ? ' · ' : '') + (p.year ? p.year + ' · ' : ''), where: p, id: p.id, film: p};
    });
  }

  function rtEmpty() {
    if (!Data.hasKey()) return tr('Films need a free TMDB key');
    if (!Data.hasMdbKey()) return tr('Rotten Tomatoes needs a free MDBList key');
    return '';
  }

  /** Where to see the film: its app (icon and name), the cinemas (a camera), or "not on your apps". */
  function whereTo(line, p) {
    var app = p.app && Data.appFor(p.app);
    if (app) appIcon(app, 'appic', line);
    else if (p.cinema) sym('videocam', el('span', 'cine', line));
    line.appendChild(document.createTextNode(app ? p.service || app.title : p.cinema ? tr('In cinemas') : tr('not on your apps')));
  }

  /** 4.5 → ★★★★½ */
  function starsText(n) {
    var out = '';
    for (var i = 1; i <= n; i++) out += '★';
    return n % 1 ? out + '½' : out;
  }

  /** "Today", "Yesterday" or "3 days ago". */
  function ago(at) {
    var now = new Date(), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(new Date(at).setHours(0, 0, 0, 0))) / 86400000);
    return days <= 0 ? tr('ago|today') : days === 1 ? tr('ago|yesterday') : plural('plural|one:{n} day ago|other:{n} days ago', days);
  }

  function renderList(c) {
    var box = $(c.id);
    if (box.style.display === 'none') return;
    var tab = st[c.tabKey], cols = box.offsetWidth >= 1100 ? 2 : 1, off = c.lead ? 1 : 0, empty = c.empty(tab);
    var rows = empty ? [] : c.rows(tab, off + cols * c.per);
    var sig = JSON.stringify([tab, empty, I18N.lang, cols, rows.map(function (r) { return [r.id, r.stars, r.tail, r.where && [r.where.app, r.where.cinema]]; })]);
    if (sig === c.shown) return;
    c.shown = sig;
    c.items = rows;
    c.cols = cols;
    box.innerHTML = '';
    var head = el('div', 'head', box);
    el('div', 'name', head, c.name);
    if (c.sub) el('div', 'sub', head, c.sub());
    c.tabs().forEach(function (t, i) {
      var node = el('div', 'tab' + (tab === i ? ' on' : ''), head, t);
      hover(node, c.zone, -1 - i);
    });
    if (empty) el('div', 'empty', box, empty);
    else if (!rows.length) skeleton(box, true);
    if (rows.length) skeleton(box, false);
    var colW = Math.floor((box.clientWidth - 60 - 40 * (cols - 1)) / cols), col = null;   // the card's 30 px padding each side
    if (off && rows.length) {   // the highlight: the film's backdrop (only this one), full width
      var big = el('div', 'row lead', box);
      if (rows[0].film && rows[0].film.backdrop) big.style.backgroundImage = 'url("' + Data.image(rows[0].film.backdrop, 'w780') + '")';
      el('div', 'scrim', big);
      el('div', 'tag', big, tr('Highlight'));
      el('div', 'title', big, rows[0].title);
      listLine(big, rows[0]);
      hover(big, c.zone, 0);
    }
    rows.slice(off).forEach(function (r, k) {
      if (k % c.per === 0) { col = el('div', 'col', box); col.style.width = colW + 'px'; }
      var row = el('div', 'row', col);
      var poster = el('div', 'poster', row);
      if (r.poster) poster.style.backgroundImage = 'url("' + r.poster + '")';
      el('div', 'title', row, r.title);
      listLine(row, r);
      hover(row, c.zone, off + k);
    });
    st[c.rowKey] = Math.min(st[c.rowKey], rows.length - 1);
    updateFocus();
  }

  /** A row's second line: who and the stars or the %, then where to see it. */
  function listLine(row, r) {
    var line = el('div', 'line', row, r.lead);
    if (r.stars) el('span', 'stars', line, r.stars);
    line.appendChild(document.createTextNode(r.tail));
    if (r.where) whereTo(line, r.where);
  }

  function focusList(c) {
    var on = st.zone === c.zone, row = st[c.rowKey], tabs = document.querySelectorAll('#' + c.id + ' .tab'), rows = document.querySelectorAll('#' + c.id + ' .row');
    for (var i = 0; i < tabs.length; i++) setClass(tabs[i], 'focus', on && row === -1 - i);
    for (var j = 0; j < rows.length; j++) setClass(rows[j], 'focus', on && row === j);
  }

  /** A tab picked: it shows at once. */
  function pickTab(c, tab) {
    st[c.tabKey] = tab;
    st[c.rowKey] = -1 - tab;
    c.shown = null;
    renderList(c);
  }

  /** Up and down: the tabs (or the highlight), then the rows of a column; left and right: the other tab or the other
   *  column, then the card beside. */
  function moveList(c, dx, dy) {
    var n = c.items.length, off = c.lead ? 1 : 0, per = c.per, row = st[c.rowKey], tab = st[c.tabKey];
    function below() { if (shelf.length) { st.zone = Z.SHELF; st.shelf = nearest($('tiles').children, centerX($(c.id))); } }
    if (row < 0) {   // on a tab: -1 the first, -2 the second
      if (dx) {
        var to = -1 - tab + (dx > 0 ? -1 : 1);
        if (to === -1 || to === -2) { pickTab(c, -1 - to); return; }
        besidePanel(dx);
      } else if (dy < 0) { st.zone = Z.TOP; st.top = SETTINGS_BUTTON; }
      else if (dy > 0) { if (n) st[c.rowKey] = 0; else below(); }
    } else if (row < off) {   // the highlight
      if (dx) besidePanel(dx);
      else if (dy < 0) { st.zone = Z.TOP; st.top = SETTINGS_BUTTON; }
      else if (dy > 0) { if (n > off) st[c.rowKey] = off; else below(); }
    } else {
      var k = row - off, m = n - off;
      if (dx) {
        var other = k + dx * per;
        if (c.cols > 1 && other >= 0 && Math.floor(other / per) < c.cols) st[c.rowKey] = off + Math.min(other, m - 1);
        else besidePanel(dx);
      } else if (dy < 0) st[c.rowKey] = k % per ? row - 1 : off ? 0 : -1 - tab;
      else if (dy > 0) { if (k % per < per - 1 && k < m - 1) st[c.rowKey]++; else below(); }
    }
    updateFocus();
  }

  /** OK on a row: its film's sheet (a friend's film is looked up first: one TMDB request). */
  function activateList(c) {
    var r = c.items[st[c.rowKey]];
    if (st[c.rowKey] < 0 || !r) return;
    if (r.film) { openFilm(r.film); return; }
    if (!Data.hasKey()) { openKey('tmdb'); return; }
    Data.film(r.id, r.title, function (p) { if (p && st.zone === c.zone) openFilm(p); });
  }

  // MARK: - Letterboxd friends (Seções › Filmes): a field to add a username, then each friend with Remover

  var friendStatus = '', friendSeq = 0;

  function renderFriends() {
    var box = $('lbfriends').firstChild, old = fieldOf('lbfriends'), typed = old ? old.value : '', inField = typingIn('lbfriends');
    box.innerHTML = '';
    el('div', 'title', box, tr('Letterboxd friends'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list), friends = Prefs.lbFriends();
    var field = textField(holder, Z.LBF, typed, tr('Letterboxd username'), tr('Letterboxd username'));
    field.setAttribute('autocapitalize', 'none');
    field.setAttribute('autocorrect', 'off');
    friends.forEach(function (u, i) {
      var row = el('div', 'row', holder, u);
      el('span', 'value', row, tr('Remove'));
      hover(row, Z.LBF, 1 + i);
    });
    list.style.height = Math.min(1 + friends.length, 7) * 78 + 'px';
    if (friendStatus) el('div', 'hint warn', box, friendStatus);
    el('div', 'hint', box, tr('Public diaries only. Type the name in letterboxd.com/name.'));
    el('div', 'keys', box);
    if (inField) openField('lbfriends');
    updateFocus();
  }

  function openFriends() {
    toPane('lbfriends');
    st.zone = Z.LBF;
    st.lbf = 0;
    friendStatus = '';
    $('lbfriends').firstChild.innerHTML = '';
    renderFriends();
    setClass($('lbfriends'), 'open', true);
    openField('lbfriends');
  }

  /** The keyboard's Done: the name is checked with Letterboxd (a public diary), then added. */
  function addFriend() {
    var f = fieldOf('lbfriends'), name = (f ? f.value : '').replace(/\s+/g, '').replace(/^@/, '').toLowerCase();
    closeField('lbfriends');
    if (!/^[a-z0-9_.-]{2,40}$/.test(name)) { st.lbf = 0; openField('lbfriends'); updateFocus(); return; }
    if (Prefs.lbFriends().indexOf(name) >= 0) { f.value = ''; renderFriends(); return; }
    var mine = ++friendSeq;
    Data.checkFriend(name, function (ok) {
      if (mine !== friendSeq || st.zone !== Z.LBF) return;
      if (ok === false) { friendStatus = tr('No public diary with that name on Letterboxd.'); renderFriends(); return; }
      friendStatus = '';
      Prefs.set('lbFriends', Prefs.lbFriends().concat([name]));
      if (fieldOf('lbfriends')) fieldOf('lbfriends').value = '';
      Data.friendsChanged();
      renderFriends();
    });
  }

  function activateFriends() {
    if (st.lbf === 0) { openField('lbfriends'); return; }
    var list = Prefs.lbFriends(), gone = list[st.lbf - 1];
    Prefs.set('lbFriends', list.filter(function (u) { return u !== gone; }));
    st.lbf = Math.min(st.lbf, list.length - 1);
    Data.friendsChanged();
    renderFriends();
  }

  function closeFriends() {
    closeField('lbfriends');
    friendSeq++;
    setClass($('lbfriends'), 'open', false);
    settingsReturn('friends');
  }

  // MARK: - A film's sheet (OK on a film): its notes, its synopsis, open it in its app, its trailer on YouTube

  var sheetFilm = null, filmBack = Z.FILMS;

  function youtube() {
    for (var i = 0; i < apps.length; i++) if (/youtube/i.test(apps[i].id) && !/kids|music/i.test(apps[i].id)) return apps[i];
    return null;
  }

  /** The sheet's rows: Abrir na <app> (when it's on the TV), Trailer no YouTube (when it has one and the TV has YouTube). */
  function filmRows(p) {
    var rows = [], app = Data.appFor(p.app), yt = youtube();
    if (app) rows.push({label: trf('Open {app}', {app: p.service || app.title}), app: app, run: launcher(app.id, app.title)});
    if (p.trailer && yt) rows.push({label: tr('Trailer on YouTube'), app: yt,
      run: launcher(yt.id, yt.title, {contentTarget: 'https://www.youtube.com/tv?v=' + p.trailer})});
    return rows;
  }

  function openFilm(p) {
    if (!p) return;
    sheetFilm = p;
    filmBack = st.zone;
    st.zone = Z.FILM;
    st.frow = 0;
    renderFilm();
    setClass($('filmsheet'), 'open', true);
    updateFocus();
  }

  function renderFilm() {
    var p = sheetFilm, box = $('filmsheet').firstChild, n = Data.note(p.id) || {};
    box.innerHTML = '';
    el('div', 'poster', box).style.backgroundImage = p.poster ? 'url("' + Data.image(p.poster, 'w342') + '")' : '';
    el('div', 'name', box, p.title);
    el('div', 'meta', box, p.meta);
    // Only the notes MDBList has (no key, or none known: no row, the synopsis goes up)
    var known = Data.hasMdbKey() ? [['Rotten Tomatoes', n.rt != null && n.rt + '%'], ['IMDb', n.imdb != null && Data.decimal(n.imdb)],
      ['Letterboxd', n.lb != null && Data.decimal(n.lb)]].filter(function (x) { return x[1]; }) : [];
    var notes = el('div', 'notes', box);
    known.forEach(function (x) {
      var c = el('div', 'note', notes);
      el('div', 'v', c, x[1]);
      el('div', 'src', c, x[0]);
    });
    var fr = Data.friendNote(p.id);
    el('div', 'syn' + (known.length ? '' : ' up') + (fr ? ' short' : ''), box, p.overview);
    if (fr) {   // a friend logged it: their stars and the start of their review
      var line = el('div', 'friend', box, fr.user + ' ');
      el('span', 'stars', line, starsText(fr.stars));
      if (fr.review) line.appendChild(document.createTextNode(' · “' + fr.review + '”'));
    }
    var rows = el('div', 'rows', box);
    if (p.cinema && !p.app) {   // nothing to open: a line, not a row (the focus skips it)
      var cine = el('div', 'cine', rows);   // not a .row: focusRows counts those
      sym('videocam', el('span', 'sq', cine));
      cine.appendChild(document.createTextNode(tr('Only in cinemas for now')));
    }
    filmRows(p).forEach(function (r, i) {
      var row = el('div', 'row', rows);
      appIcon(r.app, 'sq', row);
      row.appendChild(document.createTextNode(r.label));
      hover(row, Z.FILM, i);
    });
    el('div', 'credits', box, tr('Data: TMDB · Where to watch: JustWatch · Notes: MDBList'));
    el('div', 'keys', box);
  }

  function closeFilm() {
    setClass($('filmsheet'), 'open', false);
    st.zone = filmBack;
    updateFocus();
  }

  function activateFilm() {
    var r = sheetFilm && filmRows(sheetFilm)[st.frow];
    if (r) r.run();
  }

  // MARK: - Gallery: the photos full screen, opened from the banner (OK). A strip of small copies at the bottom, a side
  // menu (up/down), a slideshow (OK).
  // The small copies are the phone's own (the helper's /thumb, 480 px): no 4K photo is decoded for a thumb, and a big
  // photo only once it stays shown GAL_LOAD ms. ponytail: a photo packed with the app has no small copy, so its thumb
  // is the photo itself; make copies in build.py if someone packs many.

  var GAL_HIDE = 5000, GAL_LOAD = 250, GAL_TAG = 3000, GAL_SEEN = 9;   // at most 9 thumbs in the strip
  var gal = {list: [], at: 0, pos: 0, menu: false, mat: 0, mtop: 0, play: false, bare: false, loading: false, front: -1,
    timer: 0, loadTimer: 0, playTimer: 0, tagTimer: 0, strip: {}, cells: {}, el: null};
  var photosFromBanner = false;   // My Photos opened from the empty banner: Back goes back to it

  function thumbOf(url) { return url.indexOf(HELPER) === 0 ? url + '/thumb' : url; }
  function wrap(i, n) { return ((i % n) + n) % n; }
  function lightOn() { return /\blight\b/.test(body.className); }

  /** Its parts, made at the first opening. */
  function galleryBox() {
    var g = $('gallery');
    if (gal.el) return g;
    gal.slides = [slide(g), slide(g)];
    el('div', 'scrim top part', g);
    el('div', 'scrim bottom part', g);
    var e = gal.el = {info: el('div', 'pill info part', g), count: el('div', 'pill count part', g), tag: el('div', 'pill tag', g)};
    el('span', 'play', e.tag);
    el('span', '', e.tag, tr('Slideshow'));
    e.strip = el('div', 'strip part', g);
    e.keys = el('div', 'keys part', g);
    var m = el('div', 'menu', g), head = el('div', 'head', m);
    el('span', 'title', head, tr('All photos'));
    e.n = el('span', 'n', head);
    e.grid = el('div', 'grid', el('div', 'clip', m));
    e.mkeys = el('div', 'keys', m);
    return g;
  }

  function openGallery() {
    var list = myPhotos();
    if (!list.length) { photosFromBanner = true; openPhotos(); return; }
    var g = galleryBox(), e = gal.el;
    gal.list = list;
    gal.at = gal.pos = wrap(bannerAt, list.length);
    gal.menu = gal.play = false;
    gal.front = -1;
    gal.mtop = 0;
    gal.slides.forEach(function (s) { setClass(s, 'go', false); slideTo(s, 100); });
    e.strip.innerHTML = e.grid.innerHTML = '';
    gal.strip = {};
    gal.cells = {};
    e.n.textContent = trf('{n} photos', {n: list.length});
    setClass(g, 'menu', false);
    setClass(g, 'one', list.length < 2);
    st.zone = Z.GALLERY;
    updateFocus();
    galShow(gal.at, 0, false);
    galKeys();
    galWake();
    setClass(g, 'on', true);
  }

  function closeGallery() {
    clearTimeout(gal.timer);
    clearTimeout(gal.loadTimer);
    clearTimeout(gal.playTimer);
    clearTimeout(gal.tagTimer);
    gal.play = false;
    setClass($('gallery'), 'on', false);
    st.zone = Z.BANNER;
    bannerIndex = gal.at;   // the banner goes on from the last photo seen
    bannerShown = null;
    renderBanner();
    updateFocus();
  }

  /**
   * Photo i in front: its small copy at once (stretched, and its blurred fill), the photo itself once it stays
   * GAL_LOAD ms. dir: -1 or 1 slides it in from that side (slow: the slideshow's 0.9 s), 0 shows it at once.
   */
  function galShow(i, dir, slow) {
    var url = gal.list[i], next = gal.slides[gal.front < 0 ? 0 : 1 - gal.front], shown = gal.front < 0 ? null : gal.slides[gal.front];
    gal.at = i;
    var c = next.firstChild, ctx = c.getContext('2d');
    ctx.fillStyle = lightOn() ? '#E2D3F5' : '#0A090C';
    ctx.fillRect(0, 0, c.width, c.height);
    var small = new Image();
    small.onload = function () { if (gal.at === i) blurFill(c, small, lightOn() ? 'rgba(226, 211, 245, 0.5)' : 'rgba(14, 13, 16, 0.45)'); };
    small.src = thumbOf(url);
    next.children[1].style.backgroundImage = 'url("' + thumbOf(url) + '")';
    setClass(next, 'go', false);
    if (shown && dir) {
      slideTo(next, dir * 100);
      void next.offsetWidth;   // the start place is drawn before it moves
      setClass(next, 'slow', slow);
      setClass(shown, 'slow', slow);
      setClass(next, 'go', true);
      setClass(shown, 'go', true);
      slideTo(shown, -dir * 100);
    } else if (shown) {
      setClass(shown, 'go', false);
      slideTo(shown, 100);
    }
    slideTo(next, 0);
    gal.front = gal.slides.indexOf(next);
    infoPill(gal.el.info, photoInfo[url]);
    galStrip();
    gal.loading = true;
    galCount();
    clearTimeout(gal.loadTimer);
    gal.loadTimer = setTimeout(function () {
      var img = new Image();
      img.onload = function () {
        function go() {
          if (gal.at !== i || gal.slides[gal.front] !== next) return;
          next.children[1].style.backgroundImage = 'url("' + url + '")';
          gal.loading = false;
          galCount();
        }
        if (img.decode) img.decode().then(go, go); else go();   // decoded before it shows
      };
      img.onerror = function () {   // deleted from the phone meanwhile: the next one, and the list again
        if (gal.at !== i) return;
        if (url.indexOf(HELPER) === 0) loadPhotos();
        gal.list.splice(i, 1);
        if (!gal.list.length) { closeGallery(); return; }
        gal.strip = {};
        gal.el.strip.innerHTML = gal.el.grid.innerHTML = '';
        gal.cells = {};
        gal.el.n.textContent = trf('{n} photos', {n: gal.list.length});
        setClass($('gallery'), 'one', gal.list.length < 2);
        gal.pos = wrap(i, gal.list.length);
        galShow(gal.pos, 0, false);
        galKeys();
      };
      img.src = url;
    }, GAL_LOAD);
  }

  /**
   * The strip: the shown photo 200 × 112 with the ring, the others 160 × 90 (0.8) 14 px apart, at most 9 seen. More
   * photos wrap around under the ring (about 13 nodes, by gal.pos); 9 or fewer are one centred group and the ring moves.
   */
  function galStrip() {
    var n = gal.list.length, box = gal.el.strip, few = n <= GAL_SEEN, keep = {}, k, v;
    if (n < 2) return;
    var from = few ? -gal.at : -6, to = few ? n - 1 - gal.at : 6;
    var c0 = few ? 960 - (n * 174 + 26) / 2 + gal.at * 174 : 860;   // the shown one's left edge
    function place(node, k) {
      var x = k === 0 ? c0 : k > 0 ? c0 + 214 + (k - 1) * 174 : c0 + k * 174;
      node.style.webkitTransform = node.style.transform = 'translate3d(' + x + 'px,' + (k ? 892 : 881) + 'px,0) scale(' + (k ? 0.8 : 1) + ')';
      setClass(node, 'on', k === 0);
      setClass(node, 'far', Math.abs(k) > 4);
    }
    var fresh = [];
    for (k = from; k <= to; k++) {
      v = (few ? gal.at : gal.pos) + k;
      var node = gal.strip[v];
      if (!node) {   // comes in where it belongs, without sliding there
        node = gal.strip[v] = el('div', 'th new', box);
        node.style.backgroundImage = 'url("' + thumbOf(gal.list[wrap(v, n)]) + '")';
        fresh.push(node);
      }
      keep[v] = true;
      place(node, k);
    }
    for (v in gal.strip) if (!keep[v]) { box.removeChild(gal.strip[v]); delete gal.strip[v]; }
    if (!fresh.length) return;
    void box.offsetWidth;   // one layout for all the new ones (one each made opening cost 0.3 s on the TV)
    for (k = 0; k < fresh.length; k++) setClass(fresh[k], 'new', false);
  }

  function galCount() {
    var c = gal.el.count;
    c.innerHTML = '';
    if (gal.loading) el('span', 'spin', c);
    if (gal.play) {
      el('span', 'play', c);
      c.appendChild(document.createTextNode(tr('Slideshow')));
      el('span', 'dot', c, ' · ');
    }
    c.appendChild(document.createTextNode(trf('{n} of {total}', {n: gal.at + 1, total: gal.list.length})));
  }

  function galKeys() {
    if (gal.list.length < 2) showKeys(gal.el.keys, '', '', tr('key|Close'));
    else showKeys(gal.el.keys, gal.play ? tr('key|Pause') : tr('Slideshow'), tr('key|Browse'), tr('key|Close'), '', tr('All photos'));
    showKeys(gal.el.mkeys, tr('key|View'), '', tr('key|Close'), '', '', tr('key|Browse'));
  }

  /** A key: the parts show, and hide again after GAL_HIDE with no key (not with the menu open). True: they were hidden. */
  function galWake() {
    var was = gal.bare;
    clearTimeout(gal.timer);
    setClass($('gallery'), 'bare', gal.bare = false);
    setClass(gal.el.tag, 'cut', true);   // gone at once: the count pill says it now
    setClass(gal.el.tag, 'show', false);
    if (!gal.menu) gal.timer = setTimeout(galBare, GAL_HIDE);
    return was;
  }

  function galBare() {
    clearTimeout(gal.timer);
    setClass($('gallery'), 'bare', gal.bare = true);
  }

  function galMove(dx, dy) {
    if (gal.menu) { menuMove(dx, dy); return; }
    if (galWake() || gal.list.length < 2) return;   // hidden: the first press only shows them
    if (dx) {
      gal.pos += dx;
      galShow(wrap(gal.at + dx, gal.list.length), dx, false);
      galPlay();   // the 8 s start again
    } else openMenu();
  }

  function galOk() {
    if (gal.menu) {
      var i = gal.mat;
      closeMenu();
      if (i !== gal.at) { gal.pos = i; galShow(i, 0, false); }
      return;
    }
    if (galWake() || gal.list.length < 2) return;
    gal.play = !gal.play;
    galPlay();
    if (gal.play) {
      galBare();
      setClass(gal.el.tag, 'cut', false);
      setClass(gal.el.tag, 'show', true);
      clearTimeout(gal.tagTimer);
      gal.tagTimer = setTimeout(function () { setClass(gal.el.tag, 'show', false); }, GAL_TAG);
    }
    galCount();
    galKeys();
  }

  /** The slideshow's next photo in BANNER_EVERY, while it plays. It keeps the screensaver away. */
  function galPlay() {
    clearTimeout(gal.playTimer);
    if (!gal.play) return;
    gal.playTimer = setTimeout(function () {
      idleAt = Date.now();
      gal.pos++;
      galShow(wrap(gal.at + 1, gal.list.length), 1, true);
      galPlay();
    }, BANNER_EVERY);
  }

  function galPause() {
    if (!gal.play) return;
    gal.play = false;
    galPlay();
    galCount();
    galKeys();
  }

  function galBack() {
    if (gal.menu) closeMenu(); else closeGallery();
  }

  // The side menu: every photo, 2 columns of 232 × 130, 146 px a row, 5 rows whole in view. Only the rows near the
  // view have nodes. The photo behind stays until OK.

  function openMenu() {
    gal.menu = true;
    gal.mat = gal.at;
    var r = Math.floor(gal.at / 2), last = Math.floor((gal.list.length - 1) / 2);
    gal.mtop = Math.max(0, Math.min(r - 2, last - 4));
    clearTimeout(gal.timer);
    setClass($('gallery'), 'menu', true);
    renderMenu();
  }

  function closeMenu() {
    gal.menu = false;
    setClass($('gallery'), 'menu', false);
    galWake();
  }

  function menuMove(dx, dy) {
    var n = gal.list.length, i = gal.mat;
    if (dx > 0 && i % 2 === 0 && i + 1 < n) i++;
    else if (dx < 0 && i % 2 === 1) i--;
    else if (dy < 0 && i >= 2) i -= 2;
    else if (dy > 0) i = i + 2 < n ? i + 2 : Math.floor(i / 2) < Math.floor((n - 1) / 2) ? n - 1 : i;
    gal.mat = i;
    renderMenu();
  }

  function renderMenu() {
    var n = gal.list.length, r = Math.floor(gal.mat / 2), grid = gal.el.grid, keep = {}, i;
    if (r < gal.mtop) gal.mtop = r; else if (r > gal.mtop + 4) gal.mtop = r - 4;
    grid.style.webkitTransform = grid.style.transform = 'translate3d(0,' + (-gal.mtop * 146) + 'px,0)';
    for (i = Math.max(0, (gal.mtop - 1) * 2); i < Math.min(n, (gal.mtop + 7) * 2); i++) {
      var c = gal.cells[i];
      if (!c) {
        c = gal.cells[i] = el('div', 'cell', grid);
        c.style.left = 40 + i % 2 * 248 + 'px';
        c.style.top = 10 + Math.floor(i / 2) * 146 + 'px';
        c.style.backgroundImage = 'url("' + thumbOf(gal.list[i]) + '")';
        el('span', 'now', c, tr('On screen'));
      }
      keep[i] = true;
      setClass(c, 'focus', i === gal.mat);
      setClass(c, 'shown', i === gal.at && i !== gal.mat);
    }
    for (i in gal.cells) if (!keep[i]) { grid.removeChild(gal.cells[i]); delete gal.cells[i]; }
  }

  // MARK: - Recent: the last app opened from here, a wide tile before the shelf

  var RECENT_KEY = 'btv.recent', recent = null;
  try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) || 'null'); } catch (e) {}

  function setRecent(app) {
    var first = !recent;
    recent = {id: app.id, title: app.title, color: app.color};
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (e) {}
    renderRecent();
    if (first) renderShelf();   // the shelf makes room for it
  }

  function renderRecent() {
    var r = $('recent');
    r.innerHTML = '';
    setClass(body, 'has-recent', !!recent);
    if (!recent) return;
    var app = null;
    for (var i = 0; i < apps.length; i++) if (apps[i].id === recent.id) app = apps[i];
    face(app || {id: recent.id, title: recent.title, icon: '', color: recent.color, cached: !apps.length}, r, 30);
    el('div', 'tag', r, tr('Recent'));
    hover(r, Z.RECENT, 0);
  }

  // MARK: - Sports: the next games of the teams followed, beside the photos

  var sportsShown = '';

  /** The kinds of games on: the games with a championship on (football always: the teams followed). */
  function sportKinds() {
    var leagues = Prefs.leaguesOn();
    return Data.catalog.filter(function (g) {
      return g.kind === 'football' || g.leagues.some(function (l) { return leagues.indexOf(l.id) >= 0; });
    }).map(function (g) { return g.kind; });
  }

  /** "Today", "Tomorrow" or "Sat 8". */
  function dayWord(t, now) {
    var d = new Date(t), today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var days = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today) / 86400000);
    return days <= 0 ? tr('Today') : days === 1 ? tr('Tomorrow') : formatDate('format|EEE', t) + ' ' + d.getDate();
  }

  /** "Today", "Tomorrow" or "Sat 8", and the time; a bell after the time when the game has a reminder (after the day
   *  it wouldn't fit beside a long word, "Huomenna"). */
  function whenBox(row, g, now) {
    var when = el('div', 'when', row), day = dayWord(g.t, now);
    el('b', day === tr('Today') ? 'today' : '', when, day);
    var time = el('span', '', when, g.allDay ? '' : formatDate('format|h:mm', g.t));   // a calendar with the day only
    if (Prefs.reminded(gameId(g))) bell(time, true);
  }

  /** A star or a bell, drawn (no symbol has them): filled for a favorite team or a reminder set, else an outline. */
  function drawn(parent, kind, d, on) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', kind + (on ? ' on' : ''));
    path.setAttribute('d', d);
    svg.appendChild(path);
    parent.appendChild(svg);
    return svg;
  }

  function star(parent, on) { return drawn(parent, 'star', 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z', on); }
  function bell(parent, on) { return drawn(parent, 'bell', 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0', on); }

  // MARK: - Reminders: a game's toast 10 minutes before it starts, shown by the Home helper (so over any app)

  /** A game, the same across fetches: its kind, its start and its first side. */
  function gameId(g) { return g.kind + ':' + g.t + ':' + plain(g.a); }

  /** The whole list to the helper: when the home screen starts, and when a reminder changes. done(ok) when it answered. */
  function sendReminders(done) {
    var x = new XMLHttpRequest(), list = Prefs.reminders().map(function (r) { return {at: r.at, text: r.text}; });
    x.onreadystatechange = function () { if (x.readyState === 4 && done) done(x.status === 200); };
    x.timeout = 3000;
    try {
      x.open('POST', HELPER + '/api/remind');
      x.setRequestHeader('Content-Type', 'text/plain');   // a simple request: no preflight
      // The helper shows this when the Developer Mode app opens, where LG offers its update (home-helper.js).
      x.send(JSON.stringify({list: list, devmode: tr('Updating Developer Mode can remove Better TV with its photos and settings. Ask for a backup first.')}));
    } catch (e) { if (done) done(false); }
  }

  /** Both sides with their logos (a race: its name only). */
  function teamsBox(row, g) {
    var teams = el('div', 'teams', row);
    sportsTeam(teams, g.a, g.aId, g.aLogo, g.b && Prefs.isFav(g.kind, g.a), g.aLogoL);
    if (g.b) {
      el('i', '', teams, '×');
      sportsTeam(teams, g.b, g.bId, g.bLogo, Prefs.isFav(g.kind, g.b), g.bLogoL);
    }
  }

  function renderSports() {
    var favOnly = Prefs.favOnly('Card'), games = favOnly ? favGames() : Data.sports(sportKinds()), now = new Date();
    var key = JSON.stringify(games.slice(0, 5)) + I18N.lang + now.getDate() + Prefs.version;
    if (key === sportsShown) return;   // Data changes every few minutes (prices); the games, rarely
    sportsShown = key;
    var box = $('sports');
    box.innerHTML = '';
    el('div', 'head', box, tr('Next games'));
    var more = el('div', 'more', box);   // the games page: more games, a filter, a search, where to watch
    sym('expand', more);
    hover(more, Z.SPORTS, 0);
    favButton(box, favOnly, Z.SPORTS, 1);
    if (!games.length) { if (favOnly) noFavGames(box); else el('div', 'empty', box, tr('No games soon')); updateFocus(); return; }
    for (var i = 0; i < games.length && i < 5; i++) {
      var g = games[i], row = el('div', 'game', box);
      whenBox(row, g, now);
      teamsBox(row, g);
      el('div', 'league', row, g.league);
      fitTeams(row);
    }
    updateFocus();
  }

  // MARK: - The games page: every game known, one game at a time (a list to pick from), a search, where to watch

  var gamesPageQuery = '';

  function kindGame(kind) { return Data.catalog.filter(function (g) { return g.kind === kind; })[0]; }

  /** The date dropdown's choices: any day, then today and the next six days, by name (midnight of each, -1 for any). */
  function gamesPageDays() {
    var now = new Date(), out = [-1];
    for (var i = 0; i < 7; i++) out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i).getTime());
    return out;
  }

  function dayName(day) {
    if (day < 0) return tr('Any day');
    var d = new Date(day), today = gamesPageDays()[1];
    return day === today ? tr('Today') : day === today + 86400000 ? tr('Tomorrow') : formatDate('format|EEE', day) + ' ' + d.getDate();
  }

  // The tree on the left: All, each sport and esport; a sport opens to its regions (the TV's own first), a region to
  // its leagues. One sport open at a time. chosen: the node whose games show (its path titles the list).
  var tree = {kind: '', region: '', section: ''}, chosen = {t: 'all', key: 'all'}, leagueLists = {}, leagueState = {}, leagueAt = {};
  var treeScroll = {off: 0, shown: 0}, listScroll = {off: 0, shown: 0}, waitTimer = 0;
  var REGION_LOAD = 8;   // ponytail: a region loads its first 8 leagues (ESPN: one request each); the rest open one by one

  function regionName(r) {
    return {world: tr('region|World'), southamerica: tr('region|South America'), northamerica: tr('region|North America'),
      europe: tr('region|Europe'), asia: tr('region|Asia'), africa: tr('region|Africa'), oceania: tr('region|Oceania')}[r] || r;
  }

  /** The tree's rows as shown: [{t: all|sport|region|league|title, kind, region, id, label, key, depth}]. */
  function treeNodes() {
    var out = [{t: 'all', label: tr('All games'), key: 'all', depth: 0}];
    function add(g) {
      out.push({t: 'sport', kind: g.kind, label: gameName(g), key: g.kind, depth: 0, game: g});
      if (tree.kind !== g.kind || !leagueLists[g.kind]) return;
      Data.regions().forEach(function (r) {
        var ls = leagueLists[g.kind].filter(function (l) { return l.region === r; });
        if (!ls.length) return;
        out.push({t: 'region', kind: g.kind, region: r, label: regionName(r), key: g.kind + '/' + r, depth: 1, leagues: ls});
        if (tree.region !== r) return;
        ls.forEach(function (l) {
          out.push({t: 'league', kind: g.kind, region: r, id: l.id, label: l.name, key: g.kind + '/' + r + '/' + l.id, depth: 2});
        });
      });
    }
    /** A section (Automobilismo, Ginástica, eSports): its title, an accordion; open (one at a time), what's in it. */
    function section(key, label, fill) {
      out.push({t: 'section', section: key, label: label, key: 'sect:' + key, depth: 0, open: tree.section === key});
      if (tree.section === key) fill();
    }
    Data.catalog.filter(function (g) { return !g.tab && !g.flat; }).forEach(add);
    Data.catalog.filter(function (g) { return !g.tab && g.flat; }).forEach(function (g) {
      section(g.kind, gameName(g), function () {   // each series or discipline, no regions
        g.leagues.forEach(function (l) {
          out.push({t: 'league', kind: g.kind, region: '', id: l.id, label: l.name, key: g.kind + '//' + l.id, depth: 0});
        });
      });
    });
    section('esports', tr('Esports'), function () { Data.catalog.filter(function (g) { return g.tab; }).forEach(add); });
    return out;
  }

  function focusable(nodes) { return nodes.filter(function (n) { return n.t !== 'title'; }); }

  /** The leagues a node's games come from: a sport's own (the catalog's, 8 at most), a region's first 8, a league;
   *  an esport, its wiki's one page. */
  function nodeLeagues(n) {
    var game = kindGame(n.kind);
    if (!game) return [];
    if (game.wiki) return ['wiki'];
    if (n.t === 'sport') return game.leagues.slice(0, REGION_LOAD).map(function (l) { return l.id; });
    if (n.t === 'region') return n.leagues.slice(0, REGION_LOAD).map(function (l) { return l.id; });
    return [n.id];
  }

  /** 'loading', 'error' (every league failed), or '' (ready). */
  function nodeState(n) {
    if (n.t === 'all') return '';
    if (n.t === 'sport' && leagueState['list:' + n.kind] === 'loading') return 'loading';
    var ids = nodeLeagues(n), states = ids.map(function (id) { return leagueState[n.kind + ':' + id] || ''; });
    if (states.indexOf('loading') >= 0) return 'loading';
    return ids.length && states.every(function (x) { return x === 'error'; }) ? 'error' : '';
  }

  /** Its leagues' games now, the ones not loaded yet (on demand); each answer redraws the page. again: Try again. */
  function loadNode(n, again) {
    nodeLeagues(n).forEach(function (id) {
      var key = n.kind + ':' + id;
      // Data keeps a league 3 h, so a loaded one older than that asks again (a TV left on for days).
      var stale = leagueAt[key] && Date.now() - leagueAt[key] > 3 * 3600000;
      if (leagueState[key] === 'loading' || (!again && !stale && Data.loaded(n.kind, id))) return;
      leagueState[key] = 'loading';
      Data.leagueGames(n.kind, id, function (err) {
        leagueState[key] = err ? 'error' : 'done';
        if (!err) leagueAt[key] = Date.now();
        redrawSoon();
      });
    });
  }

  /** The page again once the leagues' answers stop for a moment and the tree's slide is over: a region's 8 answers,
   *  a redraw each, stalled the slide on 1 GB TVs. */
  var redrawTimer = 0, slideEnd = 0;
  function redrawSoon() {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(function () { if (st.zone === Z.GAMES) renderGamesPage(); }, Math.max(120, slideEnd - Date.now()));
  }

  /** A sport's leagues by region, once (ESPN's list, kept a week by Data). */
  function loadList(kind, then) {
    if (leagueLists[kind] && leagueState['list:' + kind] !== 'error') { then(); return; }
    leagueState['list:' + kind] = 'loading';
    Data.leagues(kind, function (err, list) {
      leagueState['list:' + kind] = err ? 'error' : '';   // the catalog's leagues for now; ESPN's again next time
      leagueLists[kind] = list || [];
      then();
    });
  }

  /** OK on a node: a sport or a region opens (or closes) and shows its games; a league shows its games. */
  function chooseNode(n) {
    var before = treeTops();
    if (n.t === 'section') {   // its accordion: open (the one open before closes), or closed; the list stays
      tree.section = tree.section === n.section ? '' : n.section;
      st.grow = -5;
      st.gtree = nodeIndex(n.key);
      renderGamesPage(before);
      return;
    }
    chosen = n;
    listScroll = {off: 0, shown: 0};
    st.grow = -5;
    if (n.t === 'sport') {
      if (tree.kind === n.kind) { tree.kind = ''; tree.region = ''; } else { tree.kind = n.kind; tree.region = ''; }
      loadList(n.kind, function () { if (st.zone === Z.GAMES) renderGamesPage(treeTops()); });
    } else if (n.t === 'region') tree.region = tree.region === n.region ? '' : n.region;
    if (n.t !== 'all') loadNode(n);
    renderGamesPage(before);
  }

  /** A tree row's place among the focusable ones, by key (a section above that closes moves the rest up). */
  function nodeIndex(key) {
    var nodes = focusable(treeNodes());
    for (var i = 0; i < nodes.length; i++) if (nodes[i].key === key) return i;
    return 0;
  }

  /** Back with a section open: it closes, the focus on its title. */
  function closeSection() {
    var before = treeTops(), key = 'sect:' + tree.section;
    tree.section = '';
    st.grow = -5;
    st.gtree = nodeIndex(key);
    renderGamesPage(before);
  }

  /** Where each tree row is, by key, before a change (for the slide). */
  function treeTops(page) {
    var out = {}, rows = $(page || 'gamespage').querySelectorAll('.tree > *');
    for (var i = 0; i < rows.length; i++) out[rows[i].getAttribute('data-key')] = rows[i].offsetTop;
    return out;
  }

  /** The tree's accordion (as Home Settings'): rows that moved slide from where they were, new ones fade in. */
  function slideTree(before, page) {
    slideEnd = Date.now() + 420;   // the slide and the fade (home.css: 0.1 s wait, 0.26 s; the fade ends at 0.4 s)
    var rows = $(page || 'gamespage').querySelectorAll('.tree > *'), i;
    for (i = 0; i < rows.length; i++) {
      var was = before[rows[i].getAttribute('data-key')], e = rows[i];
      e.style.setProperty('-webkit-transition', 'none', 'important');   // !important: lite TVs keep these transitions so
      e.style.setProperty('transition', 'none', 'important');
      if (was === undefined) e.style.opacity = '0';
      else if (was !== e.offsetTop) e.style.webkitTransform = e.style.transform = 'translateY(' + (was - e.offsetTop) + 'px)';
    }
    if (rows.length) rows[0].offsetHeight;   // a layout now: the start applies before the transitions come back
    for (i = 0; i < rows.length; i++) {
      rows[i].style.removeProperty('-webkit-transition');
      rows[i].style.removeProperty('transition');
      rows[i].style.webkitTransform = rows[i].style.transform = '';
      rows[i].style.opacity = '';
    }
  }

  /** The games of the chosen node, through the day, the search and the star: a team's name finds it in every game it
   *  plays. At most 80. */
  function gamesPageList() {
    var n = chosen, words = plain(gamesPageQuery).split(/\s+/).filter(function (w) { return w; });
    var day = gamesPageDays()[st.gday] || -1, favOnly = Prefs.favOnly('Page');
    var ids = n.t === 'region' ? n.leagues.map(function (l) { return l.id; }) : null;
    var list = (favOnly ? favGames() : Data.allGames()).filter(function (g) {
      if (n.t !== 'all' && g.kind !== n.kind) return false;
      if (ids && ids.indexOf(g.group) < 0) return false;
      if (n.t === 'league' && g.group !== n.id) return false;
      if (day >= 0) { var d = new Date(g.t); if (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() !== day) return false; }
      if (!words.length) return favOnly || n.t !== 'all' || g.group !== 'other';   // other tournaments: searched, or a favorite's
      var game = kindGame(g.kind), text = plain([g.a, g.b, g.league, game ? gameName(game) : ''].join(' '));
      return words.every(function (w) { return text.indexOf(w) >= 0; });
    });
    if (ids) {   // a region: by league, as the tree, 10 of each (ESPN sends up to 75 a league), so every league shows
      var each = {};
      list = list.filter(function (g) { each[g.group] = (each[g.group] || 0) + 1; return each[g.group] <= 10; });
      list.sort(function (x, y) { return ids.indexOf(x.group) - ids.indexOf(y.group) || x.t - y.t; });
    }
    return list.slice(0, 80);
  }

  /** A game's logo, or its symbol. */
  function gameMark(game, box) {
    if (!game.logo) { sym(game.sym, box); return; }
    var img = themedLogo(el('img', '', box), game.logo, function () { box.removeChild(img); sym(game.sym, box); });   // unreachable: the symbol
  }

  /** before: the tree's rows' places before a change, for its slide. */
  function renderGamesPage(before) {
    var box = $('gamespage').firstChild, old = fieldOf('gamespage'), inField = typingIn('gamespage'), oldView = box.querySelector('.treeview');
    // All but the tree goes: a row taken off the page, even for a moment, stops its slide (keepTree).
    var kids = [].slice.call(box.childNodes);
    for (var c = 0; c < kids.length; c++) if (kids[c] !== oldView) box.removeChild(kids[c]);
    el('div', 'title', box, tr('Next games'));
    var date = el('div', 'pick date', box);
    sym('calendar', date);
    el('span', 'label', date, dayName(gamesPageDays()[st.gday] || -1));
    sym('chevron_down', date);
    hover(date, Z.GAMES, -3);
    hover(el('div', 'favbtn help', box, '?'), Z.GAMES, -4);   // where the games come from (renderSources)
    var favOnly = Prefs.favOnly('Page');
    favButton(box, favOnly, Z.GAMES, -2);
    if (favOnly) el('div', 'favnote', box, plural('plural|one:Only the games of your {n} favorite team|other:Only the games of your {n} favorite teams', Prefs.favTeams().length));
    var search = el('div', 'search', box);
    sym('search', search);
    var field = el('input', '', search);
    field.type = 'text';
    field.value = old ? old.value : gamesPageQuery;
    field.placeholder = tr('Search a team, championship or game');
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('spellcheck', 'false');
    field.oninput = function () { gamesPageQuery = field.value; renderGamesRows(); };
    hover(search, Z.GAMES, -1);
    if (st.gact < 0 && st.ginfo < 0 && Prefs.sportsLoad() !== null) el('div', 'keys', box);   // the popups have their own
    var view = el('div', 'treeview', box), treeBox = el('div', 'tree', view);
    renderTree(treeBox);
    if (oldView) box.removeChild(!before && keepTree(oldView.firstChild, treeBox) ? view : oldView);
    el('div', 'rows', el('div', 'list', box));
    renderGamesRows();
    if (st.gdrop >= 0) {   // the days' dropdown, open
      var menu = el('div', 'menu days', box), days = gamesPageDays();
      for (var i = 0; i < days.length; i++) {
        var opt = el('div', 'opt' + (i === st.gday ? ' on' : ''), menu);
        opt.appendChild(document.createTextNode(dayName(days[i])));
        hover(opt, Z.GAMES, -100 - i);
      }
    }
    if (st.gact >= 0 && gameMenu) renderGameMenu(box);
    if (st.ginfo >= 0) renderSources(box);
    if (Prefs.sportsLoad() === null) renderFirstRun(box);
    if (inField) openField('gamespage');
    if (before) slideTree(before);
    focusGames();
  }

  /** A redraw with the same tree rows (a league's games came in) keeps the rows on screen, with the new contents (true):
   *  new ones would cut a slide that is still running. */
  function keepTree(old, fresh) {
    var a = old.children, b = fresh.children, i;
    if (a.length !== b.length) return false;
    for (i = 0; i < a.length; i++) if (a[i].getAttribute('data-key') !== b[i].getAttribute('data-key')) return false;
    for (i = 0; i < a.length; i++) {
      a[i].className = b[i].className;
      a[i].innerHTML = '';
      while (b[i].firstChild) a[i].appendChild(b[i].firstChild);
      a[i].onmouseover = b[i].onmouseover;
      a[i].onclick = b[i].onclick;
    }
    return true;
  }

  function renderTree(holder) {
    var f = 0;
    var focused = st.zone === Z.GAMES && st.grow === -5 ? st.gtree : -1, counts = {};
    Data.allGames().forEach(function (g) { counts[g.group] = (counts[g.group] || 0) + 1; });   // once, not per league
    treeNodes().forEach(function (n) {
      if (n.t === 'section') {   // its title and a chevron (down when open)
        var head = el('div', 'node shead' + (n.open ? ' opened' : '') + (f === focused ? ' focus' : ''), holder);
        head.setAttribute('data-key', n.key);
        el('span', 'label', head, n.label);
        sym('chevron_down', head).className += ' chev';
        hover(head, Z.GAMES, -300 - f++);
        return;
      }
      var count = n.t === 'league' && Data.loaded(n.kind, n.id) ? counts[n.id] || 0 : -1;
      // A line under All or the chosen league, and under an open sport or region while it's open.
      var open = n.key === chosen.key && (n.t === 'all' || n.t === 'league') ||
        (n.kind && tree.kind === n.kind && (n.t === 'sport' || (n.t === 'region' && tree.region === n.region)));
      var row = el('div', 'node d' + n.depth + (open ? ' open' : '') + (f === focused ? ' focus' : '') + (count === 0 ? ' dead' : ''), holder);
      var state = nodeState(n);
      row.setAttribute('data-key', n.key);
      if (n.t === 'sport') gameMark(n.game, el('span', 'mark', row));
      el('span', 'label', row, n.label);
      if (state === 'loading') el('span', 'spin', row);
      else if (count >= 0) el('span', 'note', row, String(count));
      hover(row, Z.GAMES, -300 - f++);
    });
  }

  var gamesShown = [], moreRows = null, MORE_ROWS = 10;

  function renderGamesRows() {
    var holder = $('gamespage').querySelector('.rows'), list = gamesShown = gamesPageList(), now = new Date();
    var state = nodeState(chosen), path = [];
    holder.innerHTML = '';
    st.grow = Math.min(st.grow, list.length - 1);
    // The path titles the list ("Basketball · North America"): no "of the" to get right in 26 languages.
    if (chosen.t === 'all') path.push(tr('All games'));
    else {
      path.push(gameName(kindGame(chosen.kind)));
      if (chosen.region) path.push(regionName(chosen.region));
      if (chosen.t === 'league') path.push(chosen.label);
    }
    sectTitle(holder, path.join(' · '));
    clearInterval(waitTimer);
    moreRows = null;
    if (!list.length && state === 'loading') {
      var wait = el('div', 'loading', holder);
      el('span', 'spin', wait);
      var text = el('span', '', wait);
      var tick = function () {
        var s = Math.ceil(Data.wikiWait() / 1000);
        text.textContent = s && kindGame(chosen.kind).wiki ? trf('Waiting for the esports source… {s} s', {s: s}) : tr('Loading the games…');
      };
      tick();
      if (Data.wikiWait()) waitTimer = setInterval(tick, 1000);   // only while it counts down
      for (var k = 0; k < 5; k++) el('div', 'ghost', holder).style.opacity = String(1 - k * 0.2);
      return;
    }
    if (!list.length && state === 'error') {
      problem(holder, 'warn', tr('Something went wrong'), tr("Check the TV's internet and try again."), true);
      return;
    }
    if (!list.length) {
      if (Prefs.favOnly('Page') && !gamesPageQuery) noFavGames(holder);
      else if (chosen.t === 'all') el('div', 'none', holder, tr('No games found.') + ' ' + tr('More championships: Home Settings › Next games.'));
      else problem(holder, 'globe', tr('No games in the next 3 weeks'), tr('Pick another region or championship.'), false);
      return;
    }
    var lastLeague = null;
    var addRows = function (from, to) {
      var fit = [];
      for (var i = from; i < to; i++) {
        var g = list[i];
        if (chosen.t === 'region' && g.group !== lastLeague) {   // a region: its games under each league's title
          lastLeague = g.group;
          sectTitle(holder, g.league.replace(/ · Bo\d+$/, ''));
        }
        var row = el('div', 'row', holder), watch = watchParts(g.watch);
        whenBox(row, g, now);
        teamsBox(row, g);
        // The league, then where to watch: the services' small marks at the row's right (3 at most), the rest in words,
        // after the country ESPN's channels are in ("US"); the team names keep the whole width.
        el('div', 'league', row, [g.league, g.watchIn && g.watch ? g.watchIn.toUpperCase() : ''].concat(watch.text).filter(function (x) { return x; }).join(' · '));
        if (watch.marks.length) {
          row.className += ' w' + watch.marks.length;
          var marks = el('span', 'watch', row);
          for (var k = 0; k < watch.marks.length; k++) markTile(watch.marks[k], 'wm', marks);
        }
        fit.push(row);
        hover(row, Z.GAMES, i);
      }
      fit.forEach(fitTeams);   // after all the rows: one layout for them all, not one per row (a second on 1 GB TVs)
    };
    // The rows on screen now, 10 more as the focus nears the end (focusGames): 80 rows take 0.6 s on a 1 GB TV.
    var shown = 0;
    moreRows = function () {
      var to = Math.min(shown + MORE_ROWS, list.length);
      if (to > shown) addRows(shown, to);
      shown = to;
    };
    moreRows();
    focusGames();
  }

  /** A section title (as Home Settings'): the text, then a line to the end. */
  function sectTitle(holder, text) {
    var t = el('div', 'sect', holder);
    el('span', '', el('div', 'line', t), text);
    return t;
  }

  /** The error or empty block in the list: an icon in a circle, a title, a line, and Try again for an error. */
  function problem(holder, icon, title, text, retry) {
    var b = el('div', 'problem', holder);
    sym(icon === 'warn' ? 'warning' : 'globe', el('div', 'icon ' + icon, b));
    el('div', 'big', b, title);
    el('div', 'small', b, text);
    if (retry) hover(el('div', 'retry', b, tr('Try again')), Z.GAMES, -6);
  }

  /** The focus on the page; the tree and the list scroll so the focused row shows (snapped to a row or a title). */
  function focusGames() {
    var page = $('gamespage'), rows = page.querySelectorAll('.rows .row'), on = st.zone === Z.GAMES && Prefs.sportsLoad() !== null;
    while (moreRows && st.grow >= rows.length - 4 && rows.length < gamesShown.length) { moreRows(); rows = page.querySelectorAll('.rows .row'); }
    setClass(page.querySelector('.pick'), 'focus', on && st.grow === -3 && st.gdrop < 0);
    setClass(page.querySelector('.help'), 'focus', on && st.grow === -4 && st.ginfo < 0);
    setClass(page.querySelector('.info .src'), 'focus', on && st.ginfo >= 0);
    setClass(page.querySelector('.favbtn:not(.help)'), 'focus', on && st.grow === -2);
    setClass(page.querySelector('.search'), 'focus', on && st.grow === -1);
    setClass(page.querySelector('.retry'), 'focus', on && st.grow === -6);
    for (var i = 0; i < rows.length; i++) {
      setClass(rows[i], 'focus', on && st.grow === i && st.gact < 0);
      setClass(rows[i], 'owner', on && st.grow === i && st.gact >= 0);   // the game the menu is for
    }
    var nodes = page.querySelectorAll('.tree .node');
    for (var n = 0; n < nodes.length; n++) setClass(nodes[n], 'focus', on && st.grow === -5 && st.gtree === n);
    var opts = page.querySelectorAll('.menu .opt');
    for (var o = 0; o < opts.length; o++) setClass(opts[o], 'focus', o === st.gdrop);
    var acts = page.querySelectorAll('.gmenu:not(.info) .act');
    for (var a = 0; a < acts.length; a++) setClass(acts[a], 'focus', a === st.gact);
    var cards = page.querySelectorAll('.firstrun .choice');
    for (var c = 0; c < cards.length; c++) setClass(cards[c], 'focus', c === st.gfirst);
    updateKeys();
    var holder = page.querySelector('.rows'), tree = page.querySelector('.tree');
    if (holder) snapScroll(holder, st.grow >= 0 ? rows[st.grow] : null, listScroll);
    if (tree) snapScroll(tree, st.grow === -5 ? nodes[st.gtree] : null, treeScroll);
  }

  // MARK: - The first time on the games page: how the games load (Prefs.sportsLoad), asked once

  function renderFirstRun(box) {
    var d = el('div', 'firstrun', el('div', 'veil', box));
    el('div', 'ask', d, tr('How should the games load?'));
    el('div', 'later', d, tr('You can change it later in Settings › Games.'));
    var cards = el('div', 'choices', d);
    [{name: tr('load|On demand'), top: true, line: tr('Loads when you open it'),
      points: [[1, tr('The TV stays fast')], [1, tr('Your championships and favorite teams come ready')], [0, tr('Other championships take 1 to 3 s to open')]]},
     {name: tr('Load everything'), line: tr('Gets every championship ready'),
      points: [[1, tr('Opens any championship at once')], [0, tr('More than 40 downloads every 3 hours')], [0, tr('The TV may get slower')]]}
    ].forEach(function (c, i) {
      var card = el('div', 'choice', cards), head = el('div', 'name', card, c.name);
      if (c.top) el('span', 'pill', head, tr('Recommended'));
      el('div', 'sub', card, c.line);
      c.points.forEach(function (p) {
        var pt = el('div', 'point ' + (p[0] ? 'plus' : 'minus'), card);
        sym(p[0] ? 'pt_plus' : 'pt_minus', pt);
        el('span', '', pt, p[1]);
      });
      hover(card, Z.GAMES, -400 - i);
    });
    showKeys(el('div', 'keys', d), tr('key|Choose'), tr('key|Switch'), tr('key|Close'));
  }

  /** The first-run pick (or Back: on demand), kept; Home Settings → Games changes it later. */
  function chooseLoad(v) {
    Prefs.set('sportsLoad', v);
    if (v === 'all') Data.leaguesChanged();
    renderGamesPage();
  }

  // MARK: - A game's menu (OK on a game): where to watch it, on this TV's apps; each team, to star or unstar

  var gameMenu = null;   // {g: the game, items: [{label, note, app, team, group}]}
  // Where to watch: each service's or channel's small mark (assets/symbols, tools/brand_marks.mjs), its tile's color and
  // the mark's (white when not given), by its name in letters and digits only ("ESPN+" espn, "HBO Max" hbomax).
  var MARKS = {twitch: ['twitch', '#9146FF'], youtube: ['youtube', '#FF0000'], appletv: ['appletv', '#000000'],
    hbomax: ['hbomax', '#002BE7'], max: ['hbomax', '#002BE7'], nbc: ['nbc', '#222222'], nbcsports: ['nbc', '#222222'],
    peacock: ['peacock', '#000000'], netflix: ['netflix', '#000000', '#E50914'], paramount: ['paramount', '#0064FF'],
    dazn: ['dazn', '#0C0C0C'], fox: ['fox', '#000000'], foxsports: ['fox', '#000000'], fs1: ['fox', '#000000'],
    fs2: ['fox', '#000000'], cbs: ['cbs', '#033963'], cbssports: ['cbs', '#033963'], cbssn: ['cbs', '#033963'],
    kick: ['kick', '#0B0E0F', '#53FC19'], fubo: ['fubo', '#C83D1E'], fubotv: ['fubo', '#C83D1E'], sky: ['sky', '#0072C9'],
    skysports: ['sky', '#0072C9'], f1tv: ['f1', '#E10600'], nbatv: ['nba', '#1D428A'], nbaleaguepass: ['nba', '#1D428A'],
    mlbtv: ['mlb', '#041E42'], mlbnetwork: ['mlb', '#041E42'], nhlnetwork: ['nhl', '#000000'], nhltv: ['nhl', '#000000'],
    bilibili: ['bilibili', '#00A1D6'], facebook: ['facebook', '#0866FF'], hulu: ['hulu', '#1CE783', '#0B0C0F'],
    espn: ['espn', '#CC0000'], globo: ['globo', '#0A5BD8'], globoplay: ['globo', '#0A5BD8'], tvglobo: ['globo', '#0A5BD8'],
    primevideo: ['primevideo', '#00A8E1'], amazonprimevideo: ['primevideo', '#00A8E1'], disney: ['disney', '#01147C']};

  /** The mark for a name: the whole name, then its first word ("Twitch riotgames"); ESPN's channels all (ESPN2, ESPNU). */
  function markFor(name) {
    var all = plain(name || '').replace(/[^a-z0-9]/g, ''), first = plain((name || '').split(' ')[0]).replace(/[^a-z0-9]/g, '');
    return MARKS[all] || MARKS[first] || (/^espn/.test(all) ? MARKS.espn : null);
  }

  /** A mark's tile: the brand's color, its mark on it. */
  /** An app's small face: its mark; else the logo lifted off its TV icon (or the icon); else its color. */
  function appIcon(app, cls, parent) {
    var mark = markFor(app.title);   // its small mark; the TV's icon is the full logo, words and all
    if (mark) return markTile(mark, cls, parent);
    var k = shelfKey(app), ic = el('span', cls, parent), src = (logos[app.id] && logos[app.id].src) || app.icon;
    ic.style.background = k ? k[3][0] : app.color || '#3E3B44';
    if (src) el('img', '', ic).src = src;
    return ic;
  }

  function markTile(mark, cls, parent) {
    var t = el('span', cls, parent), s;
    t.style.background = mark[1];
    s = sym(mark[0], t);
    if (mark[2]) s.style.color = mark[2];
    return t;
  }

  /** A game's "where to watch" ("Twitch riotgames · YouTube LoL Esports", "ESPN+ · Apple TV"): the services with a
   *  mark, once each (3 at most), and the rest in words. */
  function watchParts(watch) {
    var out = {marks: [], text: []};
    (watch || '').split(' · ').forEach(function (part) {
      if (!part) return;
      var mark = markFor(part);
      if (!mark) out.text.push(part); else if (out.marks.indexOf(mark) < 0 && out.marks.length < 3) out.marks.push(mark);
    });
    return out;
  }

  /** An app on this TV by its name in a broadcast ("Twitch", "YouTube", "Disney+"): the same letters as its title. */
  function appNamed(name) {
    var want = plain(name).replace(/[^a-z0-9]/g, '');
    for (var i = 0; want.length > 2 && i < apps.length; i++) if (plain(apps[i].title).replace(/[^a-z0-9]/g, '') === want) return apps[i];
    return null;
  }

  /** The menu's entries. Where to watch: an esports championship's streams ("Twitch riotgames": the platform, then the
   *  channel to look for) or ESPN's channels, only in this TV's country (US channels would mislead), only the apps this
   *  TV has. The app opens on its home: links to a channel aren't known to work in webOS apps.
   *  ponytail: names matched letter for letter; a table of aliases when a channel's name and its app's differ. */
  function gameActions(g) {
    var out = [], seen = {};
    if (!g.watchIn || g.watchIn.toUpperCase() === Place.country) {
      (g.watch || '').split(' · ').forEach(function (part) {
        var words = part.split(' '), app = words.length > 1 ? appNamed(words[0]) : null, note = app ? words.slice(1).join(' ') : '';
        app = app || appNamed(part);
        if (!app || seen[app.id]) return;
        seen[app.id] = true;
        out.push({label: trf('Open {app}', {app: app.title}), note: note, app: app, group: 0});
      });
    }
    if (g.b) [g.a, g.b].forEach(function (team) {
      if (team === 'TBD') return;
      out.push({label: Prefs.isFav(g.kind, team) ? tr('Remove {team} from favorites') : tr('Favorite {team}'), team: team, group: 1});
    });
    if (g.t > Date.now() && !g.allDay) {   // not started yet: a reminder (a race has only this); not without an hour
      var on = Prefs.reminded(gameId(g));
      out.push({label: on ? tr('Cancel the reminder') : tr('Remind me of this game'), note: tr('10 min before'), remind: true, group: 2});
    }
    return out;
  }

  function openGameMenu() {
    var g = gamesShown[st.grow];
    if (!g) return;
    gameMenu = {g: g, items: gameActions(g)};
    if (!gameMenu.items.length) { gameMenu = null; return; }
    st.gact = 0;
    renderGamesPage();
  }

  function closeGameMenu() {
    var m = $('gamespage').querySelector('.gmenu:not(.info)');
    if (m) m.parentNode.removeChild(m);
    gameMenu = null;
    st.gact = -1;
    focusGames();
  }

  /** OK on an entry: an app opens; a team's star or the reminder flips, and the menu stays open with the new label. */
  function runGameAction() {
    var it = gameMenu.items[st.gact], g = gameMenu.g;
    if (it.app) { closeGameMenu(); launcher(it.app.id, it.app.title)(); return; }
    if (it.remind) {
      var on = !Prefs.reminded(gameId(g));
      Prefs.setReminder({id: gameId(g), at: g.t, text: trf('{game} starts in 10 min', {game: g.b ? g.a + ' × ' + g.b : g.a})}, on);
      sendReminders(function (ok) { if (!ok && on) toast(tr('Reminders need Better TV Helper.')); });
      gameMenu.items = gameActions(g);
      renderGamesPage();
      renderSports();
      return;
    }
    var a = it.team === g.a;
    Prefs.setFav(g.kind, it.team, !Prefs.isFav(g.kind, it.team), a ? g.aLogo : g.bLogo, a ? g.aId : g.bId, a ? g.aLogoL : g.bLogoL);
    Data.leaguesChanged();   // a favorite with an ESPN id brings its own games
    gameMenu.items = gameActions(g);
    renderGamesPage();
    renderSports();
  }

  /** Below the game it belongs to, or above it when it wouldn't fit under (the page's box starts at 56 px). */
  function renderGameMenu(box) {
    var g = gameMenu.g, m = el('div', 'gmenu', box), head = el('div', 'head', m), now = new Date();
    el('div', 'ttl', head, g.b ? g.a + ' × ' + g.b : g.a);
    el('div', 'sub', head, dayWord(g.t, now) + ' ' + formatDate('format|h:mm', g.t) + ' · ' + g.league);
    for (var i = 0; i < gameMenu.items.length; i++) {
      var it = gameMenu.items[i];
      if (i && it.group !== gameMenu.items[i - 1].group) el('div', 'line', m);
      var act = el('div', 'act', m);
      if (it.note) el('span', 'note', act, it.note);
      if (it.app) {
        appIcon(it.app, 'ic', act);
        act.appendChild(document.createTextNode(it.label));
      } else if (it.remind) {
        bell(act, Prefs.reminded(gameId(g)));
        act.appendChild(document.createTextNode(it.label));
      } else {   // "Remove {team} from favorites": the name apart, so a long one shortens and the words around it stay
        star(act, Prefs.isFav(g.kind, it.team));
        var part = it.label.split('{team}');
        act.appendChild(document.createTextNode(part[0]));
        el('span', 'name', act, it.team);
        act.appendChild(document.createTextNode(part[1] || ''));
      }
      hover(act, Z.GAMES, -200 - i);
    }
    showKeys(el('div', 'keys', m), tr('key|Choose'), '', tr('key|Close'));
    var acts = m.querySelectorAll('.act');   // 640 to 820 px wide: past that, a team's name shortens
    for (var a = 0; a < acts.length; a++) if (acts[a].querySelector('.name')) squeeze(acts[a], [acts[a].querySelector('.name')]);
    var it = $('gamespage').querySelectorAll('.rows .row')[st.grow], row = 110 + (it ? it.offsetTop : 0) - listScroll.off, top = row + 92 + 8;
    if (56 + top + m.offsetHeight > 1020) top = row - 8 - m.offsetHeight;   // too low: above its game
    m.style.top = Math.max(-36, top) + 'px';   // no room either way (a long menu mid-page): kept on screen, over its game
  }

  // MARK: - The games page's ? : the outside platforms some sports need, and what each one asks for

  /** Highlightly (a free key, OK adds or changes it) and Liquipedia (nothing to do: Better TV Helper asks it). */
  function renderSources(box) {
    var m = el('div', 'gmenu info', box), head = el('div', 'head', m), hl = !!Prefs.hlKey();
    el('div', 'ttl', head, tr('Outside platforms'));
    el('div', 'sub', head, tr('Some sports come from other platforms. What each one needs:'));
    var row = el('div', 'act src', m);
    el('span', 'note', row, hl ? tr('Key added') : tr('No key'));
    el('div', 'name', row, 'Highlightly');
    el('div', 'what', row, tr('Volleyball and basketball: Brazil, South America, FIBA, the Nations League'));
    el('div', 'do', row, hl ? tr('Change the key') : tr('Add a free key'));
    hover(row, Z.GAMES, -500);
    var lp = el('div', 'act src off', m);
    el('span', 'note', lp, Data.usesHelper() ? tr('Ready') : tr('Needs Better TV Helper'));
    el('div', 'name', lp, 'Liquipedia');
    el('div', 'what', lp, tr('Esports: every game and team, through Better TV Helper'));
    showKeys(el('div', 'keys', m), tr('key|Choose'), '', tr('key|Close'));
  }

  function closeSources() { st.ginfo = -1; st.grow = -4; renderGamesPage(); }

  // MARK: - Favorite teams (Home Settings): a tree as the games page's (your favorites, sport > region > league, the
  // esports), the chosen node's teams on the right, and a search of any team (ESPN, Liquipedia)

  var favQuery = '', favCells = [], favRows = [], favScroll = 0;
  // The search: '' (none), 'searching', 'done' (favFound has the teams) or 'error'.
  var favSearch = '', favFound = [], favFor = '', favTimer = 0;
  // The tree: the open sport and region, and eSports open; favChosen: the node whose teams show. favLeague: a league's
  // teams ({divisions}) by id, favLeagueState: 'loading' or 'error' by id.
  var favTree = {kind: '', region: '', esports: false}, favChosen = {t: 'mine', key: 'mine'};
  var favLeague = {}, favLeagueState = {}, favTreeScroll = {off: 0, shown: 0}, favRedrawTimer = 0;
  var FAV_SPORTS = ['football', 'basketball', 'volleyball', 'amfootball'], favNodesNow = [];

  /** A league with a table at ESPN (TheSportsDB's and Highlightly's have none, so no team list). */
  function hasTable(l) { return !l.tsdb && !l.hl; }

  /** The tree's rows: [{t: mine|sport|region|league|section|game, kind, region, id, label, key, depth, leaf}]. */
  function favNodes() {
    var out = [{t: 'mine', label: tr('Your favorites'), key: 'mine', depth: 0, leaf: true}];
    Data.catalog.forEach(function (g) {
      if (g.tab || FAV_SPORTS.indexOf(g.kind) < 0) return;
      var list = leagueLists[g.kind] && leagueLists[g.kind].filter(hasTable);
      out.push({t: 'sport', kind: g.kind, label: gameName(g), key: g.kind, depth: 0, game: g, leaf: !!list && !list.length});
      if (favTree.kind !== g.kind || !list) return;
      Data.regions().forEach(function (r) {
        var ls = list.filter(function (l) { return l.region === r; });
        if (!ls.length) return;
        out.push({t: 'region', kind: g.kind, region: r, label: regionName(r), key: g.kind + '/' + r, depth: 1});
        if (favTree.region !== r) return;
        ls.forEach(function (l) {
          out.push({t: 'league', kind: g.kind, region: r, id: l.id, label: l.name, key: g.kind + '/' + r + '/' + l.id, depth: 2, leaf: true});
        });
      });
    });
    out.push({t: 'section', label: tr('Esports'), key: 'sect:esports', depth: 0});
    if (favTree.esports) Data.catalog.forEach(function (g) {
      if (g.tab) out.push({t: 'game', kind: g.kind, label: gameName(g), key: 'game:' + g.kind, depth: 1, game: g, leaf: true});
    });
    return out;
  }

  /** An open sport, region or the eSports group (OK closes it). */
  function favIsOpen(n) {
    return n.t === 'section' ? favTree.esports : n.t === 'sport' ? favTree.kind === n.kind :
      n.t === 'region' && favTree.kind === n.kind && favTree.region === n.region;
  }

  function favNodeAt(key) {
    var nodes = favNodesNow;
    for (var i = 0; i < nodes.length; i++) if (nodes[i].key === key) return i;
    return -1;
  }

  /** The chosen node's row, or the nearest one shown above it (its region, its sport, eSports). */
  function favChosenAt() {
    var n = favChosen, keys = [n.key, n.kind + '/' + n.region, n.kind, 'sect:esports', 'mine'];
    for (var i = 0; i < keys.length; i++) { var at = favNodeAt(keys[i]); if (at >= 0) return -100 - at; }
    return -100;
  }

  /** The search's scope: the chosen sport or esport (an esport: its wiki), or every sport at ESPN. */
  function favScope() { return favChosen.kind || ''; }

  /** The favorite a team is, by its name or its ESPN id (ESPN names a team one way in a table, another in a game). */
  function favOf(t) {
    return Prefs.favTeams().filter(function (f) { return f.kind === t.kind && (plain(f.name) === plain(t.name) || (t.id && f.id === t.id)); })[0] || null;
  }

  /** A favorite as kept, with a logo from its games when it has none (starred before its logo came). */
  function favWithLogo(t) {
    if (t.logo || (t.id && t.kind === 'football')) return t;
    var g = Data.allGames().filter(function (x) { return x.kind === t.kind && (plain(x.a) === plain(t.name) || plain(x.b) === plain(t.name)); })[0];
    if (!g) return t;
    var a = plain(g.a) === plain(t.name);
    return {k: t.k, kind: t.kind, name: t.name, id: t.id, sport: t.sport, league: t.league,
      logo: (a ? g.aLogo : g.bLogo) || '', logoL: (a ? g.aLogoL : g.bLogoL) || ''};
  }

  /** The search, 0.6 s after the typing stops (Liquipedia allows one every 2 s; Data spaces them). */
  function favType() {
    clearTimeout(favTimer);
    var q = favQuery.trim();
    if (!q) { favSearch = ''; renderFavGrid(); return; }
    var scope = favScope();
    favTimer = setTimeout(function () {
      favSearch = 'searching';
      favFor = q;
      renderFavGrid();
      Data.searchTeams(q, favScope(), function (err, list) {
        if (q !== favQuery.trim() || scope !== favScope()) return;   // typed or switched meanwhile
        favSearch = err ? 'error' : 'done';
        favFound = list;
        if (st.zone === Z.FAVS) renderFavGrid();
      });
    }, 600);
  }

  /** A league's teams, asked when it's chosen (Data keeps them a week); the answer redraws the page once. */
  function loadLeagueTeams(n, again) {
    if (favLeagueState[n.id] === 'loading' || (favLeague[n.id] && !again)) return;
    var sync = true;
    favLeagueState[n.id] = 'loading';
    Data.teams(n.kind, n.id, function (err, data) {
      favLeagueState[n.id] = err ? 'error' : '';
      if (data) favLeague[n.id] = data;
      if (!sync && st.zone === Z.FAVS) favRedrawSoon();
    });
    sync = false;
  }

  /** The page again after an answer, once the tree's slide is over. */
  function favRedrawSoon() {
    clearTimeout(favRedrawTimer);
    favRedrawTimer = setTimeout(function () {
      if (slideEnd > Date.now()) favRedrawSoon(); else if (st.zone === Z.FAVS) renderFavs();
    }, Math.max(120, slideEnd - Date.now()));
  }

  /** before: the tree's rows' places before a change, for its slide. A focus on the tree stays on its row. */
  function renderFavs(before) {
    var box = $('favpage').firstChild, old = fieldOf('favpage'), inField = typingIn('favpage');
    var was = st.fpos <= -100 && box.querySelector('.tree .node.focus');
    var keep = was && was.getAttribute('data-key');
    clearTimeout(favRedrawTimer);
    box.innerHTML = '';
    el('div', 'title', box, tr('Favorite teams'));
    var search = el('div', 'search', box);
    sym('search', search);
    var field = el('input', '', search);
    field.type = 'text';
    field.value = old ? old.value : favQuery;
    field.placeholder = tr('Search a team');
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('spellcheck', 'false');
    field.oninput = function () { favQuery = field.value; favType(); };
    hover(search, Z.FAVS, -1);
    var tree = el('div', 'tree', el('div', 'treeview', box)), nodes = favNodesNow = favNodes();
    nodes.forEach(function (n, f) {
      var row;
      if (n.t === 'section') {   // its title and a chevron (down when open)
        row = el('div', 'node shead' + (favTree.esports ? ' opened' : ''), tree);
        el('span', 'label', row, n.label);
        sym('chevron_down', row).className += ' chev';
      } else {
        // A line under the chosen leaf (your favorites, a league, an esport), and under an open sport or region.
        var line = (n.key === favChosen.key && n.leaf) || favIsOpen(n);
        row = el('div', 'node d' + n.depth + (line ? ' open' : ''), tree);
        if (n.t === 'mine') star(el('span', 'mark', row), true);
        else if (n.game) gameMark(n.game, el('span', 'mark', row));
        el('span', 'label', row, n.label);
        if (n.t === 'sport' && leagueState['list:' + n.kind] === 'loading' || n.t === 'league' && favLeagueState[n.id] === 'loading') el('span', 'spin', row);
      }
      row.setAttribute('data-key', n.key);
      hover(row, Z.FAVS, -100 - f);
    });
    if (keep) { var at = favNodeAt(keep); if (at >= 0) st.fpos = -100 - at; }
    st.fpos = Math.max(st.fpos, -100 - (nodes.length - 1));
    el('div', 'keys', box);
    el('div', 'content', el('div', 'view', box));
    renderFavGrid();
    if (inField) openField('favpage');
    if (before) slideTree(before, 'favpage');
  }

  /** A section title (as Home Settings'). */
  function favTitle(content, text) { el('span', '', el('div', 'line', el('div', 'sect', content)), text); }

  /** The empty or error block: an icon in a circle (a symbol, or the star), a title, a line, and Try again for an error. */
  function favProblem(content, icon, big, small, retry) {
    var b = el('div', 'problem', content), i = el('div', 'icon' + (icon === 'warning' ? ' warn' : ''), b);
    if (icon === 'star') star(i, false); else sym(icon, i);
    el('div', 'big', b, big);
    el('div', 'small', b, small);
    if (retry) hover(el('div', 'retry', b, tr('Try again')), Z.FAVS, -2);
  }

  /** The grid: the teams of what the tree has chosen (by division), or the teams found by the search. */
  function renderFavGrid() {
    var content = $('favpage').querySelector('.content'), n = favChosen, q = favQuery.trim(), groups = [], after = null;
    content.innerHTML = '';
    var mineOf = function (kind) { return Prefs.favTeams().filter(function (t) { return t.kind === kind; }).map(favWithLogo); };
    if (q && favSearch === 'searching') {
      var wait = el('div', 'loading', content);
      el('span', 'spin', wait);
      el('span', '', wait, trf('Searching “{q}”…', {q: favFor}));
      favGhosts(content);
    } else if (q && favSearch === 'done' && favFound.length) {
      groups.push({title: plural('plural|one:{n} team for “{q}”|other:{n} teams for “{q}”', favFound.length).replace('{q}', favFor), teams: favFound, sub: true});
    } else if (q && (favSearch === 'done' || favSearch === 'error')) {
      favProblem(content, 'search_x', trf('No team found for “{q}”', {q: favFor}),
        tr('Check the name.') + (kindGame(favScope()) && kindGame(favScope()).wiki ? '' : ' ' + tr('For esports, pick the game on the left.')));
    } else if (q) {
      // typed, the search not started yet (0.6 s): the grid stays empty
    } else if (n.t === 'mine') {   // a section per sport or esport with favorites, in the tree's order
      Data.catalog.filter(function (g) { return !g.tab; }).concat(Data.catalog.filter(function (g) { return g.tab; })).forEach(function (g) {
        var mine = mineOf(g.kind);
        if (mine.length) groups.push({title: gameName(g) + ' · ' + mine.length, teams: mine});
      });
      if (!groups.length) favProblem(content, 'star', tr('No favorite team yet'), tr('Pick a league on the left, or search a team.'));
    } else if (n.t === 'league') {
      var data = favLeague[n.id], state = favLeagueState[n.id];
      if (state === 'loading') {
        var load = el('div', 'loading', content);
        el('span', 'spin', load);
        el('span', '', load, tr('Loading the teams…'));
        favGhosts(content);
      } else if (state === 'error') favProblem(content, 'warning', tr("Couldn't load the teams"), tr("Check the TV's internet and try again."), true);
      else if (data && !data.divisions.length) favProblem(content, 'search', tr('This league has no team list'), tr('Search the team by name, up top.'));
      else if (data) data.divisions.forEach(function (d) {
        groups.push({title: (data.divisions.length > 1 ? d.name : n.label) + ' · ' + d.teams.length, teams: d.teams});
      });
    } else {   // a sport, a region, an esport: your favorites there, then where its teams are
      var mine = mineOf(n.kind);
      if (mine.length) groups.push({title: trf('Your favorites · {n}', {n: mine.length}), teams: mine});
      after = n.t === 'game' || n.leaf ? function () { favProblem(content, 'search', trf('Search a {game} team', {game: n.label}), n.t === 'game' ? tr('Esports teams come from the search, up top.') : tr('Search the team by name, up top.')); }
        : function () { el('div', 'hint', content, tr('Pick a league on the left to see its teams.')); };
    }
    favCells = [];
    favRows = [];
    groups.forEach(function (gr) {
      favTitle(content, gr.title);
      var cells = el('div', 'cells', content);
      gr.teams.forEach(function (t, j) {
        var i = favCells.length, c = el('div', 'fcard', cells), logo = el('div', 'logo', c), game = kindGame(t.kind);
        if (j % 5 === 0) favRows.push([]);
        favRows[favRows.length - 1].push(i);
        favCells.push(t);
        logo.setAttribute('data-mono', t.name.slice(0, 3).toUpperCase());
        if (!teamLogo(logo, t.kind === 'football' ? t.id : '', t.logo, t.logoL)) el('span', 'mono', logo, t.name.slice(0, 3).toUpperCase());
        el('div', 'nm', c, t.name);
        if (gr.sub) el('div', 'sub', c, [game ? gameName(game) : '', t.leagueName || ''].filter(function (x) { return x; }).join(' · '));
        star(c, !!favOf(t));
        hover(c, Z.FAVS, i);
      });
    });
    if (after) after();
    if (q && !favScope() && favSearch === 'done' && favFound.length) el('div', 'hint', content, tr('For esports teams, pick the game on the left.'));
    if (st.fpos >= 0) st.fpos = favCells.length ? Math.min(st.fpos, favCells.length - 1) : favChosenAt();
    if (st.fpos === -2 && !content.querySelector('.retry')) st.fpos = favChosenAt();
    favScroll = 0;
    focusFavs();
  }

  function favGhosts(content) {
    var ghosts = el('div', 'cells', content);
    for (var g = 0; g < 4; g++) el('div', 'fcard ghost', ghosts).style.opacity = String([1, 0.75, 0.5, 0.3][g]);
  }

  /** The cell at a row and column (the row's last when it's shorter). -1: none there. */
  function favAt(r, c) {
    var row = favRows[r];
    return r < 0 || !row ? -1 : row[Math.min(c, row.length - 1)];
  }

  function favRC(i) {
    for (var r = 0; r < favRows.length; r++) { var c = favRows[r].indexOf(i); if (c >= 0) return [r, c]; }
    return [0, 0];
  }

  /** The focus, and the tree and the grid scrolled so it shows (the grid by whole rows). */
  function focusFavs() {
    var page = $('favpage'), on = st.zone === Z.FAVS;
    setClass(page.querySelector('.search'), 'focus', on && st.fpos === -1);
    setClass(page.querySelector('.retry'), 'focus', on && st.fpos === -2);
    var nodes = page.querySelectorAll('.tree .node'), cells = page.querySelectorAll('.fcard');
    for (var k = 0; k < nodes.length; k++) setClass(nodes[k], 'focus', on && st.fpos === -100 - k);
    for (var i = 0; i < cells.length; i++) setClass(cells[i], 'focus', on && st.fpos === i);
    updateKeys();
    var tree = page.querySelector('.tree');
    if (tree) snapScroll(tree, st.fpos <= -100 ? nodes[-100 - st.fpos] : null, favTreeScroll);
    var cell = cells[st.fpos], content = page.querySelector('.content');
    if (!content) return;
    if (!cell) { content.style.webkitTransform = content.style.transform = 'translateY(' + (-favScroll) + 'px)'; return; }   // favScroll is 0 after a new grid
    var top = cell.offsetTop, view = 818;
    if (favRC(st.fpos)[0] === 0) favScroll = 0;   // the first row: its title shows too
    else if (top - 60 < favScroll) favScroll = top - 60;
    else if (top + 188 > favScroll + view) favScroll = top + 188 - view;
    content.style.webkitTransform = content.style.transform = 'translateY(' + (-favScroll) + 'px)';
  }

  /** The tree (-100...) on the left, the teams (0...) on the right, the search (-1) on top, Try again (-2) in an error. */
  function moveFavs(dx, dy) {
    var n = favCells.length, count = favNodesNow.length;
    if (st.fpos === -1) {   // the search
      if (dy > 0) st.fpos = n ? 0 : favChosenAt();
      else if (dx < 0) st.fpos = favChosenAt();
    } else if (st.fpos === -2) {   // Try again
      if (dx < 0) st.fpos = favChosenAt(); else if (dy < 0) st.fpos = -1;
    } else if (st.fpos <= -100) {   // the tree
      var k = -100 - st.fpos;
      if (dy) { if (dy < 0 && k === 0) st.fpos = -1; else st.fpos = -100 - Math.max(0, Math.min(count - 1, k + dy)); }
      else if (dx > 0) st.fpos = n ? 0 : $('favpage').querySelector('.retry') ? -2 : -1;
    } else {
      var rc = favRC(st.fpos);
      if (dx) { if (dx < 0 && rc[1] === 0) st.fpos = favChosenAt(); else { var to = favAt(rc[0], rc[1] + dx); if (to >= 0) st.fpos = to; } }
      else if (dy) { var r = rc[0] + dy; if (r < 0) st.fpos = -1; else { var at = favAt(r, rc[1]); if (at >= 0) st.fpos = at; } }
    }
    focusFavs();
  }

  /** OK on a tree row: a sport or a region opens (or closes) and is chosen; eSports opens or closes; your favorites,
   *  a league or an esport is chosen. The search follows the new scope. */
  function chooseFav(n) {
    var before = treeTops('favpage'), scope = favScope();
    if (n.t === 'section') favEsports(!favTree.esports);
    else {
      favChosen = n;
      if (n.t === 'sport' && !n.leaf) {   // a sport with no league left (none has a table) only shows your favorites
        favTree.region = '';
        favTree.kind = favTree.kind === n.kind ? '' : n.kind;
        if (favTree.kind && (!leagueLists[n.kind] || leagueState['list:' + n.kind] === 'error')) {
          loadList(n.kind, function () { if (st.zone === Z.FAVS) renderFavs(treeTops('favpage')); });
        }
      } else if (n.t === 'region') favTree.region = favTree.region === n.region ? '' : n.region;
      else if (n.t === 'league') loadLeagueTeams(n);
      else if (n.t === 'game') favTree.kind = favTree.region = '';   // as on the games page: one sport open at a time
    }
    if (favScope() !== scope) { favSearch = ''; favFound = []; }   // the old scope's results never show under the new one
    renderFavs(before);
    if (favQuery.trim() && favScope() !== scope) favType();
  }

  /** OK: on the tree, its row; on the search, the TV's keyboard; Try again; on a team, its star flips where it is (the
   *  team moves between the groups the next time the page is drawn, so the focus doesn't jump). */
  function activateFavs() {
    if (st.fpos === -1) { openField('favpage'); return; }
    if (st.fpos === -2) { loadLeagueTeams(favChosen, true); st.fpos = favChosenAt(); renderFavs(); return; }
    if (st.fpos <= -100) { var node = favNodesNow[-100 - st.fpos]; if (node) chooseFav(node); return; }
    var t = favCells[st.fpos], cell = $('favpage').querySelectorAll('.fcard')[st.fpos];
    if (!t || !cell) return;
    var had = favOf(t), on = !had;
    if (had) Prefs.setFav(had.kind, had.name, false); else Prefs.setFav(t.kind, t.name, true, t.logo, t.id, t.logoL, {sport: t.sport, league: t.league});
    cell.querySelector('.star').setAttribute('class', 'star' + (on ? ' on' : ''));   // an svg: no className to set
    updateKeys();
    Data.leaguesChanged();   // a favorite with an ESPN id brings its own games
    renderSports();
  }

  /** Back: eSports open closes, the focus on its title; else back to Home Settings, on its Favorite teams row. */
  function backFavs() {
    if (!favTree.esports) { closeFavs(); return; }
    var before = treeTops('favpage'), scope = favScope();
    favEsports(false);
    st.fpos = -100 - favNodeAt('sect:esports');
    if (favScope() !== scope) { favSearch = ''; favFound = []; }
    renderFavs(before);
    if (favQuery.trim() && favScope() !== scope) favType();
  }

  /** eSports opens or closes; closed with an esport chosen, your favorites are chosen (no row would show it). */
  function favEsports(open) {
    favTree.esports = open;
    if (!open && favChosen.t === 'game') favChosen = {t: 'mine', key: 'mine'};
  }

  function openFavs() {
    setClass($('settings'), 'open', false);
    st.zone = Z.FAVS;
    favTree = {kind: '', region: '', esports: false};
    favChosen = {t: 'mine', key: 'mine'};
    favTreeScroll = {off: 0, shown: 0};
    favQuery = '';
    favSearch = '';
    clearTimeout(favTimer);
    var f = fieldOf('favpage');
    if (f) f.value = '';
    st.fpos = 0;
    renderFavs();
    if (!favCells.length) st.fpos = -100;
    setClass($('favpage'), 'open', true);
    updateFocus();
    focusFavs();
  }

  /** Back: to Home Settings, on its Favorite teams row. */
  function closeFavs() {
    closeField('favpage');
    setClass($('favpage'), 'open', false);
    settingsReturn('favs');
  }

  function openGamesPage() {
    st.zone = Z.GAMES;
    st.grow = -5;
    st.gtree = 0;
    st.gfirst = 0;
    st.gdrop = -1;
    st.gact = -1;
    st.ginfo = -1;
    gameMenu = null;
    renderGamesPage();
    setClass($('gamespage'), 'open', true);
    setClass($('sports'), 'under', true);   // the rolling names wait under the page
    updateFocus();
  }

  function closeGamesPage() {
    closeField('gamespage');
    clearInterval(waitTimer);
    setClass($('gamespage'), 'open', false);
    setClass($('sports'), 'under', false);
    st.zone = Z.SPORTS;
    updateFocus();
  }

  /** OK: the first-run choice; a tree node; a game (its menu); the days' dropdown; the star; the search; Try again. */
  function activateGamesPage() {
    if (Prefs.sportsLoad() === null) { chooseLoad(st.gfirst ? 'all' : 'demand'); return; }
    if (st.gact >= 0) { runGameAction(); return; }
    if (st.ginfo >= 0) { openKey('hl'); return; }
    if (st.grow === -4) { st.ginfo = 0; renderGamesPage(); return; }
    if (st.grow >= 0) { openGameMenu(); return; }
    if (st.gdrop >= 0) { st.gday = st.gdrop; st.grow = -3; st.gdrop = -1; renderGamesPage(); return; }
    if (st.grow === -5) { var n = focusable(treeNodes())[st.gtree]; if (n) chooseNode(n); return; }
    if (st.grow === -6) { loadNode(chosen, true); renderGamesPage(); return; }
    if (st.grow === -3) { st.gdrop = st.gday; renderGamesPage(); return; }
    if (st.grow === -2) { Prefs.set('favOnlyPage', !Prefs.favOnly('Page')); renderGamesPage(); return; }
    if (st.grow === -1) openField('gamespage');
  }

  /** The tree (-5) on the left, the games (0...) on the right, the ? (-4), the day (-3), the star (-2) and the search
   *  (-1) on top, Try again (-6) in an error. */
  function moveGamesPage(dx, dy) {
    if (Prefs.sportsLoad() === null) { if (dx) st.gfirst = dx > 0 ? 1 : 0; focusGames(); return; }
    if (st.gact >= 0) { if (dy) st.gact = Math.max(0, Math.min(gameMenu.items.length - 1, st.gact + dy)); focusGames(); return; }
    if (st.ginfo >= 0) return;   // one thing to choose
    if (st.gdrop >= 0) { if (dy) st.gdrop = Math.max(0, Math.min(gamesPageDays().length - 1, st.gdrop + dy)); focusGames(); return; }
    var page = $('gamespage'), n = page.querySelectorAll('.rows .row').length, nodes = focusable(treeNodes());
    if (st.grow === -5) {
      if (dy) { if (dy < 0 && st.gtree === 0) st.grow = -3; else st.gtree = Math.max(0, Math.min(nodes.length - 1, st.gtree + dy)); }
      else if (dx > 0) st.grow = n ? 0 : page.querySelector('.retry') ? -6 : -4;   // nothing to show: up to the ?
    } else if (st.grow === -6) {
      if (dx < 0) st.grow = -5;
    } else if (st.grow < 0) {
      if (dx < 0 && st.grow === -4) st.grow = -5;
      else if (dx) st.grow = Math.max(-4, Math.min(-1, st.grow + dx));
      else if (dy > 0) st.grow = n ? 0 : -5;
    } else if (dx < 0) {   // back to the chosen node
      st.grow = -5;
      for (var i = 0; i < nodes.length; i++) if (nodes[i].key === chosen.key) st.gtree = i;
    } else if (dy) st.grow = dy < 0 && st.grow === 0 ? -3 : Math.max(0, Math.min(n - 1, st.grow + dy));
    focusGames();
  }

  /** A team in a game row: its logo, its name, and a star when it's a favorite. */
  function sportsTeam(box, name, id, logo, fav, light) {
    var t = el('span', 'team', box);
    teamLogo(t, id, logo, light);
    el('span', 'name', t, name);
    if (fav) star(t, true);
  }

  /** id: ESPN's team (its square logo, resized by ESPN to 96 px; the original is 500); logo: Liquipedia's, for esports.
   *  Liquipedia's team thumbs are 100 px wide (a wordmark is then 32 px tall): ask for 200, and the given one if that
   *  size is missing. home.css keeps each logo's own shape, as tall as the text, never wider than a slot.
   *  light: Liquipedia's logo for light backgrounds (a dark one has white wordmarks), used in the light mode. */
  function teamLogo(box, id, logo, light) {
    var big = function (u) { return u && u.replace(/\/\d+px-([^\/]+)$/, '/200px-$1'); };
    var tries = id ? ['https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/' + id + '.png&w=96&h=96']
        : (Prefs.light() && light ? [big(light), light] : []).concat([big(logo), logo]).filter(function (u) { return u; });
    if (!tries.length) return null;
    var img = el('img', id ? 'sq' : '', box), at = 0;   // sq: ESPN's are square, so home.css keeps their room
    img.onerror = function () {   // the next size or version; none left: no logo
      if (++at < tries.length) img.src = Data.wikiImage(tries[at]);
      else if (img.parentNode) {   // none: no logo, or the box's 3-letter tile (data-mono) when it has one
        var box = img.parentNode, mono = box.getAttribute('data-mono');
        box.removeChild(img);
        if (mono) el('span', 'mono', box, mono);
      }
    };
    img.src = Data.wikiImage(tries[0]);
    return img;
  }

  /** A championship's or a game's logo in the light mode: ESPN's for light backgrounds, Liquipedia's lightmode file,
   *  the dark one if that's missing. */
  function themedLogo(img, url, fail) {
    var light = Prefs.light() ? url.replace('/500-dark/', '/500/').replace('_darkmode.', '_lightmode.') : url, again = light !== url;
    img.onerror = function () {   // the dark one, then fail() (none: the broken image stays)
      if (again) { again = false; img.src = Data.wikiImage(url); } else { img.onerror = null; if (fail) fail(); }
    };
    img.src = Data.wikiImage(light);
    return img;
  }

  /** Only the favorites' games, from every game known (for the card and the page's star filter): a game of a favorite
   *  counts in other tournaments too. */
  function favGames() {
    return Data.allGames().filter(function (g) { return g.b && (Prefs.isFav(g.kind, g.a) || Prefs.isFav(g.kind, g.b)); });
  }

  /** The star filter's button (the games card, the games page): on, the star is filled. */
  function favButton(box, on, zone, index) {
    var b = el('div', 'favbtn' + (on ? ' on' : ''), box);
    b.setAttribute('aria-label', tr('Only favorites'));
    star(b, on);
    hover(b, zone, index);
    return b;
  }

  /** No favorite plays soon: say so, and where to star teams. */
  function noFavGames(box) {
    var e = el('div', 'nofav', box);
    el('div', 'big', e, tr('No games of your teams'));
    el('div', '', e, tr('in the next 3 weeks.'));
    el('div', 'tip', e, tr('Star teams on the favorites page.'));
  }

  /** A line too long for its box: its names shorten, the longest first, a letter at a time, down to 6 and an ellipsis,
   *  so they stay alike and what follows a name (a favorite's star) still shows. Past that, the CSS ellipsis.
   *  ponytail: a layout per letter; fine for the few lines that overflow. */
  function squeeze(line, names) {
    // Where the content really ends (scrollWidth never says less than the box, and rounds): its last piece's right edge,
    // against the box's inner right edge, with 1 px spare.
    var cs = getComputedStyle(line), range = document.createRange(), full = [], i, n;
    var limit = line.getBoundingClientRect().right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) - 1;
    var over = function () { range.selectNodeContents(line); return range.getBoundingClientRect().right > limit; };
    for (i = 0; i < names.length; i++) full.push(names[i].textContent);
    while (over()) {
      for (n = -1, i = 0; i < full.length; i++) if (full[i].length > 6 && (n < 0 || full[i].length > full[n].length)) n = i;
      if (n < 0) return;
      full[n] = full[n].slice(0, -1);
      names[n].textContent = full[n].replace(/\s+$/, '') + '…';
    }
  }

  /** Both teams' names give way alike, so neither is cut to a stub and a favorite's star after them stays. Again as
   *  each logo arrives: a logo still loading takes no room yet. */
  function fitTeams(row) {
    var teams = row.querySelector('.teams'), names = teams ? teams.querySelectorAll('.name') : [];
    if (!teams) return;
    if (row.className === 'game') { if (!hasClass($('sports'), 'narrow')) rollTeams(row); }   // the home card: long names roll instead (narrow: "…")
    else if (names.length < 2) return;   // a race: its name, the CSS ellipsis
    else squeeze(teams, names);
    var imgs = teams.querySelectorAll('img');
    // A logo still loading takes no room yet: fitted again when it comes, unless its room is kept (sq)
    for (var i = 0; i < imgs.length; i++) if (!imgs[i].complete && imgs[i].className !== 'sq') imgs[i].addEventListener('load', function () { refitLater(row); });
  }

  /** The home card's games: a name too long for its room rolls inside it (to its end, a pause, back to its start), its
   *  logo always shown, instead of a "…". Only the names that don't fit move: a layer each, moved by the GPU. */
  function rollTeams(row) {
    var teams = row.querySelector('.teams'), names = teams ? teams.querySelectorAll('.name') : [], i, w = [], total = 0;
    for (i = 0; i < names.length; i++) {   // as they were, to measure
      var was = names[i].querySelector('span');
      if (was) { names[i].textContent = was.textContent; names[i].className = 'name'; names[i].style.width = ''; }
    }
    if (!names.length) return;
    var cs = getComputedStyle(teams), range = document.createRange();
    range.selectNodeContents(teams);
    var over = range.getBoundingClientRect().right - (teams.getBoundingClientRect().right - parseFloat(cs.paddingRight)) + 1;
    if (over <= 1) return;
    for (i = 0; i < names.length; i++) { w.push(names[i].getBoundingClientRect().width); total += w[i]; }
    var room = Math.max(40, total - over), share = [room];
    if (names.length === 2) {   // half each, or the short one's own and the rest to the other
      var half = room / 2;
      share = w[0] <= half ? [w[0], room - w[0]] : w[1] <= half ? [room - w[1], w[1]] : [half, half];
    }
    for (i = 0; i < names.length; i++) {
      if (w[i] <= share[i] + 0.5) continue;
      var text = names[i].textContent, inner;
      names[i].textContent = '';
      names[i].className = 'name roll';
      names[i].style.width = Math.floor(share[i]) + 'px';
      inner = el('span', '', names[i], text);
      inner.style.webkitAnimation = inner.style.animation = rollAnimation(w[i] - Math.floor(share[i]));
    }
  }

  /** The keyframes for a roll of d px (one rule per distance, made once): 40 px a second, 1.5 s still at each end. */
  var rolls = {}, rollSheet = null;
  function rollAnimation(d) {
    d = Math.ceil(d);
    var name = 'roll' + d, t = d / 40 + 3;
    if (!rolls[name]) {
      var a = (150 / t).toFixed(1), b = (100 - 150 / t).toFixed(1), x = 'translateX(-' + d + 'px)';
      rollSheet = rollSheet || el('style', '', document.head);
      rollSheet.appendChild(document.createTextNode('@-webkit-keyframes ' + name + ' { 0%, ' + a + '% { -webkit-transform: none; } ' +
        b + '%, 100% { -webkit-transform: ' + x + '; } } @keyframes ' + name + ' { 0%, ' + a + '% { transform: none; } ' + b +
        '%, 100% { transform: ' + x + '; } }'));
      rolls[name] = true;
    }
    return name + ' ' + t.toFixed(1) + 's linear infinite';
  }

  /** The rows whose logos came in, fitted again together a moment later: a layout each would stall a slide. */
  var refitRows = [], refitTimer = 0;
  function refitLater(row) {
    if (refitRows.indexOf(row) < 0) refitRows.push(row);
    if (!refitTimer) refitTimer = setTimeout(function () {
      var rows = refitRows;
      refitRows = [];
      refitTimer = 0;
      rows.forEach(function (r) { if (r.parentNode) fitTeams(r); });
    }, 150);
  }

  // MARK: - Shelf

  var shelfFirst = 0, tileStep = 0, tileLeft = 0, shelfShown = SHELF_VISIBLE;

  function renderShelf() {
    var gap = 20, pad = 36;
    // The line stands outside the shelf's glass (pad), so the glass and its left arrow never cover it: in the middle
    // between the recent app and the first app (38 px each side).
    var wide = recent ? 1.75 : 0, line = recent ? 2 * gap + 2 + pad : 0;
    var tw = Math.min(126 * 16 / 9, 1.15 * (1760 - 9 * 28 - (recent ? 58 + pad : 0)) / (SHELF_VISIBLE + wide)), th = tw * 9 / 16;
    var n = shelfShown = Math.max(1, Math.min(shelf.length, Math.floor((1760 - line - wide * tw + gap) / (tw + gap))));
    var width = n * tw + Math.max(0, n - 1) * gap, left = (1920 - width - wide * tw - line) / 2;
    var r = $('recent'), sep = $('shelfsep'), y = (854 + 126 - th) + 'px';
    r.style.left = left + 'px';
    r.style.top = sep.style.top = y;
    r.style.width = wide * tw + 'px';
    r.style.height = sep.style.height = th + 'px';
    sep.style.left = (left + wide * tw + (line - 2) / 2) + 'px';
    left += wide * tw + line;
    var platter = $('platter');
    platter.style.display = n ? '' : 'none';
    platter.style.left = (left - pad) + 'px';
    platter.style.width = (width + 2 * pad) + 'px';
    platter.style.top = (814 + 126 - th) + 'px';
    platter.style.height = (th + 2 * pad) + 'px';
    var tiles = $('tiles');
    tiles.innerHTML = '';
    tileStep = tw + gap;
    tileLeft = left;
    shelfFirst = Math.max(0, Math.min(shelfFirst, shelf.length - n));
    for (var i = 0; i < shelf.length; i++) {
      var t = el('div', 'tile', tiles);
      t.style.top = (854 + 126 - th) + 'px';
      t.style.width = tw + 'px';
      t.style.height = th + 'px';
      face(shelf[i], t, wordFit(shelf[i].title, tw, 30));
      hover(t, Z.SHELF, i);
    }
    // More apps than fit: a small arrow inside the glass's edge on each side that has more, where no tile reaches
    // even focused (inside the screen's safe area).
    platter.innerHTML = '';
    for (var a = 0; a < 2; a++) {
      var arrow = sym('chevron_right', platter);
      arrow.className += a ? ' more' : ' more back';
      arrow.style.left = (a ? width + 2 * pad - 14 : 14) - 8.5 + 'px';
      arrow.style.top = (pad + th / 2 - 8.5) + 'px';
    }
    st.shelf = Math.min(st.shelf, Math.max(0, shelf.length - 1));
    placeTiles();
  }

  /** The row slides (a transform on #tiles, which old TVs animate), and the apps it takes past the glass fade out. */
  function placeTiles() {
    var row = $('tiles'), tiles = row.children, n = Math.min(shelf.length, shelfShown);
    for (var i = 0; i < shelf.length; i++) {
      var shown = i >= shelfFirst && i < shelfFirst + n;
      tiles[i].style.left = (tileLeft + i * tileStep) + 'px';
      tiles[i].style.opacity = shown ? '' : '0';
      tiles[i].style.pointerEvents = shown ? '' : 'none';
    }
    row.style.webkitTransform = row.style.transform = 'translateX(' + (-shelfFirst * tileStep) + 'px)';
    var arrows = $('platter').children;
    arrows[0].style.visibility = shelfFirst > 0 ? '' : 'hidden';
    arrows[1].style.visibility = shelfFirst + n < shelf.length ? '' : 'hidden';
  }

  /** Scrolls the shelf, one app at a time, so the focused app is shown. */
  function revealShelf() {
    var n = Math.min(shelf.length, shelfShown);
    var first = Math.max(0, Math.min(Math.max(shelfFirst, st.shelf - n + 1), Math.min(st.shelf, shelf.length - n)));
    if (first === shelfFirst || !shelf.length) return;
    shelfFirst = first;
    placeTiles();
  }

  // MARK: - Drawer

  var drawerItems = [], drawerInputs = 0;

  function renderDrawer() {
    var d = $('drawer');
    d.innerHTML = '';
    drawerItems = [];
    for (var i = 0; i < inputs.length; i++) {
      var x = inputs[i];
      drawerItems.push({label: x.label || tr('Live TV'), symbol: x.symbol, off: !x.connected, run: launcher(x.id, x.label)});
    }
    drawerInputs = drawerItems.length;
    drawerItems.push({label: tr('All Apps'), symbol: 'apps', run: openApps});
    drawerItems.push({label: tr('Home Settings'), symbol: 'settings', run: openSettings});
    drawerItems.push({label: tr('TV Settings'), symbol: 'tv_settings', run: tvSettings});
    var n = drawerItems.length, gap = 18, groupGap = 56, groups = drawerInputs > 0 && drawerInputs < n ? 2 : 1;
    var tw = Math.min(230, (1760 - Math.max(0, n - groups) * gap - (groups - 1) * groupGap) / Math.max(1, n));
    var xPos = 80;
    for (var k = 0; k < n; k++) {
      if (k === drawerInputs && k > 0) {
        xPos += groupGap - gap;
        el('div', 'row-title', d, tr('Shortcuts')).style.left = (xPos + 4) + 'px';
      }
      if (k === 0 && drawerInputs) el('div', 'row-title', d, tr('Inputs')).style.left = '84px';
      var item = drawerItems[k], key = el('div', 'key glass' + (item.off ? ' off' : ''), d);
      key.style.left = xPos + 'px';
      key.style.width = tw + 'px';
      sym(item.symbol, key);
      if (item.off) el('div', 'nosig', key, tr('No signal'));
      el('div', 'label', key, item.label);
      hover(key, Z.DRAWER, k);
      xPos += tw + gap;
    }
    renderPanels();
    updateFocus();
  }

  function renderPanels() {
    var d = $('drawer');
    var old = d.querySelectorAll('.panel');
    for (var o = 0; o < old.length; o++) d.removeChild(old[o]);
    var wx = Prefs.weather(), coins = Data.activeCoins(), qt = coins.length > 0;
    var split = 80 + 1760 * 0.585;
    if (wx) {
      var w = el('div', 'panel glass', d);
      w.id = 'weather';
      w.style.left = '80px';
      w.style.width = ((qt ? split - 16 : 1840) - 80) + 'px';
      renderWeather(w);
    }
    if (qt) {
      var q = el('div', 'panel glass', d);
      q.id = 'prices';
      var left = wx ? split + 16 : 80;
      q.style.left = left + 'px';
      q.style.width = (1840 - left) + 'px';
      renderPrices(q, coins);
    }
    renderSystem(el('div', 'panel glass', d));
  }

  // MARK: - The TV's CPU and RAM, read by the Home helper: asked every 2 s, only while the drawer is open

  var sysNow = null, sysTimer = 0, sysAsking = false;

  function watchSystem(on) {
    if (on === !!sysTimer) return;
    clearInterval(sysTimer);
    sysTimer = on ? setInterval(askSystem, 2000) : 0;
    if (on) askSystem();
  }

  function askSystem() {
    if (sysAsking || document.hidden) return;
    sysAsking = true;
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      sysAsking = false;
      try { sysNow = x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { sysNow = null; }
      showSystem();
    };
    x.timeout = 3000;
    try { x.open('GET', HELPER + '/api/sys'); x.send(); } catch (e) { sysAsking = false; }
  }

  // Three gauges, 3/4 of a circle open at the bottom: built once, then only the fill and the texts change.
  var ARC = 296.9, RING = 395.8, gauges = [];   // 3/4 and all of a circle of r 63

  function renderSystem(card) {
    card.id = 'system';
    el('div', 'head', card, tr('System'));
    gauges = ['CPU', 'RAM', tr('Storage')].map(function (name) { return gauge(card, name); });
    showSystem();
  }

  function gauge(card, name) {
    var m = el('div', 'meter', card), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '140');
    svg.setAttribute('height', '140');
    function circle(cls) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('class', cls);
      c.setAttribute('cx', '70');
      c.setAttribute('cy', '70');
      c.setAttribute('r', '63');
      c.setAttribute('transform', 'rotate(135 70 70)');
      return svg.appendChild(c);
    }
    circle('track').setAttribute('stroke-dasharray', ARC + ' ' + RING);
    var g = {fill: circle('fill')};
    m.appendChild(svg);
    g.pct = el('div', 'pct', m);
    var text = el('div', 'text', m);
    el('div', 'name', text, name);
    g.note = el('div', 'note', text);
    return g;
  }

  function showSystem() {
    var s = sysNow, used = function (u) { return u && u.total ? Math.round(100 * u.used / u.total) : null; };
    var both = function (u) { return u ? Data.gb(u.used) + ' / ' + Data.gb(u.total) : ''; };
    if (!gauges.length) return;
    setGauge(gauges[0], s && s.cpu, s ? trf('{n} cores', {n: s.cores}) : '');
    setGauge(gauges[1], used(s && s.ram), both(s && s.ram));
    setGauge(gauges[2], used(s && s.disk), both(s && s.disk));
  }

  function setGauge(g, pct, note) {
    var none = pct == null, high = pct >= 85;
    g.fill.setAttribute('stroke-dasharray', (none ? 0 : (ARC * pct / 100).toFixed(1)) + ' ' + RING);
    g.fill.setAttribute('class', 'fill' + (none ? ' none' : high ? ' high' : ''));   // a round cap at 0 draws a dot
    g.pct.className = 'pct' + (high ? ' high' : '');
    g.pct.textContent = none ? '-' : pct + '%';
    g.note.textContent = note;
  }

  function renderWeather(card) {
    el('div', 'head', card, Data.city || tr('Weather'));
    var w = Data.weather;
    if (!w && Date.now() - STARTED < 20000) { skeleton(card, true); return; }   // still loading
    if (!w) {
      el('div', 'cond', card, tr('No weather data right now.')).style.top = '96px';
      return;
    }
    var now = el('div', 'now', card);
    sym(Data.symbol(w.code, w.isDay), now);
    el('span', 'temp', now, Data.degrees(w.temp));
    el('div', 'cond', card, Data.condition(w.code, w.isDay));
    el('div', 'range', card, trf('H:{max}', {max: Data.degrees(w.max)}) + '   ' + trf('L:{min}', {min: Data.degrees(w.min)}));
    el('div', 'split', card);
    // Home Settings → Forecast: the next 6 hours or the next 5 days (the hours until a forecast has days).
    var days = Prefs.forecast() === 'days' && w.days && w.days.length > 0, list = days ? w.days : w.hours, n = days ? 5 : 6;
    var hours = el('div', 'hours', card), width = parseFloat(card.style.width) - 30 - 422, hw = width / n;
    for (var i = 0; list && i < list.length && i < n; i++) {
      var h = el('div', 'hour', hours), x = list[i];
      h.style.left = (hw * i) + 'px';
      h.style.width = hw + 'px';
      el('div', 't', h, days ? Data.weekday(x.at) : Data.hour(x.at));
      sym(Data.symbol(x.code, days || x.day), h);
      var t = el('div', 'd', h, Data.degrees(days ? x.max : x.temp));
      if (days) el('span', 'low', t, Data.degrees(x.min));
    }
    var sun = el('div', 'sun', card);
    if (w.sunrise) { var a = el('span', '', sun); sym('sunrise', a); a.appendChild(document.createTextNode(trf('Sunrise {time}', {time: Data.time(w.sunrise)}))); }
    if (w.sunset) { var b = el('span', '', sun); sym('sunset', b); b.appendChild(document.createTextNode(trf('Sunset {time}', {time: Data.time(w.sunset)}))); }
  }

  function renderPrices(card, coins) {
    el('div', 'head', card, tr('Crypto'));
    var stale = Data.staleness(Data.pricesAt, 5 * 60000);
    el('div', 'side', card, stale ? trf('quotes|{ago}', {ago: stale}) : tr('24h change'));
    for (var j = 0; j < coins.length; j++) {
      var i = coins[j], row = el('div', 'coin', card);
      row.style.top = (86 + 52 * j) + 'px';
      coin(i, row);
      el('span', 'n', row, Data.coinName(i));
      el('span', 'p', row, Data.money(Data.prices[i]));
      var ch = Data.changes[i];
      if (!isNaN(ch)) el('span', 'c ' + (ch >= 0 ? 'up' : 'down'), row, Data.change(ch));
    }
  }

  function openDrawer() {
    if (!drawerItems.length) return;
    var tiles = $('tiles').children;
    st.zone = Z.DRAWER;
    st.drawer = Math.min(drawerItems.length - 1, nearest(document.querySelectorAll('#drawer .key'), centerX(tiles[st.shelf])));
    updateFocus();
  }

  function closeDrawer() {
    var keys = document.querySelectorAll('#drawer .key');
    st.zone = Z.SHELF;
    if (shelf.length) st.shelf = nearest($('tiles').children, centerX(keys[st.drawer]));
    updateFocus();
  }

  // MARK: - All Apps

  function renderApps() {
    var sheet = $('apps');
    sheet.firstChild.textContent = tr('All Apps');
    var grid = sheet.lastChild;
    grid.innerHTML = '';
    for (var i = 0; i < others.length; i++) {
      var r = Math.floor(i / 5), c = i % 5, cell = el('div', 'cell', grid);
      cell.style.left = (130 + c * 340) + 'px';
      cell.style.top = (196 + r * 239) + 'px';
      face(others[i], el('div', 'face', cell), wordFit(others[i].title, 300, 34));
      el('div', 'label', cell, others[i].title);
      hover(cell, Z.APPS, i);
    }
  }

  function openApps() {
    renderApps();
    st.zone = Z.APPS;
    st.grid = 0;
    setClass($('apps'), 'open', true);
    fitLogos($('apps'));
    updateFocus();
  }

  function closeSheets() {
    if (st.zone === Z.GALLERY) closeGallery();   // its timers stop and it leaves the screen
    setClass($('apps'), 'open', false);
    setClass($('settings'), 'open', false);
    setClass($('shelfedit'), 'open', false);
    setClass($('langpick'), 'open', false);
    setClass($('about'), 'open', false);
    setClass($('photopick'), 'open', false);
    setClass($('sportspick'), 'open', false);
    setClass($('gamespage'), 'open', false);
    setClass($('filmsheet'), 'open', false);
    closeField('lbfriends');
    setClass($('lbfriends'), 'open', false);
    setClass($('sports'), 'under', false);
    closeField('favpage');
    setClass($('favpage'), 'open', false);
    photosGen++;   // stops the Photos sheet's polling
    clearTimeout(photosTimer);
    closeField('citypick');
    closeField('keypick');
    setClass($('citypick'), 'open', false);
    setClass($('keypick'), 'open', false);
    keySeq++;   // a check or search still in flight is dropped, and the next Save works
    citySeq++;
    clearTimeout(keyTimer);
    clearTimeout(cityTimer);
    keyChecking = keyAsking = false;
    st.zone = Z.SHELF;
    updateFocus();
  }

  // MARK: - Home Settings

  /** Home Settings' sections, on the left: each one's rows show on the right (a preview while the focus is on the
   *  left; OK or right goes into them). */
  var SETTINGS_SECTIONS = [{key: 'general', sym: 'settings'}, {key: 'display', sym: 'tv'}, {key: 'sections', sym: 'sections'},
    {key: 'tv', sym: 'tv_settings'}];

  function sectionName(key) {
    return {general: tr('section|General'), display: tr('section|Display'), sections: tr('Sections'), tv: tr('section|TV')}[key];
  }

  /** The rows of a section (in Seções, its buttons, or the rows of the one open: st.sub). The rows that only matter while
   *  a switch is on carry its name (kid) and are left out while it's off. */
  function settingRows(sect) {
    var unit = Prefs.temperature(), rows = [], i;
    if (sect === 'general') {
      var auto = tr('Automatic'), picked = pickedLanguage();
      return [
        {label: tr('Language'), value: picked === 'auto' ? auto : I18N.languageName(picked), opens: true,
          language: true, step: function (d) { if (d >= 0) openLanguages(); }},
        {label: tr('Mode'), value: Prefs.light() ? tr('mode|Light') : tr('mode|Dark'),
          step: function () { Prefs.set('theme', Prefs.light() ? 'dark' : 'light'); applyTheme(); }}
      ];
    }
    if (sect === 'display') {
      rows = [
        {label: tr('Dim'), value: dimName(),
          step: function (d) { cycle('dim', ['off', 'low', 'medium', 'high', 'auto'], Prefs.dim(), d); applyDim(); }},
        {label: tr('Screensaver'), value: saverMode() === 'off' ? tr('Off') : saverMode() === 'clock' ? tr('Clock') : tr('Photos'),
          opensKids: 'saver', step: function (d) {
            var was = saverMode();
            cycle('saver', ['off', 'photos', 'clock'], was, d);
            if ((was === 'off') !== (saverMode() === 'off')) settingsAnim = {kids: 'saver', on: saverMode() !== 'off', count: 1};
          }}
      ];
      if (saverMode() !== 'off') {
        rows.push({kid: 'saver', label: tr('saver|Wait'), value: trf('{n} min', {n: Prefs.saverAfter()}),
          step: function (d) { cycle('saverAfter', [5, 10, 15, 30], Prefs.saverAfter(), d); }});
      }
      return rows;
    }
    if (sect === 'tv') {
      return [
        {label: tr('About this TV'), value: '›', about: true, step: function (d) { if (d >= 0) openAbout(); }},
        {label: tr('TV Settings'), value: '›', step: function (d) { if (d >= 0) tvSettings(); }}
      ];
    }
    if (st.sub === 'games') {
      return [
        {label: tr('Choose championships'), value: '›', games: true, step: function (d) { if (d >= 0) openGames(); }},
        {label: tr('Favorite teams'), value: String(Prefs.favTeams().length), opens: true, favs: true, step: function (d) { if (d >= 0) openFavs(); }},
        {label: tr('Load games'), value: Prefs.sportsLoad() === 'all' ? tr('load|Everything') : tr('load|On demand'),
          step: function (d) { cycle('sportsLoad', ['demand', 'all'], Prefs.sportsLoad() || 'demand', d); Data.leaguesChanged(); }}
      ];
    }
    if (st.sub === 'films') {
      return [
        {label: tr('TMDB key'), value: Data.hasKey() ? tr('keystate|Saved') : tr('keystate|Add'), opens: true, tmdb: true,
          step: function (d) { if (d >= 0) openKey('tmdb'); }},
        {label: tr('Notes (MDBList key)'), value: Data.hasMdbKey() ? tr('keystate|Saved') : tr('keystate|Add'), opens: true, mdb: true,
          step: function (d) { if (d >= 0) openKey('mdb'); }},
        {label: tr('Letterboxd friends'), value: String(Prefs.lbFriends().length), opens: true, friends: true,
          step: function (d) { if (d >= 0) openFriends(); }}
      ];
    }
    if (st.sub === 'layout') {
      var kinds = panelKinds(), two = kinds.length === 2, pct = Prefs.split();
      rows = [{label: tr('Panels'), value: two ? tr('panels|Two') : tr('panels|One'),
        step: function (d) { cycle('panels', [1, 2], Prefs.panels(), d); Prefs.set('panelL', kinds[0]); layoutPanels(); }}];
      if (two) rows.push({label: tr('Proportion'), value: pct + ' / ' + (100 - pct),
        step: function (d) { cycle('split', [30, 40, 50, 60, 70], pct, d); layoutPanels(); }});
      kinds.forEach(function (k, side) {
        rows.push({label: !two ? tr('Panel') : side ? tr('Right panel') : tr('Left panel'), value: panelName(k),
          step: function (d) {
            var all = Object.keys(PANELS).filter(function (x) { return !two || x !== kinds[1 - side]; });   // never both sides the same
            cycle(side ? 'panelR' : 'panelL', all, k, d);
            if (two) Prefs.set(side ? 'panelL' : 'panelR', kinds[1 - side]);
            layoutPanels();
          }});
      });
      return rows;
    }
    var coins = Data.currency === 'BRL' ? 4 : 3;
    if (st.sub === 'weather') {
      rows = [{label: tr('Weather widget'), toggle: Prefs.weather(), opensKids: 'weather',
        step: function () { switchKids('weather', 'weather', 3); renderPanels(); renderStatus(); }}];
      if (Prefs.weather()) {
        rows.push({kid: 'weather', label: tr('City'), value: Prefs.city() || '—', opens: true, city: true,
          step: function (d) { if (d >= 0) openCities(); }});
        rows.push({kid: 'weather', label: tr('Forecast'), value: Prefs.forecast() === 'days' ? tr('Next days') : tr('Next hours'),
          step: function (d) { cycle('forecast', ['hours', 'days'], Prefs.forecast(), d); renderPanels(); }});
        rows.push({kid: 'weather', label: tr('Temperature'), value: unit === 'C' ? '°C' : unit === 'F' ? '°F' : tr('unit|Automatic'),
          step: function (d) { cycle('temperature', ['auto', 'C', 'F'], unit, d); renderPanels(); renderStatus(); }});
      }
      return rows;
    }
    if (st.sub === 'quotes') {
      rows = [{label: tr('Quotes widget'), toggle: Prefs.quotes(), opensKids: 'quotes',
        step: function () { switchKids('quotes', 'quotes', coins); Data.settingsChanged(); }}];
      var names = ['Bitcoin', 'Ethereum', 'Solana', tr('Dollar')];
      for (i = 0; Prefs.quotes() && i < coins; i++) {
        (function (i) {
          rows.push({kid: 'quotes', label: names[i], toggle: Prefs.coin(i),
            step: function () { Prefs.setCoin(i, !Prefs.coin(i)); Data.settingsChanged(); }});
        })(i);
      }
      return rows;
    }
    var on = 0;
    for (i = 0; i < coins; i++) if (Prefs.coin(i)) on++;
    // Seções: a button per part of the home screen; Apps and Fotos open their own view, the others their rows
    var pk = panelKinds();
    return [
      {icon: 'layout', label: tr('Layout'), value: pk.length === 2 ? Prefs.split() + ' / ' + (100 - Prefs.split()) : tr('One panel'), opens: true,
        sub: 'layout', step: function (d) { if (d >= 0) openSub('layout'); }},
      {icon: 'apps', label: tr('section|Apps'), value: String(shelf.length), opens: true, shelf: true,
        step: function (d) { if (d >= 0) openShelfEdit(); }},
      {icon: 'slideshow', label: tr('Photos'), value: '›', photos: true, step: function (d) { if (d >= 0) openPhotos(); }},
      {icon: 'movie', label: tr('Films'), value: Data.hasKey() ? 'TMDB' : tr('No key'), opens: true, sub: 'films',
        step: function (d) { if (d >= 0) openSub('films'); }},
      {icon: 'calendar', label: tr('Next games'), value: String(Prefs.favTeams().length), opens: true, sub: 'games',
        step: function (d) { if (d >= 0) openSub('games'); }},
      {icon: 'partly_cloudy_day', label: tr('Weather'), value: Prefs.weather() ? Prefs.city() || '—' : tr('Off'), opens: true, sub: 'weather',
        step: function (d) { if (d >= 0) openSub('weather'); }},
      {icon: 'coin', label: tr('Crypto'), value: Prefs.quotes() ? String(on) : tr('Off'), opens: true, sub: 'quotes',
        step: function (d) { if (d >= 0) openSub('quotes'); }}
    ];
  }

  function panelName(kind) { return {photos: tr('Photos'), films: tr('Films'), letterboxd: 'Letterboxd', rottentomatoes: 'Rotten Tomatoes', games: tr('Next games')}[kind]; }

  /** Under Layout's rows: how the home looks, the cards drawn small with their names and shares. */
  function layoutDrawing(pane) {
    var kinds = panelKinds(), pct = kinds.length === 2 ? Prefs.split() : 100, box = el('div', 'drawing', pane);
    box.style.top = 80 + rowsNow.length * 78 + 'px';   // right under the last row
    el('div', 'head', box, tr('How it looks'));
    var mini = el('div', 'mini', box), wl = Math.round(588 * pct / 100);
    el('div', 'bar top', mini);
    el('div', 'bar shelf', mini);
    kinds.forEach(function (k, i) {
      var c = el('div', 'card' + (i ? '' : ' first'), mini);
      el('div', '', c, panelName(k));
      el('div', '', c, (i ? 100 - pct : pct) + '%');
      c.style.left = (i ? 26 + wl + 6 : 26) + 'px';
      c.style.width = (kinds.length === 1 ? 588 : i ? 588 - wl - 6 : wl - 6) + 'px';
    });
    if (kinds.length === 2) el('div', 'note', box, tr('60 / 40 is the size it always had.'));
  }

  /** A Seções button's rows (Layout, Próximos jogos, Clima, Cotações) in the pane, its name as the pane's title. */
  function openSub(key) {
    st.sub = key;
    st.row = 0;
    settingsOff = settingsShown = 0;
    renderSettings();
  }

  /** Back (or left) from them: on the Seções button that opened them. */
  function closeSub() {
    var key = st.sub;
    st.sub = '';
    settingsOff = settingsShown = 0;
    renderSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].sub === key) st.row = i;
    updateFocus();
  }

  /** A row whose value changes with left/right (‹ value ›). */
  function cycler(r) { return r.toggle === undefined && r.value !== '›' && !r.opens; }

  /** A switch that opens rows: flips it, and the next render opens or closes them (count: how many). */
  function switchKids(pref, kids, count) {
    var on = !Prefs[pref]();
    Prefs.set(pref, on);
    settingsAnim = {kids: kids, on: on, count: count};
  }

  function cycle(name, values, current, d) {
    var i = values.indexOf(current);
    Prefs.set(name, values[(i + (d || 1) + values.length) % values.length]);
  }

  var rowsNow = [];

  // A switch that opens rows (Weather, Quotes): set by its step, so the next render opens or closes them in an
  // accordion, transform and opacity only (lite TVs too: home.css keeps these two transitions for them).
  var settingsAnim = null, settingsOff = 0, settingsShown = 0;   // the scroll wanted, and the one on screen

  function renderSettings() {
    var box = $('settings').firstChild, anim = settingsAnim;
    settingsAnim = null;
    if (anim && !anim.on && !anim.faded) {
      var going = box.querySelectorAll('.row.kid-' + anim.kids);   // off: its rows fade out first, then go
      if (going.length) {
        for (var g = 0; g < going.length; g++) setClass(going[g], 'going', true);
        anim.faded = true;
        settingsAnim = anim;
        setTimeout(function () { if (settingsAnim === anim && st.zone === Z.SETTINGS) renderSettings(); }, 120);
        return;
      }
    }
    box.innerHTML = '';
    el('div', 'title', box, tr('Home Settings'));
    var secs = el('div', 'secs', box);
    SETTINGS_SECTIONS.forEach(function (sc, k) {
      var row = el('div', 'row', secs);
      sym(sc.sym, row);
      row.appendChild(document.createTextNode(sectionName(sc.key)));
      hover(row, Z.SETTINGS, -100 - k);
    });
    el('div', 'divider', box);
    var pane = el('div', 'pane', box);
    el('div', 'ptitle', pane, st.sub ? {layout: tr('Layout'), films: tr('Films'), games: tr('Next games'), weather: tr('Weather'), quotes: tr('Crypto')}[st.sub] : sectionName(SETTINGS_SECTIONS[st.sect].key));
    var list = el('div', 'list', pane), holder = el('div', 'rows', list);
    rowsNow = settingRows(SETTINGS_SECTIONS[st.sect].key);
    for (var i = 0; i < rowsNow.length; i++) {
      var r = rowsNow[i];
      if (r.title) el('span', '', el('div', 'line', el('div', 'sect' + (i ? '' : ' first'), holder)), r.title);
      var row = el('div', 'row' + (r.kid ? ' kid-' + r.kid : '') + (r.icon ? ' btn' : ''), holder, r.label);
      if (r.icon) row.insertBefore(sym(r.icon, row), row.firstChild);
      if (r.toggle !== undefined) setClass(el('div', 'toggle', row), 'on', r.toggle);
      else {
        var v = el('span', 'value', row);
        if (r.value === '›') v.textContent = '›';
        else if (r.opens) { v.appendChild(document.createTextNode(r.value)); el('span', 'chev', v, '›'); }
        else { el('span', 'chev', v, '‹'); v.appendChild(document.createTextNode(r.value)); el('span', 'chev', v, '›'); }
      }
      hover(row, Z.SETTINGS, i);
    }
    if (st.sub === 'layout') layoutDrawing(pane);
    holder.style.webkitTransition = holder.style.transition = 'none';   // the new list starts where the old one was
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-settingsOff) + 'px)';
    el('div', 'keys', box);
    if (anim) accordion(holder, anim);
    holder.offsetHeight;   // a layout now: the start applies before the transitions come back
    holder.style.webkitTransition = holder.style.transition = '';
    updateFocus();
  }

  /** Rows of a switch just in (on: they fade in, the ones below slide down to them) or just gone (the ones below slide up). */
  function accordion(holder, anim) {
    var kids = holder.querySelectorAll('.row.kid-' + anim.kids), sw = null, n = anim.on ? kids.length : anim.count;
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].opensKids === anim.kids) sw = holder.querySelectorAll('.row')[i];
    if (!sw || !n) return;
    var after = anim.on ? kids[kids.length - 1] : sw, moved = [], node;
    for (node = after.nextSibling; node; node = node.nextSibling) moved.push(node);
    var start = function (e, dy, fade) {   // with !important, as lite TVs' home.css keeps these transitions so
      e.style.setProperty('-webkit-transition', 'none', 'important');
      e.style.setProperty('transition', 'none', 'important');
      if (dy) e.style.webkitTransform = e.style.transform = 'translateY(' + dy + 'px)';
      if (fade) e.style.opacity = '0';
    };
    for (i = 0; i < moved.length; i++) start(moved[i], (anim.on ? -1 : 1) * n * 78);
    if (anim.on) for (i = 0; i < kids.length; i++) start(kids[i], 0, true);
    holder.offsetHeight;   // a layout now, as above
    var all = moved.concat(anim.on ? [].slice.call(kids) : []);
    for (i = 0; i < all.length; i++) {
      all[i].style.removeProperty('-webkit-transition');
      all[i].style.removeProperty('transition');
      all[i].style.webkitTransform = all[i].style.transform = '';
      all[i].style.opacity = '';
    }
    if (anim.on) {   // the block in view, as far as the switch can stay on screen
      var list = holder.parentNode, last = kids[kids.length - 1];
      var want = last.offsetTop + 70 - list.offsetHeight;
      settingsOff = Math.max(settingsOff, Math.min(want, sw.previousSibling ? sw.previousSibling.offsetTop : sw.offsetTop));   // its title stays
    }
  }

  function openSettings() {
    st.zone = Z.SETTINGS;
    st.sect = 0;
    st.pane = false;
    st.sub = '';
    st.row = 0;
    settingsOff = settingsShown = 0;
    setClass($('settings'), 'sub', false);
    renderSettings();
    setClass($('settings'), 'open', true);
    updateFocus();
  }

  /** A sheet opened from Home Settings (flag: its row's) closed: back in the same section, on that row. */
  function settingsReturn(flag) {
    st.zone = Z.SETTINGS;
    st.pane = true;
    setClass($('settings'), 'sub', false);
    renderSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i][flag]) st.row = i;
    setClass($('settings'), 'open', true);
    updateFocus();
  }

  /** A sheet Home Settings opens: in its right pane (the sections stay on the left), or alone from anywhere else. */
  function toPane(id) {
    var inside = st.zone === Z.SETTINGS || (hasClass($(id), 'open') && hasClass($(id), 'inpane'));   // opened again: as it was
    setClass($(id), 'inpane', inside);
    setClass($('settings'), 'sub', inside);
    if (!inside) setClass($('settings'), 'open', false);
  }

  /** The focus: on a section (left), or on a row of the chosen one (right, its section keeps a fill without the ring). */
  function focusSettings(on) {
    var box = $('settings'), secs = box.querySelectorAll('.secs .row'), rows = box.querySelectorAll('.pane .row');
    for (var k = 0; k < secs.length; k++) {
      setClass(secs[k], 'focus', on && !st.pane && k === st.sect);
      setClass(secs[k], 'owner', k === st.sect && !(on && !st.pane));
    }
    for (var i = 0; i < rows.length; i++) setClass(rows[i], 'focus', on && st.pane && i === st.row);
    var holder = box.querySelector('.pane .rows');
    if (holder) scrollSettings(holder, st.pane ? rows[st.row] : null);
  }

  // MARK: - Next games: the games and their ten championships, in two tabs (sports, esports), each one on or off

  function gameName(g) {
    return g.title || {football: tr('Football'), basketball: tr('Basketball'), volleyball: tr('Volleyball'), tennis: tr('Tennis'),
      amfootball: tr('American football'), motorsport: tr('Motorsport'), gymnastics: tr('Gymnastics')}[g.kind] || g.kind;
  }

  /** The games of the tab open (st.sgame -1), or the championships of one game (st.sgame, its index in Data.catalog). */
  function gamesRows() {
    var cat = Data.catalog;
    if (st.sgame >= 0) return cat[st.sgame].leagues;
    return cat.filter(function (g) { return g.tab === st.stab; });
  }

  function renderGames() {
    var box = $('sportspick').firstChild, on = Prefs.leaguesOn(), cat = Data.catalog, game = st.sgame >= 0 ? cat[st.sgame] : null;
    box.innerHTML = '';
    var title = el('div', 'title', box);
    if (game && game.logo) themedLogo(el('img', 'gamelogo', title), game.logo); else sym(game ? game.sym : 'soccer', title);
    title.appendChild(document.createTextNode(game ? gameName(game) : tr('Next games')));
    if (!game) {
      var tabs = el('div', 'gametabs', box);
      var t0 = el('span', 'gametab' + (st.stab === 0 ? ' on' : ''), tabs), t1 = el('span', 'gametab' + (st.stab === 1 ? ' on' : ''), tabs);
      sym('soccer', t0); t0.appendChild(document.createTextNode(tr('Sports')));   // an icon each: in Portuguese the two words
      sym('gamepad', t1); t1.appendChild(document.createTextNode(tr('Esports')));   // differ by one letter
    }
    var rows = gamesRows(), list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(rows.length, 9) * 78 + 'px';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], row = el('div', 'row', holder);
      if (game) {   // a championship: its logo, its name, on or off
        var logo = el('span', 'logo', row);
        // its own logo, else the game's (or the game's symbol: a racket for tennis, a ball for football)
        if (r.logo || game.logo) themedLogo(el('img', '', logo), r.logo || game.logo); else sym(game.sym, logo);
        row.appendChild(document.createTextNode(r.name));
        setClass(el('div', 'toggle', row), 'on', on.indexOf(r.id) >= 0);
      } else {   // a game: its icon, its name, how many of its championships are on
        var mark = el('span', 'logo', row);   // the game's own logo where it isn't one of the symbols
        if (r.logo) themedLogo(el('img', '', mark), r.logo); else sym(r.sym, mark);
        row.appendChild(document.createTextNode(gameName(r)));
        var n = r.leagues.filter(function (l) { return on.indexOf(l.id) >= 0; }).length, v = el('span', 'value', row);
        v.appendChild(document.createTextNode(n + ' / ' + r.leagues.length));
        el('span', 'chev', v, '›');
      }
      hover(row, Z.SPORTSET, i);
    }
    el('div', 'keys', box);
    updateFocus();
  }

  function openGames() {
    toPane('sportspick');
    st.zone = Z.SPORTSET;
    st.sgame = -1;
    st.srow = 0;
    renderGames();
    setClass($('sportspick'), 'open', true);
    updateFocus();
  }

  function activateGames() {
    var rows = gamesRows(), r = rows[st.srow];
    if (!r) return;
    if (st.sgame < 0) { st.sgame = Data.catalog.indexOf(r); st.srow = 0; renderGames(); return; }
    var on = Prefs.leaguesOn().slice(), at = on.indexOf(r.id);
    if (at >= 0) on.splice(at, 1); else on.push(r.id);
    Prefs.set('leaguesOn', on);
    Data.leaguesChanged();
    renderGames();
  }

  /** Back: from a game's championships to the games, from there to Home Settings (on the Next games row). */
  function backGames() {
    if (st.sgame >= 0) {
      var game = Data.catalog[st.sgame];
      st.sgame = -1;
      st.stab = game.tab;
      st.srow = Math.max(0, gamesRows().indexOf(game));
      renderGames();
      return;
    }
    setClass($('sportspick'), 'open', false);
    settingsReturn('games');
  }

  // MARK: - Language: a list of every catalogue in its own name (moving through it doesn't switch the app)

  function languageChoices() {
    // Português and English first (the main ones), then the rest in the catalogues' order.
    return ['auto', 'pt', 'en'].concat(I18N.languages().filter(function (c) { return c !== 'pt' && c !== 'en'; }));
  }

  /** The language in use: "auto", or the catalogue the setting resolved to ("pt-BR" in config.properties is "pt"). */
  function pickedLanguage() {
    return Prefs.language() === 'auto' ? 'auto' : I18N.lang;
  }

  function renderLanguages() {
    var box = $('langpick').firstChild, choices = languageChoices(), current = choices.indexOf(pickedLanguage());
    box.innerHTML = '';
    el('div', 'title', box, tr('Language'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(choices.length, 9) * 78 + 'px';
    for (var i = 0; i < choices.length; i++) {
      var row = el('div', 'row', holder, choices[i] === 'auto' ? tr('Automatic') : I18N.languageName(choices[i]));
      if (i === current) sym('check', el('span', 'value', row));
      hover(row, Z.LANG, i);
    }
    el('div', 'keys', box);
    updateFocus();
  }

  function openLanguages() {
    toPane('langpick');
    st.zone = Z.LANG;
    st.lang = Math.max(0, languageChoices().indexOf(pickedLanguage()));
    renderLanguages();
    setClass($('langpick'), 'open', true);
    updateFocus();
  }

  /** OK: the language under the focus; Back: none. Either way, back to Home Settings, on the Language row. */
  function closeLanguages(pick) {
    setClass($('langpick'), 'open', false);
    var code = languageChoices()[st.lang];
    if (pick) {
      var change = code !== pickedLanguage();
      Prefs.set('language', code);   // even unchanged: a later pick cancels a catalogue still loading
      // The catalogue file loads first. Settings opens now, so a slow or failed load never strands the focus.
      if (change) I18N.load(code, function () {
        if (Prefs.language() !== code) return;   // another language was picked meanwhile
        I18N.set(code);
        renderAll();
        Data.refresh();   // the picks' titles and genres come in the new language
        if (st.zone === Z.SETTINGS) languageRow();
      });
    }
    languageRow();
  }

  /** Home Settings, on the Language row. */
  function languageRow() { settingsReturn('language'); }

  // MARK: - Text fields: typed with the TV's keyboard (the city, the TMDB key)

  /** A row with a text field; on the TV, the focus in it brings up the keyboard. */
  function textField(holder, zone, value, placeholder, label) {
    var field = el('input', '', el('div', 'row field', holder));
    field.type = 'text';
    field.value = value;
    field.placeholder = placeholder;
    field.setAttribute('aria-label', label);
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('spellcheck', 'false');
    hover(field.parentNode, zone, 0);
    return field;
  }

  function fieldOf(sheet) { return $(sheet).querySelector('input'); }

  function typingIn(sheet) { var f = fieldOf(sheet); return !!f && document.activeElement === f; }

  /** Into the field: the TV shows its keyboard. */
  function openField(sheet) {
    var f = fieldOf(sheet);
    if (!f) return;
    f.focus();
    try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {}
    setClass(f.parentNode, 'typing', true);   // its ring while the keyboard is up
    f.onblur = function () { setClass(f.parentNode, 'typing', false); updateKeys(); };
    updateKeys();
  }

  function closeField(sheet) {
    if (typingIn(sheet)) fieldOf(sheet).blur();
  }

  // MARK: - City: typed with the TV's keyboard, found by Open-Meteo (the weather is for its coordinates)

  var cityFound = [], cityStatus = '', cityTimer = 0, citySeq = 0;

  /** The field to type in, the Search row, then the places found. */
  function cityRows() { return 2 + cityFound.length; }

  function renderCities() {
    var box = $('citypick').firstChild, old = fieldOf('citypick'), typed = old ? old.value : '', inField = typingIn('citypick');
    box.innerHTML = '';
    el('div', 'title', box, tr('City'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(cityRows(), 9) * 78 + 'px';
    textField(holder, Z.CITY, typed, tr("Type the city's name"), tr('City'));
    var search = el('div', 'row', holder, tr('Search'));
    sym('chevron_right', el('span', 'value', search));
    hover(search, Z.CITY, 1);
    for (var i = 0; i < cityFound.length; i++) {
      var row = el('div', 'row', holder, cityFound[i].label);
      hover(row, Z.CITY, 2 + i);
    }
    if (cityStatus) el('div', 'hint', box, cityStatus);
    el('div', 'keys', box);
    if (inField) openField('citypick');   // a message that went away while typing: the keyboard stays
    updateFocus();
  }

  function openCities() {
    toPane('citypick');
    st.zone = Z.CITY;
    st.city = 0;
    cityFound = [];
    cityStatus = '';
    $('citypick').firstChild.innerHTML = '';
    renderCities();
    setClass($('citypick'), 'open', true);
    openField('citypick');
  }

  function setCityStatus(text) {
    cityStatus = text;
    clearTimeout(cityTimer);
    // Clears only the hint: a new render would rebuild the field and interrupt the TV's keyboard while someone types.
    if (text && text !== tr('Searching…')) cityTimer = setTimeout(function () {
      cityStatus = '';
      var hint = st.zone === Z.CITY && $('citypick').querySelector('.hint');
      if (hint) hint.parentNode.removeChild(hint);   // the key hints stay
    }, 4000);
    if (st.zone === Z.CITY) renderCities();
  }

  function searchCity() {
    var f = fieldOf('citypick'), name = f ? f.value : '';
    closeField('citypick');
    if (!name.trim()) { st.city = 0; openField('citypick'); updateFocus(); return; }
    if (cityStatus === tr('Searching…')) return;
    setCityStatus(tr('Searching…'));
    var mine = ++citySeq;   // an answer for a sheet already closed (and opened again) is dropped
    Data.findCity(name, function (err, found) {
      if (mine !== citySeq) return;
      if (st.zone !== Z.CITY) { cityStatus = ''; return; }
      cityFound = found || [];
      if (cityFound.length) st.city = 2;   // on the first place found
      setCityStatus(err ? trf("Couldn't search now: {error}", {error: err.message}) : cityFound.length ? '' : tr('No city with that name.'));
    });
  }

  /** OK on a place: the weather moves there. Back (pick false): nothing changes. Either way, back on the City row. */
  function closeCities(pick) {
    var place = pick && cityFound[st.city - 2];
    closeField('citypick');
    setClass($('citypick'), 'open', false);
    cityFound = [];
    citySeq++;
    clearTimeout(cityTimer);
    cityStatus = '';
    if (place) {
      Prefs.setCity(place.city, place.lat, place.lon);
      Data.cityChanged();
    }
    settingsReturn('city');
  }

  function activateCity() {
    if (st.city === 0) openField('citypick');
    else if (st.city === 1) searchCity();
    else closeCities(true);
  }

  // MARK: - A key typed on the TV, so builds without one (the releases) get it too, checked first by its service:
  // TMDB's (the picks, from Home Settings) or Highlightly's (more volleyball and basketball, from the games page's ?)

  var keyStatus = '', keyWarn = false, keyTimer = 0, keySeq = 0, keyAsking = false, keyChecking = false, keyFor = 'tmdb', keyFrom = Z.SETTINGS;

  function keyOnTV() { return keyFor === 'hl' ? Prefs.hlKeyOnTV() : keyFor === 'mdb' ? Prefs.mdbKeyOnTV() : Prefs.tmdbKeyOnTV(); }

  /** MDBList's words for the key sheet (TMDB's and Highlightly's are inline below). */
  function mdbWords(what) {
    return {title: tr('MDBList key'), ask: tr('Remove the MDBList key?'), bad: tr("That doesn't look like an MDBList key."),
      checking: tr('Checking the key with MDBList…'), refused: tr('MDBList refused this key.'), saved: tr('Saved. The notes arrive in a moment.')}[what];
  }

  function keyRows() { return keyAsking ? 2 : keyOnTV() ? 3 : 2; }

  function keySteps() {
    if (keyFor === 'mdb') {
      return tr('The key brings the notes: Rotten Tomatoes, IMDb and Letterboxd.') + '\n'
        + tr('Free, no card, and it takes a minute:') + '\n1. ' + tr('Create an account at mdblist.com.')
        + '\n2. ' + tr('Open Preferences › API Access and copy the API key.');
    }
    if (keyFor === 'hl') {
      return tr('Volleyball and basketball: Brazil, South America, FIBA, the Nations League') + '\n'
        + tr('Free, no card, and it takes a minute:') + '\n1. ' + tr('Create an account at highlightly.net.')
        + '\n2. ' + tr('Copy the API key shown on your dashboard.');
    }
    return tr("The key brings the films: what's trending on your streaming apps, with their photos on the screensaver.") + '\n'
      + tr('Free, and it takes two minutes:') + '\n1. ' + tr('Create an account at themoviedb.org.')
      + '\n2. ' + tr('Open Settings › API and request a developer key.');
  }

  function renderKey() {
    var box = $('keypick').firstChild, old = fieldOf('keypick'), typed = old ? old.value : '', inField = typingIn('keypick');
    box.innerHTML = '';
    var hl = keyFor === 'hl', mdb = keyFor === 'mdb';
    el('div', 'title', box, keyAsking ? (mdb ? mdbWords('ask') : hl ? tr('Remove the Highlightly key?') : tr('Remove the TMDB key?'))
      : mdb ? mdbWords('title') : hl ? tr('Highlightly key') : tr('TMDB key'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = keyRows() * 78 + 'px';
    if (keyAsking) {
      hover(el('div', 'row', holder, tr('Cancel')), Z.KEY, 0);
      hover(el('div', 'row', holder, tr('Remove')), Z.KEY, 1);
      el('div', 'keys', box);
      updateFocus();
      return;
    }
    var keyField = textField(holder, Z.KEY, typed, hl || mdb ? tr('API key') : tr('API Read Access Token or API Key'),
      mdb ? mdbWords('title') : hl ? tr('Highlightly key') : tr('TMDB key'));
    // A v3 key is lowercase hex: the TV's keyboard mustn't capitalize it (the city's field wants capitals).
    keyField.setAttribute('autocapitalize', 'none');
    keyField.setAttribute('autocorrect', 'off');
    var save = el('div', 'row', holder, tr('Save'));
    sym('chevron_right', el('span', 'value', save));
    hover(save, Z.KEY, 1);
    if (keyOnTV()) hover(el('div', 'row', holder, tr('Remove the key')), Z.KEY, 2);
    if (keyStatus) setClass(el('div', 'hint', box, keyStatus), 'warn', keyWarn);
    el('div', 'hint steps', box, keySteps());
    el('div', 'keys', box);
    if (inField) openField('keypick');
    updateFocus();
  }

  /** service: 'tmdb' or 'mdb' (Seções › Filmes' rows, or the films card), or 'hl' (over the games page). */
  function openKey(service) {
    keyFor = service || 'tmdb';
    keyFrom = st.zone;
    if (keyFor !== 'hl') setClass($('settings'), 'open', false);
    st.zone = Z.KEY;
    st.key = 0;
    keyStatus = '';
    keyAsking = false;
    $('keypick').firstChild.innerHTML = '';
    renderKey();
    setClass($('keypick'), 'open', true);
    openField('keypick');
  }

  function setKeyStatus(text, warn) {
    keyStatus = text;
    keyWarn = !!warn;
    clearTimeout(keyTimer);
    if (text && !keyChecking) keyTimer = setTimeout(function () {
      keyStatus = '';
      var line = st.zone === Z.KEY && $('keypick').querySelector('.hint:not(.steps)');
      if (line) line.parentNode.removeChild(line);
    }, 6000);
    if (st.zone === Z.KEY) renderKey();
  }

  function cleanKey(typed) {
    var key = typed.replace(/\s+/g, '');
    if (keyFor === 'hl') return /^[0-9a-f-]{20,64}$/i.test(key) ? key : '';   // a UUID
    if (keyFor === 'mdb') return /^[A-Za-z0-9]{16,64}$/.test(key) ? key : '';
    return /^[A-Za-z0-9._-]{16,1024}$/.test(key) ? key : '';
  }

  function saveKey() {
    var f = fieldOf('keypick'), typed = f ? f.value : '', key = cleanKey(typed);
    closeField('keypick');
    if (!typed.replace(/\s+/g, '')) { st.key = 0; openField('keypick'); updateFocus(); return; }
    if (keyChecking) return;
    var hl = keyFor === 'hl', mdb = keyFor === 'mdb';
    if (!key) { setKeyStatus(mdb ? mdbWords('bad') : hl ? tr("That doesn't look like a Highlightly key.") : tr("That doesn't look like a TMDB key."), true); return; }
    keyChecking = true;
    setKeyStatus(mdb ? mdbWords('checking') : hl ? tr('Checking the key with Highlightly…') : tr('Checking the key with TMDB…'));
    var mine = ++keySeq;   // an answer for a sheet already closed is dropped
    (mdb ? Data.checkMdbKey : hl ? Data.checkHlKey : Data.checkKey)(key, function (err) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      keyChecking = false;
      if (err) {
        setKeyStatus(err.rejected ? (mdb ? mdbWords('refused') : hl ? tr('Highlightly refused this key.') : tr('TMDB refused this key.'))
          : mdb ? trf("Couldn't reach MDBList: {error}", {error: err.message}) : hl ? trf("Couldn't reach Highlightly: {error}", {error: err.message})
          : trf("Couldn't reach TMDB: {error}", {error: err.message}), true);
        return;
      }
      Prefs.set(mdb ? 'mdbKey' : hl ? 'hlKey' : 'tmdbKey', key);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      keyChanged();
      setKeyStatus(mdb ? mdbWords('saved') : hl ? tr('Saved. The new leagues are on the games page.') : tr('Saved. The films arrive in a moment.'));
    });
  }

  /** Back to config.properties' key (none in the releases): the picks go. */
  function removeKey() {
    Prefs.set(keyFor === 'hl' ? 'hlKey' : keyFor === 'mdb' ? 'mdbKey' : 'tmdbKey', undefined);   // left out of the saved settings
    keyChanged();
    closeKey();
  }

  /** The new key in use: the picks again (TMDB), or volleyball's and basketball's leagues again (Highlightly). */
  function keyChanged() {
    if (keyFor === 'mdb') { Data.mdbKeyChanged(); return; }
    if (keyFor !== 'hl') { Data.keyChanged(); return; }
    delete leagueLists.volleyball;
    delete leagueLists.basketball;
    Data.hlKeyChanged();
  }

  /** Back where it was opened: its row in Seções › Filmes, the films card, or the games page's ? (Highlightly). */
  function closeKey() {
    closeField('keypick');
    setClass($('keypick'), 'open', false);
    keySeq++;
    clearTimeout(keyTimer);
    keyStatus = '';
    keyAsking = false;
    keyChecking = false;
    var f = fieldOf('keypick');
    if (f) f.value = '';
    if (keyFor === 'hl') { st.zone = Z.GAMES; renderGamesPage(); updateFocus(); return; }   // back on the games page's ?
    if (keyFrom !== Z.SETTINGS) { st.zone = keyFrom; updateFocus(); return; }
    settingsReturn(keyFor);
  }

  function askRemoveKey(on) {
    keyAsking = on;
    keyStatus = '';
    clearTimeout(keyTimer);
    st.key = on ? 0 : 2;
    renderKey();
  }

  function activateKey() {
    if (keyAsking) { if (st.key === 1) removeKey(); else askRemoveKey(false); }
    else if (st.key === 0) openField('keypick');
    else if (st.key === 1) saveKey();
    else askRemoveKey(true);
  }

  // MARK: - About this TV: what to quote when reporting a problem, without LG's slow menus

  function renderAbout(info) {
    var box = $('about').firstChild;
    box.innerHTML = '';
    el('div', 'title', box, tr('About this TV'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    var rows = [
      [tr('Model'), info && info.model], [tr('Firmware'), info && info.firmware], [tr('System'), info && info.system],
      [tr('IP address'), info && info.ip], [tr('Time zone'), TV.zone()], ['Better TV', info && info.version]
    ];
    for (var i = 0; i < rows.length; i++) {
      var row = el('div', 'row', holder), label = el('span', '', row, rows[i][0]);
      fitValue(row, label, el('span', 'value', row, info ? rows[i][1] || tr('Unavailable') : '…'));
    }
    var credit = el('div', 'hint tmdb', box);   // TMDB's terms: its approved logo, smaller than our name, and its sentence
    el('img', '', credit).src = 'tmdb.svg';
    credit.appendChild(document.createTextNode(tr('This product uses the TMDB API but is not endorsed or certified by TMDB.')));
    el('div', 'keys', box);
    updateKeys();
  }

  /** A long value (the firmware) gets smaller instead of running over its label, and ends in "…" if even the smallest size is too wide. */
  function fitValue(row, label, value) {
    var room = row.clientWidth - label.offsetWidth - 2 * 24 - 24;   // the row's padding, and a gap after the label
    for (var size = 30; value.offsetWidth > room && size > 18; size -= 2) value.style.fontSize = size - 2 + 'px';
    if (value.offsetWidth > room) { value.style.maxWidth = room + 'px'; setClass(value, 'cut', true); }
  }

  function openAbout() {
    toPane('about');
    st.zone = Z.ABOUT;
    renderAbout(null);
    setClass($('about'), 'open', true);
    updateFocus();
    TV.about(function (info) { if (st.zone === Z.ABOUT) renderAbout(info); });
  }

  function closeAbout() {
    setClass($('about'), 'open', false);
    settingsReturn('about');
  }

  // MARK: - My Photos: a QR code for the phone, and how much of the TV's disk the photos take

  var photosTimer = 0, photosGen = 0, photosShown = null, qrFor = null, qrMade = null;

  function sizeText(bytes) {
    if (bytes == null) return '?';
    var units = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return (i < 3 ? Math.round(bytes) : Math.round(bytes * 10) / 10).toLocaleString() + ' ' + units[i];   // 912,3 in pt
  }

  /** The QR code on a canvas, with its quiet zone, `px` wide. */
  function qrCanvas(text, px) {
    var m = QR.encode(text), n = m.length + 8, c = el('canvas', 'qr');
    c.width = c.height = n;
    var g = c.getContext('2d');
    g.fillStyle = '#FFF';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#000';
    for (var y = 0; y < m.length; y++) for (var x = 0; x < m.length; x++) if (m[y][x]) g.fillRect(x + 4, y + 4, 1, 1);
    c.style.width = c.style.height = px + 'px';
    return c;
  }

  function renderPhotos(s) {
    var key = s === undefined ? 'loading' : JSON.stringify(s);
    if (key === photosShown) return;   // polled every few seconds: redrawn only when something changed
    photosShown = key;
    var box = $('photopick').firstChild;
    box.innerHTML = '';
    el('div', 'title', box, tr('My Photos'));
    if (s === undefined) {   // asking the helper
      skeleton(el('div', 'qr', box), true);
    } else if (!s) {
      el('div', 'hint warn', box, tr('Photos from your phone need Better TV Helper.'));
    } else {
      if (s.url) {   // none when the TV has no network: then only the meter
        if (qrFor !== s.url) { qrFor = s.url; qrMade = qrCanvas(s.url, 360); }
        box.appendChild(qrMade);
        el('div', 'hint', box, tr('Scan with your phone to send photos to the TV.'));
      }
      el('div', 'hint meter', box, trf('Photos: {used} · TV free space: {free}', {used: sizeText(s.used), free: sizeText(s.free)}));
      if (s.full) el('div', 'hint warn', box, tr('The TV is almost out of space: delete photos on your phone to add more.'));
    }
    el('div', 'keys', box);
    updateKeys();
  }

  function openPhotos() {
    toPane('photopick');
    st.zone = Z.PHOTOS;
    photosShown = null;
    renderPhotos(undefined);
    setClass($('photopick'), 'open', true);
    updateFocus();
    // While it's open, the meter and the banner follow what the phone sends (only then: nothing polls otherwise).
    var gen = ++photosGen;   // a poll from an earlier opening stops itself
    function poll() {
      loadPhotos(function (s) {
        if (gen !== photosGen || st.zone !== Z.PHOTOS) return;
        renderPhotos(s);
        photosTimer = setTimeout(poll, 3000);
      });
    }
    poll();
  }

  function closePhotos() {
    photosGen++;
    clearTimeout(photosTimer);
    setClass($('photopick'), 'open', false);
    if (photosFromBanner) { photosFromBanner = false; st.zone = Z.BANNER; updateFocus(); return; }
    settingsReturn('photos');
  }

  // MARK: - Shelf editor: which apps, in what order

  function editList() {
    var ids = shelf.map(function (a) { return a.id; });
    return {ids: ids, rows: apps.slice().sort(function (a, b) {
      var ia = ids.indexOf(a.id), ib = ids.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1;
    })};
  }

  // Apps exibidos: the shown apps (in the shelf's order), then the hidden ones (A to Z), 4 a row. OK on a hidden app
  // adds it; on a shown one, a menu: Remove, or Reorder (it's held: the 4 arrows move it, OK puts it down).
  var editApps = [], editShown = 0, editOrder = [], editRowsAt = [], editOff = 0;
  var EDIT_W = 208, EDIT_H = 117, EDIT_GAP = 20, EDIT_COLS = 4;

  function renderShelfEdit() {
    var box = $('shelfedit').firstChild, e = editList();
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym('apps', title);
    title.appendChild(document.createTextNode(tr('section|Apps')));   // the Seções button's name
    var list = el('div', 'list', box), holder = el('div', 'egrid', list);
    editApps = e.rows;
    editShown = e.ids.length;
    editOrder = e.ids.slice();
    editRowsAt = [];
    [[0, editShown, trf('On the home screen · {n}', {n: editShown})],
     [editShown, editApps.length, trf('Hidden · {n}', {n: editApps.length - editShown})]].forEach(function (g) {
      if (g[1] <= g[0]) return;
      el('span', '', el('div', 'line', el('div', 'sect', holder)), g[2]);
      var tiles = el('div', 'etiles', holder);
      tiles.style.height = Math.ceil((g[1] - g[0]) / EDIT_COLS) * (EDIT_H + EDIT_GAP) + 'px';
      for (var i = g[0]; i < g[1]; i++) {
        var a = editApps[i], slot = el('div', 'eslot', tiles), t = el('div', 'tile etile' + (i < editShown ? '' : ' off'), slot);
        placeEdit(slot, i - g[0]);   // the slot moves (a held app's moves slide), the tile in it scales on focus
        face(a, t, wordFit(a.title, EDIT_W, 24));
        sym('key_arrows', el('span', 'badge', t));   // shown while the app is held
        if ((i - g[0]) % EDIT_COLS === 0) editRowsAt.push([]);
        editRowsAt[editRowsAt.length - 1].push(i);
        hover(t, Z.EDIT, i);
      }
    });
    el('div', 'keys', box);
    st.edit = Math.max(0, Math.min(st.edit, editApps.length - 1));
    editOff = 0;
    renderEditMenu();
  }

  /** A tile's slot at its place in its group (by transform: a held app's moves slide, with no layout). */
  function placeEdit(t, at) {
    var x = (at % EDIT_COLS) * (EDIT_W + EDIT_GAP), y = Math.floor(at / EDIT_COLS) * (EDIT_H + EDIT_GAP);
    t.style.webkitTransform = t.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }

  /** The menu of a shown app (st.epop: -1 closed, 0 Remove, 1 Reorder), under its tile or above it near the end. */
  function renderEditMenu() {
    var box = $('shelfedit').firstChild, old = box.querySelector('.emenu');
    if (old) box.removeChild(old);
    if (st.epop >= 0) {
      var tile = editTile(st.edit), m = el('div', 'emenu', box), last = editShown === 1;
      el('div', 'name', m, editApps[st.edit].title);
      [['minus_circle', tr('Remove')], ['key_arrows', tr('Reorder')]].forEach(function (x, i) {
        var act = el('div', 'act' + (i === 0 && last ? ' off' : ''), m);
        sym(x[0], act);
        act.appendChild(document.createTextNode(x[1]));
        hover(act, Z.EDIT, -200 - i);
      });
      // In layout px (not the screen's: the sheet may still be scaling in): the tile's place in its group, the grid's scroll.
      var list = box.querySelector('.list'), at = st.edit < editShown ? st.edit : st.edit - editShown;
      var x = list.offsetLeft + 8 + (at % EDIT_COLS) * (EDIT_W + EDIT_GAP);
      var y = list.offsetTop + tile.parentNode.parentNode.offsetTop + Math.floor(at / EDIT_COLS) * (EDIT_H + EDIT_GAP) - editOff;
      var top = y + EDIT_H + 12;
      if (top + m.offsetHeight > list.offsetTop + list.offsetHeight) top = y - 12 - m.offsetHeight;
      m.style.left = (x + m.offsetWidth > list.offsetLeft + list.offsetWidth ? x + EDIT_W - m.offsetWidth : x) + 'px';
      m.style.top = top + 'px';
    }
    updateFocus();
  }

  function editTile(i) { return $('shelfedit').querySelectorAll('.etile')[i]; }   // drawn in editApps' order

  /** The focus, and the grid scrolled so its row (and, on a group's first row, the group's title) shows. */
  function focusEdit(on) {
    var tiles = $('shelfedit').querySelectorAll('.etile'), held = st.held ? editTile(st.edit) : null, i;
    for (i = 0; i < tiles.length; i++) {
      var me = editTile(st.edit) === tiles[i];
      setClass(tiles[i], 'focus', on && me && !held);
      setClass(tiles[i], 'held', on && me && !!held);
    }
    var acts = $('shelfedit').querySelectorAll('.emenu .act');
    for (i = 0; i < acts.length; i++) setClass(acts[i], 'focus', on && i === st.epop);
    var list = $('shelfedit').querySelector('.list'), holder = list && list.firstChild, t = editTile(st.edit);
    if (!t || st.epop >= 0) return;
    var group = t.parentNode.parentNode, at = held ? editOrder.indexOf(editApps[st.edit].id) : st.edit - (st.edit < editShown ? 0 : editShown);
    var y = group.offsetTop + Math.floor(at / EDIT_COLS) * (EDIT_H + EDIT_GAP), h = list.offsetHeight;
    if (at < EDIT_COLS) y = group.previousSibling.offsetTop;   // the first row: its title too
    if (y < editOff) editOff = y;
    else if (y + EDIT_H + EDIT_GAP > editOff + h) editOff = y + EDIT_H + EDIT_GAP - h;
    editOff = Math.max(0, editOff);
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-editOff) + 'px)';
  }

  /** The arrows: in the grid (rows of 4, down from the shown apps' last row to the hidden ones); held, the app moves one
   *  place left/right (on to the next row), a row up/down, never past the first or the last shown place; in the menu, between its two actions (Remove is skipped when it's the last app). */
  function moveEdit(dx, dy) {
    if (st.epop >= 0) {
      if (dy) st.epop = editShown === 1 ? 1 : Math.max(0, Math.min(1, st.epop + dy));
      updateFocus();
      return;
    }
    if (st.held) {
      var id = editApps[st.edit].id, at = editOrder.indexOf(id), to = at + dx + dy * EDIT_COLS;
      if (to === at || to < 0 || to > editShown - 1) return;
      editOrder.splice(at, 1);
      editOrder.splice(to, 0, id);
      var slots = $('shelfedit').querySelectorAll('.etiles')[0].children;   // in the order drawn; editOrder says where each one is now
      for (var i = 0; i < slots.length; i++) placeEdit(slots[i], editOrder.indexOf(editApps[i].id));
      updateFocus();
      return;
    }
    var rc = null;
    for (var r = 0; r < editRowsAt.length && !rc; r++) { var c = editRowsAt[r].indexOf(st.edit); if (c >= 0) rc = [r, c]; }
    if (!rc) return;
    if (dx) { var n = editRowsAt[rc[0]][rc[1] + dx]; if (n !== undefined) st.edit = n; }
    else if (dy) { var row = editRowsAt[rc[0] + dy]; if (row) st.edit = row[Math.min(rc[1], row.length - 1)]; }
    updateFocus();
  }

  /** OK: a hidden app goes on the shelf (the focus stays in the hidden group, on the next one); a shown app opens its
   *  menu; in the menu, its action; held, the app is put down. */
  function activateEdit() {
    if (st.held) { dropApp(); return; }
    var app = editApps[st.edit];
    if (!app) return;
    if (st.epop === 1) { st.epop = -1; st.held = true; renderEditMenu(); return; }
    if (st.epop === 0) {
      if (editShown === 1) return;
      var at = st.edit;
      st.epop = -1;
      saveShelf(editOrder.filter(function (x) { return x !== app.id; }));
      st.edit = Math.min(at, editShown - 1);   // the next shown app, or the one before when it was the last
      updateFocus();
      return;
    }
    if (st.edit < editShown) { st.epop = 1; renderEditMenu(); return; }
    var h = st.edit - editShown;
    saveShelf(editOrder.concat([app.id]));
    st.edit = editApps.length > editShown ? Math.min(editShown + h, editApps.length - 1) : editShown - 1;
    updateFocus();
  }

  /** A held app put down: the order it's in is the shelf's. */
  function dropApp() {
    var id = editApps[st.edit].id;
    st.held = false;
    saveShelf(editOrder);
    for (var i = 0; i < editShown; i++) if (editApps[i].id === id) st.edit = i;
    updateFocus();
  }

  function saveShelf(ids) {
    Prefs.set('shelf', ids);
    pickShelf();
    renderShelf();
    renderShelfEdit();
  }

  function openShelfEdit() {
    toPane('shelfedit');
    st.zone = Z.EDIT;
    st.edit = 0;
    st.held = false;
    st.epop = -1;
    renderShelfEdit();
    setClass($('shelfedit'), 'open', true);
    updateFocus();
  }

  // MARK: - Opening things

  /** Nuvio, when the TV has it: picks can open on its page there (Home Settings, Open picks in). LG only. */
  function nuvio() {
    if (TV.name !== 'webos') return null;
    for (var i = 0; i < apps.length; i++) if (/nuvio/i.test(apps[i].id) || /^nuvio\b/i.test(apps[i].title)) return apps[i];
    return null;
  }

  function pickTarget(p) {
    if (!p) return null;
    var via = Prefs.openPicks() === 'nuvio' ? nuvio() : null;
    var app = via || Data.appFor(p.app);
    if (!app) return null;
    // Nuvio's own link for the title (nuvio://tmdb/movie/603); webOS apps get links as contentTarget.
    return {app: app, params: via ? {contentTarget: 'nuvio://tmdb/' + (p.kind === 'tv' ? 'series' : 'movie') + '/' + p.id} : null};
  }

  function launcher(id, name, params) {
    return function () {
      for (var i = 0; i < apps.length; i++) if (apps[i].id === id) { setRecent(apps[i]); break; }
      TV.launch(id, params || null, function (ok) {
        if (!ok) toast(trf("Couldn't open {app}.", {app: name || id}));
      });
    };
  }

  function tvSettings() {
    TV.settings(function (ok) {
      if (!ok) toast(tr("Couldn't open TV Settings"));
    });
  }

  /** OK went down: the focus sinks back for a moment (home.css .press), so the press shows before an app opens. */
  var pressTimer = 0, pressedNode = null;
  function pressed() {
    if (pressedNode) setClass(pressedNode, 'press', false);
    pressedNode = document.querySelector('.focus');
    if (!pressedNode || pressedNode.id === 'netbtn') return;   // the Wi-Fi button only tells: no press to show
    setClass(pressedNode, 'press', true);
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () { setClass(pressedNode, 'press', false); pressedNode = null; }, 150);
  }

  function activate() {
    pressed();
    switch (st.zone) {
      case Z.TOP:
        if (st.top === SETTINGS_BUTTON) openSettings();
        else if (st.top === SAVER_BUTTON) startSaver();
        else if (st.top === MODE_BUTTON) { Prefs.set('theme', Prefs.light() ? 'dark' : 'light'); applyTheme(); }
        return;
      case Z.SPORTS:   // 0 the games page's button, 1 the star filter left of it
        if (st.sport === 1) { Prefs.set('favOnlyCard', !Prefs.favOnly('Card')); renderSports(); }
        else openGamesPage();
        return;
      case Z.GAMES:
        activateGamesPage();
        return;
      case Z.FAVS:
        activateFavs();
        return;
      case Z.CARDS:
        var target = pickTarget(cards[st.card]);
        if (target) launcher(target.app.id, target.app.title, target.params)();
        return;
      case Z.RECENT:
        if (recent) launcher(recent.id, recent.title)();
        return;
      case Z.BANNER:
        openGallery();
        return;
      case Z.FILMS:
        if (!Data.hasKey()) openKey('tmdb');
        else if (!filmList().length) return;
        else if (st.fbrowse) openFilm(filmList()[filmIndex]);
        else {   // browsing: the film before loads now too (the next one is ready already)
          var fl = filmList(), before = fl[(filmIndex - 1 + fl.length) % fl.length];
          st.fbrowse = true;
          filmImg(before);
          Data.note(before.id);
          updateFocus();
        }
        return;
      case Z.FILM:
        activateFilm();
        return;
      case Z.LBX:
      case Z.RTX:
        activateList(listOf(st.zone));
        return;
      case Z.LBF:
        activateFriends();
        return;
      case Z.GALLERY:
        galOk();
        return;
      case Z.SHELF:
        if (shelf[st.shelf] && !shelf[st.shelf].skel) launcher(shelf[st.shelf].id, shelf[st.shelf].title)();
        return;
      case Z.DRAWER:
        if (drawerItems[st.drawer]) drawerItems[st.drawer].run();
        return;
      case Z.APPS:
        if (others[st.grid]) launcher(others[st.grid].id, others[st.grid].title)();
        return;
      case Z.SETTINGS:
        if (!st.pane) { st.pane = true; st.row = 0; updateFocus(); return; }   // into the section's rows
        if (rowsNow[st.row]) { rowsNow[st.row].step(1); if (st.zone === Z.SETTINGS) renderSettings(); }
        return;
      case Z.EDIT:
        activateEdit();
        return;
      case Z.LANG:
        closeLanguages(true);
        return;
      case Z.SPORTSET:
        activateGames();
        return;
      case Z.CITY:
        activateCity();
        return;
      case Z.KEY:
        activateKey();
        return;
    }
  }

  function selectTab(i) {
    if (i === st.tab) return;
    st.tab = i;
    // A tab opens at its first pick, its row at the start: at once, not sliding from the last tab's place.
    st.card = 0;
    var holder = $('cards');
    holder.style.webkitTransition = holder.style.transition = 'none';
    renderCards();
    layoutCards();   // renderCards returns early when this tab's picks are the same
    void holder.offsetWidth;   // the row is laid out where it lands before the slide comes back
    holder.style.webkitTransition = holder.style.transition = '';
  }

  function move(dx, dy) {
    var tiles = $('tiles').children, cardNodes = $('cards').children;
    switch (st.zone) {
      case Z.SHELF:
        if (dx < 0 && st.shelf === 0 && recent) st.zone = Z.RECENT;
        else if (dx) st.shelf = Math.max(0, Math.min(shelf.length - 1, st.shelf + dx));
        else if (dy > 0) { openDrawer(); return; }
        else if (dy < 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = nearest(cardNodes, centerX(tiles[st.shelf])); }
          else st.zone = panelAbove(centerX(tiles[st.shelf]));   // the card above it
          var lc = listOf(st.zone);
          if (lc) {   // from below: the last row of the column above
            var off = lc.lead ? 1 : 0, m = lc.items.length - off, right = lc.cols > 1 && m > lc.per && centerX(tiles[st.shelf]) > centerX($(lc.id));
            st[lc.rowKey] = m > 0 ? off + Math.min(m, right ? 2 * lc.per : lc.per) - 1 : lc.items.length ? 0 : listTop(lc);
          }
        }
        break;
      case Z.RECENT:   // on the shelf's row, left of the apps
        if (dx > 0 && shelf.length) { st.zone = Z.SHELF; st.shelf = shelfFirst; }
        else if (dy > 0) { openDrawer(); return; }
        else if (dy < 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = 0; }
          else st.zone = panelZones()[0];
        }
        break;
      case Z.FILMS:   // left and right: another film; up: the header; down: the shelf below it
        if (dx) moveFilms(dx);
        else if (dy < 0) { st.zone = Z.TOP; st.top = SETTINGS_BUTTON; }
        else if (dy > 0 && shelf.length) { st.zone = Z.SHELF; st.shelf = nearest(tiles, centerX($('films'))); }
        break;
      case Z.LBX:
      case Z.RTX:
        moveList(listOf(st.zone), dx, dy);
        return;
      case Z.LBF:
        if (dy) st.lbf = Math.max(0, Math.min(Prefs.lbFriends().length, st.lbf + dy));
        break;
      case Z.FILM:
        if (dy && sheetFilm) st.frow = Math.max(0, Math.min(filmRows(sheetFilm).length - 1, st.frow + dy));
        break;
      case Z.BANNER:   // the photos
        if (dx) besidePanel(dx);
        else if (dy < 0) { st.zone = Z.TOP; st.top = SETTINGS_BUTTON; }
        else if (dy > 0) {   // the shelf's tile below it (the recent app's too)
          var below = centerX($('banner'));
          if (recent && (!shelf.length || Math.abs(centerX($('recent')) - below) < Math.abs(centerX(tiles[nearest(tiles, below)]) - below))) st.zone = Z.RECENT;
          else if (shelf.length) { st.zone = Z.SHELF; st.shelf = nearest(tiles, below); }
        }
        break;
      case Z.GALLERY:
        galMove(dx, dy);
        return;
      case Z.GAMES:
        moveGamesPage(dx, dy);
        return;
      case Z.FAVS:
        moveFavs(dx, dy);
        return;
      case Z.SPORTS:   // the games card's buttons: the star filter (1), then the one to its page (0)
        if (dx && st.sport === (dx < 0 ? 1 : 0)) besidePanel(dx);
        else if (dx) st.sport = dx < 0 ? 1 : 0;
        else if (dy < 0) { st.zone = Z.TOP; st.top = SETTINGS_BUTTON; }
        else if (shelf.length) st.zone = Z.SHELF;
        break;
      case Z.CARDS:
        if (dx) st.card = Math.max(0, Math.min(cards.length - 1, st.card + dx));
        else if (dy < 0) { st.zone = Z.TOP; st.top = st.tab; }
        else if (shelf.length) { st.zone = Z.SHELF; st.shelf = nearest(tiles, centerX(cardNodes[st.card])); }
        break;
      case Z.TOP:
        if (dx) {
          st.top = Math.max(firstButton(), Math.min(SETTINGS_BUTTON, st.top + dx));   // the tabs are off: they can't hold focus
          if (st.top === WIFI_BUTTON && !network) st.top += dx;
          if (st.top < 3) selectTab(st.top);   // as on Apple TV: focusing a tab selects it
        } else if (dy > 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = Math.min(cards.length - 1, st.top < 3 ? 0 : cards.length - 1); }
          else st.zone = panelZones()[panelZones().length - 1];   // the card under the buttons
          var tc = listOf(st.zone);
          if (tc) st[tc.rowKey] = listTop(tc);   // from above: its tab or its highlight
        }
        break;
      case Z.DRAWER:
        if (dx) st.drawer = Math.max(0, Math.min(drawerItems.length - 1, st.drawer + dx));
        else if (dy < 0) { closeDrawer(); return; }
        break;
      case Z.APPS:
        var g = st.grid + dx + dy * 5;
        if (g >= 0 && g < others.length && (dx === 0 || Math.floor(g / 5) === Math.floor(st.grid / 5))) st.grid = g;
        break;
      case Z.SETTINGS:
        if (!st.pane) {   // the sections: up/down shows another one's rows, right goes into them
          var to = Math.max(0, Math.min(SETTINGS_SECTIONS.length - 1, st.sect + dy));
          if (dx > 0) { st.pane = true; st.row = 0; }
          else if (to !== st.sect) { st.sect = to; st.sub = ''; st.row = 0; settingsOff = settingsShown = 0; renderSettings(); return; }
        } else if (dy) st.row = Math.max(0, Math.min(rowsNow.length - 1, st.row + dy));
        else if (dx && rowsNow[st.row]) {
          var r = rowsNow[st.row];
          if (cycler(r)) { r.step(dx); if (st.zone === Z.SETTINGS) renderSettings(); }
          else if (dx < 0) { if (st.sub) { closeSub(); return; } st.pane = false; }   // up a level
          else if (r.value === '›' || r.opens) { r.step(1); if (st.zone === Z.SETTINGS) renderSettings(); }
        }
        break;
      case Z.EDIT:
        moveEdit(dx, dy);
        return;
      case Z.LANG:
        if (dy) st.lang = Math.max(0, Math.min(languageChoices().length - 1, st.lang + dy));
        break;
      case Z.SPORTSET:
        if (dy) st.srow = Math.max(0, Math.min(gamesRows().length - 1, st.srow + dy));
        else if (dx && st.sgame < 0 && st.stab !== (dx > 0 ? 1 : 0)) { st.stab = dx > 0 ? 1 : 0; st.srow = 0; renderGames(); return; }
        break;
      case Z.CITY:
        if (dy) st.city = Math.max(0, Math.min(cityRows() - 1, st.city + dy));
        break;
      case Z.KEY:
        if (dy) st.key = Math.max(0, Math.min(keyRows() - 1, st.key + dy));
        break;
    }
    updateFocus();
  }

  function back() {
    if (st.zone === Z.EDIT && st.held) { dropApp(); return; }
    if (st.zone === Z.EDIT && st.epop >= 0) { st.epop = -1; renderEditMenu(); return; }
    if (st.zone === Z.EDIT) {
      setClass($('shelfedit'), 'open', false);
      settingsReturn('shelf');
      return;
    }
    if (st.zone === Z.SETTINGS && st.sub) { closeSub(); return; }   // to the Seções button
    if (st.zone === Z.SETTINGS && st.pane) { st.pane = false; updateFocus(); return; }   // back to the sections
    if (st.zone === Z.LANG) { closeLanguages(false); return; }
    if (st.zone === Z.SPORTSET) { backGames(); return; }
    if (st.zone === Z.GAMES) {
      if (Prefs.sportsLoad() === null) chooseLoad('demand');   // closed without a pick: on demand, never asked again
      else if (st.gact >= 0) closeGameMenu(); else if (st.ginfo >= 0) closeSources(); else if (st.gdrop >= 0) { st.gdrop = -1; renderGamesPage(); }
      else if (tree.section) closeSection(); else closeGamesPage();
      return;
    }
    if (st.zone === Z.FAVS) { backFavs(); return; }
    if (st.zone === Z.CITY) { closeCities(false); return; }
    if (st.zone === Z.KEY) { if (keyAsking) askRemoveKey(false); else closeKey(); return; }
    if (st.zone === Z.ABOUT) { closeAbout(); return; }
    if (st.zone === Z.PHOTOS) { closePhotos(); return; }
    if (st.zone === Z.FILM) { closeFilm(); return; }
    if (st.zone === Z.FILMS && st.fbrowse) { st.fbrowse = false; updateFocus(); return; }
    if (st.zone === Z.LBF) { closeFriends(); return; }
    if (st.zone === Z.GALLERY) { galBack(); return; }
    if (sheetOpen()) { closeSheets(); return; }
    if (st.zone === Z.DRAWER) { closeDrawer(); return; }
    if (st.zone !== Z.SHELF && shelf.length) { st.zone = Z.SHELF; updateFocus(); return; }
    TV.back();
  }

  /** The pointer focuses what it's over (the Magic Remote, or a mouse when previewing). */
  function hover(node, zone, index) {
    node.onmouseover = function () {
      if (saverOn || (sheetOpen() !== sheetZone(zone))) return;
      if (zone === Z.DRAWER && st.zone !== Z.DRAWER) return;
      if (zone !== Z.DRAWER && st.zone === Z.DRAWER && zone !== Z.SHELF) return;
      if (zone === Z.TOP && index < 3) return;   // the tabs are hidden
      if (zone === Z.SHELF && st.zone === Z.DRAWER) closeDrawer();
      st.zone = zone;
      if (zone === Z.TOP) { st.top = index; if (index < 3) selectTab(index); }
      else if (zone === Z.CARDS) st.card = index;
      else if (zone === Z.SHELF) st.shelf = index;
      else if (zone === Z.DRAWER) st.drawer = index;
      else if (zone === Z.APPS) st.grid = index;
      else if (zone === Z.SPORTS) st.sport = index;
      else if (zone === Z.FILM) st.frow = index;
      else if (listOf(zone)) { var hc = listOf(zone); if (index < 0 && -1 - index !== st[hc.tabKey]) { st.zone = zone; pickTab(hc, -1 - index); return; } st[hc.rowKey] = index; }
      else if (zone === Z.LBF) st.lbf = index;
      else if (zone === Z.SPORTSET) st.srow = index;
      else if (zone === Z.GAMES) {   // -6 Try again, -5 the tree, -4 the ?, -3 the day, -2 the star, -1 the search, 0 on
        // the games; -100 - n the days, -200 - n a game's menu, -300 - n the tree's rows, -400 - n the first-run choices,
        // -500 the sources' Highlightly row
        if (st.ginfo >= 0 || index === -500) { if (index !== -500 || st.ginfo < 0) return; }   // its popup open: only its row
        else if (index <= -400) { if (Prefs.sportsLoad() === null) st.gfirst = -400 - index; }
        else if (Prefs.sportsLoad() === null) return;
        else if (index <= -300) { if (st.gact < 0 && st.gdrop < 0) { st.grow = -5; st.gtree = -300 - index; } }
        else if (index <= -200) { if (st.gact >= 0) st.gact = -200 - index; }   // the game menu's entries
        else if (index <= -100) { if (st.gdrop >= 0) st.gdrop = -100 - index; } else if (st.gdrop < 0 && st.gact < 0) st.grow = index;
        focusGames();
        return;
      }
      else if (zone === Z.FAVS) { st.fpos = index; focusFavs(); return; }
      else if (zone === Z.SETTINGS) { if (index <= -100) { if (st.pane || st.sect !== -100 - index) { st.pane = false; st.sect = -100 - index; st.sub = ''; st.row = 0; settingsOff = settingsShown = 0; renderSettings(); } } else { st.pane = true; st.row = index; } }
      else if (zone === Z.EDIT) { if (index <= -200) { if (st.epop >= 0) st.epop = -200 - index; } else if (!st.held && st.epop < 0) st.edit = index; }
      else if (zone === Z.LANG) st.lang = index;
      else if (zone === Z.CITY) st.city = index;
      else if (zone === Z.KEY) st.key = index;
      updateFocus();
    };
    node.onclick = function () {
      if (zone === Z.GAMES && st.gact >= 0 && index > -200) { closeGameMenu(); return; }   // a click beside the game's menu
      node.onmouseover();
      activate();
    };
  }

  // MARK: - Toast

  var toastTimer = 0;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    setClass(t, 'on', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { setClass(t, 'on', false); }, 6000);
  }

  // MARK: - Night, clock, screensaver

  var lastNight = null;

  /** Dark (Graphite), or light (Lavanda: body.light over the dark rules, home.css's last block, tools/lavanda.py). */
  function checkNight() {
    setClass(body, 'night', true);
    var light = Prefs.light();
    setClass(body, 'light', light);
    if (light === lastNight) return;
    lastNight = light;
    document.documentElement.style.background = light ? '#E2D3F5' : '#0E0D10';
    try { localStorage.setItem('btv.light', light ? 'true' : 'false'); } catch (e) {}   // for index.html, next start
  }

  /** The mode just changed: at once, no reload. The logos that have a light version come again. */
  function applyTheme() {
    checkNight();
    renderTop();
    updateFocus();
    sportsShown = '';
    renderSports();
    if (st.zone === Z.SETTINGS) renderSettings();
  }

  var saverOn = false, idleAt = Date.now(), saverIndex = 0, saverTimer = 0, saverGen = 0, saverPick = null;

  /** "photos" (the picks' photos, as it always was) or "clock": what the screen shows when nobody touches it. */
  function saverMode() { return Prefs.saver(); }

  /** Dim, as the person picked it: off, low, medium, high, or automatic (medium from 22:00 to 07:00). */
  function dimName() {
    var v = Prefs.dim();
    return v === 'low' ? tr('dim|Low') : v === 'medium' ? tr('dim|Medium') : v === 'high' ? tr('dim|High')
      : v === 'auto' ? tr('Automatic') : tr('Off');
  }

  function dimLevel() {
    var v = Prefs.dim();
    if (v === 'auto') { var h = new Date().getHours(); return h >= 22 || h < 7 ? 2 : 0; }
    return v === 'low' ? 1 : v === 'medium' ? 2 : v === 'high' ? 3 : 0;
  }

  /** The panel's brightness is a private API: this is a black layer over the picture instead. */
  function applyDim() {
    var level = dimLevel();
    $('dim').className = 'layer' + (level ? ' d' + level : '');
  }

  /** The screensaver's photos: the person's own (just the photos, no clock), else the picks with an app on the TV. */
  function saverPhotos() {
    var mine = myPhotos();
    if (mine.length) return mine.map(function (url) { return {url: url}; });
    return Data.showcase().filter(function (p) { return p.backdrop && Data.usable(p.app); });
  }

  // Each photo moves the whole time, and the next one fades in over it while it still moves, so the movement never
  // stops (home.css: #saver .photo, its transform lasts SHOW + 2 fades). By its shape: a wide photo fills the screen
  // and the camera glides right across it; a tall or square one (phone photos) stays whole on its own blurred colors,
  // as in the banner, and slowly zooms in.
  var SAVER_SHOW = 10000, SAVER_WIDE = 1.3;   // width / height from which a photo fills the screen (4:3 and wider)

  function saverLayer(s) {
    var layer = el('div', 'photo', s), c = el('canvas', 'fill', layer);
    c.width = 192;
    c.height = 108;
    el('div', 'pic', layer);
    return layer;
  }

  function showSaver() {
    var photos = saverPhotos();
    saverOn = true;
    setClass($('sports'), 'still', true);   // the rolling names wait under the screensaver
    saverPick = null;
    var s = $('saver');
    s.innerHTML = '';
    setClass(s, 'mine', !!(photos.length && photos[0].url));
    var a = saverLayer(s), b = saverLayer(s);
    el('div', 'shade', s);
    el('div', 'top', s);
    var clock = el('div', 'clock', s);   // top right, over your photos too
    el('div', 'time', clock);
    el('div', 'date', clock);
    var film = el('div', 'film', s), swap = 0;   // bottom left, the film's details (not over your photos)
    var front = a, fails = 0, gen = ++saverGen;   // gen: a photo still loading when the saver was hidden and shown again is dropped
    function next() {
      if (!saverOn || gen !== saverGen) return;
      tickSaverClock(clock);
      var p = photos.length ? photos[saverIndex++ % photos.length] : null;
      if (!p) { saverTimer = setTimeout(next, SAVER_SHOW); return; }
      var url = p.url || Data.image(p.backdrop, 'original'), img = new Image(), back = front === a ? b : a;
      function go() {
        if (!saverOn || gen !== saverGen) return;
        fails = 0;
        // Still and unseen at the start (inline !important: lite TVs force their transitions off with !important)...
        back.style.setProperty('-webkit-transition', 'none', 'important');
        back.style.setProperty('transition', 'none', 'important');
        var wide = img.naturalWidth / Math.max(1, img.naturalHeight) >= SAVER_WIDE;
        setClass(back, 'wide', wide);
        if (!wide) blurFill(back.firstChild, img);
        back.style.webkitTransform = back.style.transform = wide ? 'translateX(0)' : 'scale(1)';
        back.lastChild.style.backgroundImage = 'url("' + url + '")';
        void back.offsetWidth;
        back.style.removeProperty('-webkit-transition');
        back.style.removeProperty('transition');
        // ...then it fades in moving, and the one in front keeps moving while it fades out.
        back.style.webkitTransform = back.style.transform = wide ? 'translateX(-240px)' : 'scale(1.05)';
        setClass(back, 'on', true);
        setClass(front, 'on', false);
        front = back;
        saverPick = p.url ? null : p;
        // With Watch from the screensaver on, OK opens this title's app (any other key only closes).
        var target = saverPick && Prefs.saverWatch() ? pickTarget(p) : null;
        // The old details fade out, the new ones in, while the photos cross.
        setClass(film, 'out', true);
        clearTimeout(swap);
        swap = setTimeout(function () { saverFilm(film, saverPick, target); setClass(film, 'out', false); }, 600);
        saverTimer = setTimeout(next, SAVER_SHOW);
      }
      img.onload = function () { if (img.decode) img.decode().then(go, go); else go(); };   // decoded before it shows
      img.onerror = function () {   // every photo failing waits SAVER_SHOW, not a spin
        if (gen === saverGen) saverTimer = setTimeout(next, ++fails < photos.length ? 0 : SAVER_SHOW);
      };
      img.src = url;
    }
    setClass(s, 'on', true);
    next();
  }

  /** The film's block: where it is, the title, score, year, length, synopsis, genres and the OK hint (what's known). */
  function saverFilm(box, p, target) {
    box.innerHTML = '';
    if (!p) return;
    if (p.detailed && (p.app || p.cinema)) whereTo(el('div', 'from', box), p);
    el('div', 'title', box, p.title || '');
    if (!p.detailed) return;   // the rest comes with its details
    var facts = el('div', 'facts', box);
    if (p.vote) el('span', 'vote', facts, '★ ' + Data.decimal(p.vote));
    if (p.year) el('span', '', facts, p.year);
    if (p.length) el('span', '', facts, p.length);
    if (p.overview) el('div', 'about', box, p.overview);
    var genres = el('div', 'genres', box);
    (p.genres || []).forEach(function (g) { el('span', '', genres, g); });
    if (target) el('div', 'hint', box, trf('Press OK to watch on {app} · any other button to close', {app: target.app.title}));
  }

  function tickSaverClock(clock) {
    var d = new Date();
    clock.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    clock.children[1].textContent = formatDate('format|EEEE, MMMM d', d.getTime());
  }

  /** Ours, when it has something to show (without photos, LG's shows instead). now: the header's button, which shows
   *  the clock when there are no photos. */
  function startSaver() {
    if (saverOn || ambientOn) return;
    // No photos yet (a new install, before the picks load): Better TV's clock rather than LG's.
    if (saverMode() === 'clock' || !saverPhotos().length) showAmbient(); else showSaver();
  }

  function hideSaver() {
    saverOn = false;
    saverGen++;
    setClass($('sports'), 'still', false);
    clearTimeout(saverTimer);
    setClass($('saver'), 'on', false);
  }

  // MARK: - The clock screensaver: a clock, the date and the weather, drifting slowly for OLED panels

  var ambientOn = false;   // ticks with the 30 s interval at the end of the file

  function showAmbient() {
    if (ambientOn) return;
    var a = $('ambient');
    a.innerHTML = '';
    var shift = el('div', 'shift', a);
    el('div', 'clock', shift);
    el('div', 'date', shift);
    var side = el('div', 'side', shift);
    el('div', 'temp', side);
    el('div', 'cond', side);
    ambientOn = true;
    setClass(a, 'on', true);
    tickAmbient();
  }

  function tickAmbient() {
    if (!ambientOn) return;
    var a = $('ambient'), d = new Date(), w = Prefs.weather() ? Data.weather : null;
    a.querySelector('.clock').textContent = formatDate('format|h:mm', d.getTime());
    a.querySelector('.date').textContent = formatDate('format|EEEE, MMMM d', d.getTime());
    // The forecast as it is now (a new one comes every 30 minutes), and only with the weather card on.
    a.querySelector('.temp').textContent = w ? Data.degrees(w.temp) : '';
    a.querySelector('.cond').textContent = w ? Data.condition(w.code, w.isDay) : '';
    // A clock that never moves burns into an OLED: it drifts (40 × 26 px, a 10 minute cycle).
    var phase = 2 * Math.PI * (d.getTime() / 1000 % 600) / 600, shift = a.querySelector('.shift');
    shift.style.webkitTransform = shift.style.transform =
      'translate(' + Math.round(40 * Math.sin(phase)) + 'px,' + Math.round(26 * Math.sin(2 * phase + 0.7)) + 'px)';
  }

  function hideAmbient() {
    ambientOn = false;
    setClass($('ambient'), 'on', false);
  }

  // The helper opens Better TV on its screensaver when LG's would show over another app (home-helper.js watchSaver):
  // a button then goes back to that app.
  var saverFrom = '';

  function poke(ok) {
    idleAt = Date.now();
    var from = saverFrom;
    saverFrom = '';
    if (ambientOn) { hideAmbient(); if (from) TV.launch(from); return true; }
    if (!saverOn) return false;
    var target = ok && Prefs.saverWatch() ? pickTarget(saverPick) : null;
    hideSaver();
    if (target) launcher(target.app.id, target.app.title, target.params)();
    else if (from) TV.launch(from);
    return true;
  }

  /** Opened by the helper for the screensaver ({saver: true, from: appId}): ours at once. */
  function saverLaunch(e) {
    var p = e && e.detail;
    try { if (!p || typeof p === 'string') p = JSON.parse(p || window.PalmSystem.launchParams || '{}'); } catch (x) { p = null; }
    if (!p || !p.saver) return false;
    saverFrom = typeof p.from === 'string' ? p.from : '';
    if (saverMode() === 'off' && saverFrom) { TV.launch(saverFrom); saverFrom = ''; return true; }   // the helper's copy of the settings was old
    startSaver();   // at once (no home screen first): the clock until the films come in (Data.onChange below)
    loadPhotos(saverPhotosIn);
    return true;
  }

  /** Opened by the helper on the clock for want of photos: the photos' screensaver once they're in. */
  function saverPhotosIn() {
    if (saverFrom && ambientOn && saverMode() !== 'clock' && saverPhotos().length) { hideAmbient(); showSaver(); }
  }

  // MARK: - Keys

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (poke(k === TV.keys.ok)) { e.preventDefault(); return; }   // the first press only wakes the screen (or OK watches)
    if (typing(k)) return;
    if (k === TV.keys.left) move(-1, 0);
    else if (k === TV.keys.right) move(1, 0);
    else if (k === TV.keys.up) move(0, -1);
    else if (k === TV.keys.down) move(0, 1);
    else if (k === TV.keys.ok) activate();
    else if (k === TV.keys.back || k === 27 || k === 8) back();
    else return;
    e.preventDefault();
  });
  // Only a real move: the TV sends mousemove without one when an app opens (seen: ours went back to Amazon 5 s in).
  var mouseAt = '';
  document.addEventListener('mousemove', function (e) {
    var at = e.screenX + ',' + e.screenY;
    if (mouseAt && at !== mouseAt) poke();
    mouseAt = at;
  });

  /**
   * In a text field, the keys type (← → move in the text, Delete erases). OK or the keyboard's Done searches (or saves); Back,
   * its Cancel or ↑ ↓ leave the field. True: handled here.
   */
  function typing(k) {
    var sheet = st.zone === Z.CITY ? 'citypick' : st.zone === Z.KEY ? 'keypick' : st.zone === Z.LBF ? 'lbfriends' : st.zone === Z.GAMES ? 'gamespage' : st.zone === Z.FAVS ? 'favpage' : '';
    if (!sheet || !typingIn(sheet)) return false;
    if (k === TV.keys.ok) { if (st.zone === Z.CITY) searchCity(); else if (st.zone === Z.KEY) saveKey(); else if (st.zone === Z.LBF) addFriend(); else closeField(sheet); }
    else if (k === TV.keys.back || k === 27) { closeField(sheet); updateFocus(); }
    else if (k === TV.keys.up || k === TV.keys.down) { closeField(sheet); move(0, k === TV.keys.up ? -1 : 1); }
    return true;   // anything else types into the field
  }

  // MARK: - Start

  function renderAll() {
    renderRecent();
    renderStatus();
    renderTop();
    cards = [];
    renderCards();
    renderShelf();
    renderDrawer();
    renderClock();
    checkNight();
    if (st.zone === Z.SETTINGS) renderSettings();
    updateFocus();
  }

  /** hide_apps in config.properties: left out of the shelf, All Apps and the picks, by id or name (part of it). */
  var HIDE = (CONFIG.hideApps || []).map(function (s) { return s.toLowerCase(); });
  function hidden(app) {
    var id = (app.id || '').toLowerCase(), title = (app.title || '').toLowerCase();
    for (var i = 0; i < HIDE.length; i++) if (id.indexOf(HIDE[i]) >= 0 || title.indexOf(HIDE[i]) >= 0) return true;
    return false;
  }

  // The last app and input lists, so a cold start draws the shelf at once instead of after the TV lists its apps
  // (about 2 s on webOS 25). The fresh lists replace them right after.
  var LISTS = 'btv.lists', allApps = [];

  function useApps(list) {
    allApps = list;
    apps = list.filter(function (a) { return !hidden(a); });
    Data.setApps(apps);
    pickShelf();
  }

  /** done(changed): false when the TV's lists are the ones already drawn (a wake), so the shelf and drawer stay. */
  var listsSig = '';
  function loadApps(done) {
    TV.apps(function (list) {
      useApps(list);
      TV.inputs(function (list2) {
        inputs = list2;
        var sig = JSON.stringify([list, list2]), changed = sig !== listsSig;
        listsSig = sig;
        try { if (changed) localStorage.setItem(LISTS, JSON.stringify({apps: list, inputs: list2})); } catch (e) {}
        if (done) done(changed);
      });
    });
  }

  function lastLists() {
    var last = null;
    try { last = JSON.parse(localStorage.getItem(LISTS) || 'null'); } catch (e) {}
    if (!last || !last.apps || !last.apps.length) return false;
    // The TV's icon urls only last until it restarts: draw the kept logos (or a placeholder) until the fresh list.
    useApps(last.apps.map(function (a) { return {id: a.id, title: a.title, icon: '', color: a.color, cached: true}; }));
    inputs = last.inputs || [];
    return true;
  }

  /** Back to the home screen (the app was opened again): the shelf, everything closed, the first tab at its first pick. */
  function reset() {
    hideSaver();
    hideAmbient();
    closeSheets();
    st.zone = Z.SHELF;
    st.shelf = 0;
    st.card = 0;
    selectTab(0);
    updateFocus();
    restInDrawer();   // drawer_first: out again at once, not only after the TV lists its apps
  }

  Data.onChange(function () {
    saverPhotosIn();
    renderStatus();
    renderSports();
    renderFilms();
    renderList(lbx);
    renderList(rtx);
    renderCards();
    renderPanels();
    checkNight();
  });

  /** drawer_first: the home screen rests with the drawer open (shelf in the middle, inputs and weather below). */
  function restInDrawer() {
    if (!CONFIG.drawerFirst || !drawerItems.length || st.zone !== Z.SHELF) return;
    st.zone = Z.DRAWER;
    st.drawer = 0;
    updateFocus();
  }

  function reopened(e) {
    // LG: with handlesRelaunch the app has to come to the front itself, or opening it again while it runs shows nothing.
    if (window.PalmSystem && window.PalmSystem.activate) window.PalmSystem.activate();
    reset();
    saverFrom = '';
    if (saverLaunch(e)) return;
    loadApps(function (changed) { if (changed) { renderShelf(); renderDrawer(); } restInDrawer(); Data.refresh(); });
  }

  window.addEventListener('resize', fit);
  document.addEventListener('webOSRelaunch', reopened);   // LG: opened again while running
  // Changes made on the phone (order, on or off the TV, deleted) reach the banner within PHOTOS_EVERY. One small local
  // request, only while the home screen shows; the banner redraws only when the list changed.
  var PHOTOS_EVERY = 20000;
  setInterval(function () { if (!document.hidden && st.zone !== Z.PHOTOS) loadPhotos(); }, PHOTOS_EVERY);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { saverFrom = ''; mouseAt = ''; hideSaver(); hideAmbient(); galPause(); photosGen++; clearTimeout(photosTimer); return; }   // stops My Photos' polling
    if (st.zone === Z.PHOTOS) openPhotos();   // and back
    idleAt = Date.now();
    loadPhotos();
    renderClock();
    checkNight();
    applyDim();
    loadApps(function (changed) { if (changed) { renderShelf(); renderDrawer(); } updateFocus(); Data.refresh(); });
  });

  I18N.set(Prefs.language());
  checkNight();   // now, from the last forecast: not after the TV lists its apps, with the day look until then
  // LG's screensaver waits whenever ours will show (over a sheet too), not without photos: with Off, LG's runs. Ours
  // starts at its own time (Wait in Home Settings), so LG asking early (every 3 min) doesn't start it before then.
  TV.holdScreenSaver(function () { return saverMode() !== 'off'; },
    function () { if (Date.now() - idleAt >= Prefs.saverAfter() * 60000) startSaver(); });
  fit();
  applyDim();
  tickClock();
  if (!lastLists()) {   // the first start: placeholders where the apps go
    shelf = [];
    for (var sk = 0; sk < FEW_APPS; sk++) shelf.push({id: '', title: '', skel: true});
  }
  renderAll();
  layoutPanels();   // first: a card off the home loads nothing
  renderBanner();
  hover($('banner'), Z.BANNER, 0);
  hover($('films'), Z.FILMS, 0);
  renderSports();
  // The names are measured to fit (fitTeams): again once Sora is in, or a fallback font's widths stay. load(), not
  // ready: ready can come before the page has even asked for the font.
  if (document.fonts && document.fonts.load) document.fonts.load('600 26px Sora').then(function () { sportsShown = ''; renderSports(); });
  setTimeout(renderStatus, 20500);   // the weather placeholder ends even if the forecast never comes
  TV.network(function (n) {
    var had = !!network;
    network = n;
    if (st.zone === Z.TOP && st.top === WIFI_BUTTON && !n) st.top = MODE_BUTTON;
    renderStatus();
    if (had !== !!n) { renderTop(); updateFocus(); } else showNet();
    askWifi();
  });
  // webOS 11 can drop the page in the background and load it again when Better TV is opened, and then leaves it under
  // LG Home (seen on the TV): the page has to come to the front itself. Only when the Home helper just asked (`at`, its
  // clock): the TV also reloads a crashed page by itself, with the last params, and that must not cover a film.
  try { if (Date.now() - JSON.parse(window.PalmSystem.launchParams).at < 20000) window.PalmSystem.activate(); } catch (e) {}
  if (!saverLaunch()) loadPhotos();
  sendReminders();   // the helper keeps them too (a file): this puts it in step with ours, one local request
  loadApps(function (changed) {
    if (changed) renderAll();
    restInDrawer();
    Data.refresh();
  });
  setInterval(function () {
    if (document.hidden) return;   // the wake refreshes everything
    checkNight();
    Data.refresh();
    askWifi();
    applyDim();   // automatic: medium from 22:00, off again at 07:00
    if (saverMode() !== 'off' && !saverOn && !ambientOn && Date.now() - idleAt > Prefs.saverAfter() * 60000) {
      startSaver();
    }
    if (saverOn) tickSaverClock($('saver').querySelector('.clock'));
    if (ambientOn) tickAmbient();
  }, 30000);

  // For the browser preview and tests.
  window.BetterTV = {state: st, move: move, activate: activate, back: back, showSaver: showSaver, hideSaver: hideSaver, toast: toast,
    showAmbient: showAmbient, hideAmbient: hideAmbient, applyDim: applyDim};
})();
