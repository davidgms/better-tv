// A game's logo made into a white mask for assets/symbols/ (the tree and the cards tint it, as the other symbols): its
// light parts stay, its dark parts go (the 6 in Rainbow Six's badge, the car in Rocket League's shield), cropped and
// at most 160 px. Drawn by the preview's headless Chromium (--remote-debugging-port=9333).
//   node tools/game_logos.mjs <logo.png> <symbol name>
// The logos (Liquipedia commons, the games' own): r6 Rainbow_Six_Siege_X_default_allmode.png, mlbb
// Mobile_Legends_allmode.png, rocketleague Rocket_League_default_darkmode.png, overwatch Overwatch_2_default_darkmode.png,
// callofduty Call_of_Duty_Default_darkmode.png, freefire Free_Fire_default_2022_allmode.png.
import { readFileSync, writeFileSync } from 'node:fs';
const [input, name] = process.argv.slice(2);
const src = 'data:image/png;base64,' + readFileSync(input).toString('base64');
const page = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const js = `new Promise(function (done) {
  var img = new Image();
  img.onload = function () {
    var c = document.createElement('canvas'), w = img.naturalWidth, h = img.naturalHeight;
    c.width = w; c.height = h;
    var g = c.getContext('2d'); g.drawImage(img, 0, 0);
    var d = g.getImageData(0, 0, w, h), p = d.data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var i = 0; i < p.length; i += 4) {
      var light = Math.max(p[i], p[i + 1], p[i + 2]), k = Math.min(1, Math.max(0, (light - 70) / 70));   // dark goes
      var a = Math.round(p[i + 3] * k);
      p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a;
      if (a > 8) { var x = (i / 4) % w, y = Math.floor(i / 4 / w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    g.putImageData(d, 0, 0);
    var s = Math.min(160 / (x1 - x0 + 1), 160 / (y1 - y0 + 1)), o = document.createElement('canvas');
    o.width = Math.round((x1 - x0 + 1) * s); o.height = Math.round((y1 - y0 + 1) * s);
    var og = o.getContext('2d'); og.imageSmoothingQuality = 'high';
    og.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, o.width, o.height);
    done(o.toDataURL('image/png'));
  };
  img.src = ${JSON.stringify(src)};
})`;
const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
const url = r.result.result.value;
writeFileSync(`assets/symbols/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
console.log(`assets/symbols/${name}.png`);
process.exit(0);
