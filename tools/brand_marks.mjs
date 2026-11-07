// The streaming services' and channels' small marks for "where to watch" (the games page's rows, a game's menu; Twitch's and YouTube's are in svg_symbols.mjs): each
// one's logo as a white mask in assets/symbols/<name>.png, shown on its brand's color (home.js MARKS). The logos come
// from Iconify's API, from sets free to ship: Simple Icons (CC0), CoreUI Brands (CC0), theSVG (MIT) and Streamline
// Logos (CC BY 4.0, credited in assets/symbols/LICENSE-brand-marks.txt). A colored logo becomes one color: what it
// draws stays (a /hole after the icon: its white parts go, as in Globo's sphere). Drawn by the preview's headless Chromium (--remote-debugging-port=9333).
//   node tools/brand_marks.mjs            every mark
//   node tools/brand_marks.mjs espn nba   only these
import { writeFileSync } from 'node:fs';
const LOGOS = {
  appletv: 'simple-icons:appletv', hbomax: 'simple-icons:hbomax', nbc: 'simple-icons:nbc',
  netflix: 'simple-icons:netflix', paramount: 'simple-icons:paramountplus', dazn: 'simple-icons:dazn', fox: 'simple-icons:fox',
  cbs: 'simple-icons:cbs', kick: 'simple-icons:kick', fubo: 'simple-icons:fubo', sky: 'simple-icons:sky', f1: 'simple-icons:f1',
  nba: 'simple-icons:nba', mlb: 'simple-icons:mlb', nhl: 'simple-icons:nhl', bilibili: 'simple-icons:bilibili',
  facebook: 'simple-icons:facebook', hulu: 'cib:hulu', espn: 'thesvg-color:espn', peacock: 'thesvg-color:peacock',
  globo: 'thesvg-color:globo-tv/hole', primevideo: 'streamline-logos:amazon-prime-video-logo-2-solid',
  disney: 'streamline-logos:disney-plus-logo-solid',
  // not a brand: the games page's gymnastics (Material Symbols, Apache 2.0, as the other symbols)
  gymnastics: 'material-symbols:sports-gymnastics-rounded',
  // two esports games' own logos (Simple Icons, CC0); the other games' come from tools/game_logos.mjs
  pubg: 'simple-icons:pubg', fortnite: 'simple-icons:fortnite' };
const only = process.argv.slice(2);
const page = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
for (const [name, icon] of Object.entries(LOGOS)) {
  if (only.length && !only.includes(name)) continue;
  const [set, hole] = icon.split('/');
  const svg = await (await fetch('https://api.iconify.design/' + set.replace(':', '/') + '.svg?height=160')).text();
  if (!/^<svg/.test(svg)) { console.log('missing ' + icon); continue; }
  const js = `new Promise(function (done) {
    var img = new Image();
    img.onload = function () {
      var s = 160 / Math.max(img.naturalWidth, img.naturalHeight), w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      var d = g.getImageData(0, 0, w, h), p = d.data;
      for (var i = 0; i < p.length; i += 4) {   // one color: what it draws stays (with a hole, less where it's white)
        if (${!!hole}) p[i + 3] = Math.round(p[i + 3] * Math.min(1, Math.max(0, (255 - Math.min(p[i], p[i + 1], p[i + 2])) / 90)));
        p[i] = p[i + 1] = p[i + 2] = 255;
      }
      g.putImageData(d, 0, 0);
      done(c.toDataURL('image/png'));
    };
    img.src = ${JSON.stringify('data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'))};
  })`;
  const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
  writeFileSync(`assets/symbols/${name}.png`, Buffer.from(r.result.result.value.split(',')[1], 'base64'));
  console.log(`assets/symbols/${name}.png  ${icon}`);
}
process.exit(0);
