// Icons drawn from SVG (the rest come from the Material Symbols font, make_symbols.py), as white masks in
// assets/symbols/: the Wi-Fi button's (wifi_0..3, wifi_off: the lit parts opaque, the unlit at 28%, so one .sym shows
// the signal) and the key hints' keycaps (key_lr, key_ud, key_back). Drawn by a headless Chromium with
// --remote-debugging-port=9333 (the local preview in temp/). Usage: node tools/svg_symbols.mjs
import { writeFileSync } from 'node:fs';
const PARTS = ['<circle cx="12" cy="19.2" r="1.9" fill="#fff" stroke="none"/>',
  '<path d="M8.46 15.46A5 5 0 0 1 15.54 15.46"/>', '<path d="M5.64 12.64A9 9 0 0 1 18.36 12.64"/>',
  '<path d="M2.81 9.81A13 13 0 0 1 21.19 9.81"/>'];
const SLASH = '<path d="M4 3.5L20.5 21"/>';
const svg = (lit, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168" fill="none"
  stroke="#fff" stroke-width="2.5" stroke-linecap="round">${PARTS.map((p, i) => `<g opacity="${i <= lit ? 1 : 0.28}">${p}</g>`).join('')}${extra || ''}</svg>`;
const icons = { wifi_0: svg(0), wifi_1: svg(1), wifi_2: svg(2), wifi_3: svg(3), wifi_off: svg(-1, SLASH),
  key_lr: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 16" width="180" height="96"><path d="M8 0L0 8l8 8zM22 0l8 8-8 8z" fill="#fff"/></svg>`,
  key_ud: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 30" width="96" height="180"><path d="M0 8L8 0l8 8zM0 22l8 8 8-8z" fill="#fff"/></svg>`,
  key_back: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168" fill="none" stroke="#fff"
    stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3"/></svg>` };
// The games page's states and the first-run choice's points (the canvas's own strokes).
const stroke = (d, w) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168" fill="none" stroke="#fff" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
Object.assign(icons, {
  warning: stroke('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.3"/>'),
  globe: stroke('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  search_x: stroke('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8.3 8.3l4.4 4.4M12.7 8.3l-4.4 4.4"/>'),
  pt_plus: stroke('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.6),
  pt_minus: stroke('<path d="M12 7v6M12 17.5v.5"/>', 2.6),
  // Seções › Layout: the home's two cards side by side.
  layout: stroke('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M13.5 5v14"/>'),
  // Seções › Filmes: a clapperboard.
  videocam: stroke('<rect x="2" y="7" width="14" height="11" rx="2"/><path d="M16 11l6-3v9l-6-3z"/><circle cx="6" cy="4" r="2"/><circle cx="12" cy="4" r="2"/>'),   // a film camera, two reels: in cinemas
  movie: stroke('<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9.5h18M7.5 5l2.5 4.5M12.5 5l2.5 4.5M17.5 5l2.5 4.5"/>') });
// The game menu's watch apps, their small marks (white on the brand's color, home.js APP_MARKS): Twitch's glitch (Simple
// Icons, CC0) and YouTube's play triangle.
Object.assign(icons, {
  twitch: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168"><path fill="#fff" fill-rule="evenodd" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/></svg>`,
  youtube: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168"><path fill="#fff" d="M8.5 5.5v13L19 12z"/></svg>` });
const SIZE = { key_lr: [180, 96], key_ud: [96, 180] };
const page = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
for (const [name, s] of Object.entries(icons)) {
  const [w, h] = SIZE[name] || [168, 168];
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const html = `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${s}`;
  await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await new Promise(r => setTimeout(r, 300));
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  writeFileSync(`assets/symbols/${name}.png`, Buffer.from(shot.result.data, 'base64'));
}
await send('Emulation.clearDeviceMetricsOverride');
process.exit(0);
