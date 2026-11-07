// The Wi-Fi button's icons (assets/symbols/wifi_0..3.png, wifi_off.png): masks where the lit parts are opaque and the
// unlit ones at 28%, so one .sym shows the signal. Drawn by a headless Chromium with --remote-debugging-port=9333
// (docs: the local preview in temp/). Usage: node tools/wifi_symbols.mjs
import { writeFileSync } from 'node:fs';
const PARTS = ['<circle cx="12" cy="19.2" r="1.9" fill="#fff" stroke="none"/>',
  '<path d="M8.46 15.46A5 5 0 0 1 15.54 15.46"/>', '<path d="M5.64 12.64A9 9 0 0 1 18.36 12.64"/>',
  '<path d="M2.81 9.81A13 13 0 0 1 21.19 9.81"/>'];
const SLASH = '<path d="M4 3.5L20.5 21"/>';
const svg = (lit, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="168" height="168" fill="none"
  stroke="#fff" stroke-width="2.5" stroke-linecap="round">${PARTS.map((p, i) => `<g opacity="${i <= lit ? 1 : 0.28}">${p}</g>`).join('')}${extra || ''}</svg>`;
const icons = { wifi_0: svg(0), wifi_1: svg(1), wifi_2: svg(2), wifi_3: svg(3), wifi_off: svg(-1, SLASH) };
const page = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width: 168, height: 168, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
for (const [name, s] of Object.entries(icons)) {
  const html = `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${s}`;
  await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await new Promise(r => setTimeout(r, 300));
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 168, height: 168, scale: 1 } });
  writeFileSync(`assets/symbols/${name}.png`, Buffer.from(shot.result.data, 'base64'));
}
await send('Emulation.clearDeviceMetricsOverride');
process.exit(0);
