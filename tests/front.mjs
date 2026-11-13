// Front-end scenarios: node tests/front.mjs  (needs Node 22+, python3, Chromium; see tests/README.md)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync, existsSync, unlinkSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL = 'file://' + join(ROOT, 'out/webos/index.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const procs = [], dirs = [];
let server = null, photoDir = '';
const cleanup = () => {
  procs.forEach(p => { try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {} });
  if (server) try { server.close(); } catch (e) {}
  dirs.forEach(d => { try { rmSync(d, { recursive: true, force: true }); } catch (e) {} });
};

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const base = join(homedir(), '.cache/ms-playwright');
  if (existsSync(base)) for (const d of readdirSync(base).sort().reverse()) {
    const p = join(base, d, 'chrome-linux64/chrome');
    if (d.startsWith('chromium-') && existsSync(p)) return p;
  }
  for (const n of ['google-chrome', 'chromium']) {
    try { return execFileSync('which', [n]).toString().trim(); } catch (e) {}
  }
  throw new Error('no Chromium found: set CHROME');
}
const freePort = () => new Promise(r => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });

// --- CDP ---
let ws, msgId = 0; const pending = {};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++msgId, t = setTimeout(() => rej(new Error('CDP timeout ' + method)), 20000);
  pending[id] = m => { clearTimeout(t); res(m); };
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async js => {
  const r = (await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true })).result;
  if (r.exceptionDetails) throw new Error('page: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
  return r.result.value;
};
// Polls js until truthy, or throws after ms.
async function until(js, what, ms = 8000) {
  const end = Date.now() + ms; let v;
  while (Date.now() < end) { try { v = await ev(js); } catch (e) { v = null; } if (v) return v; await sleep(100); }
  throw new Error('timeout waiting for ' + what);
}
const B = 'BetterTV';
const zone = () => ev(`${B}.state.zone`);
const key = async (k, settle = 350) => { await ev(`${B}.${k}; 1`); await sleep(settle); };
const move = (dx, dy, settle) => key(`move(${dx},${dy})`, settle);
const ok = settle => key('activate()', settle);
const back = settle => key('back()', settle);
function eq(a, b, what) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); }
function yes(v, what) { if (!v) throw new Error('expected: ' + what); }
const isOpen = id => ev(`/(^| )open( |$)/.test(document.getElementById('${id}').className)`);

// Reloads the page with these prefs and waits for the shelf.
async function load(prefs = { language: 'pt' }) {
  await send('Page.navigate', { url: URL });
  await until(`document.readyState==='complete'`, 'page load');
  await ev(`localStorage.clear(); localStorage.setItem('btv.prefs', JSON.stringify(${JSON.stringify(prefs)})); 1`);
  await send('Page.navigate', { url: URL });
  await until(`window.${B} && document.querySelectorAll('#tiles .tile').length > 0`, 'shelf tiles');
  await sleep(1500);
}
const toBanner = async () => { await ev(`${B}.state.zone='shelf'; ${B}.state.shelf=0; 1`); await move(0, -1, 600); };
const toTop = async n => { await ev(`${B}.state.zone='top'; ${B}.state.top=${n}; 1`); };

// --- test photos ---
async function makePhotos(dir, n) {
  const jpgs = await ev(`(function(){var out=[];for(var i=0;i<${n};i++){var r=[];[[640,360],[480,270]].forEach(function(s){var c=document.createElement('canvas');c.width=s[0];c.height=s[1];
    var x=c.getContext('2d');x.fillStyle='hsl('+(i*29)+',60%,40%)';x.fillRect(0,0,s[0],s[1]);x.fillStyle='#fff';x.font='80px sans-serif';x.fillText(i+1,40,160);
    r.push(c.toDataURL('image/jpeg',0.8).split(',')[1]);});out.push(r);}return out;})()`);
  jpgs.forEach((p, i) => {
    const name = `20261107-p${String(i + 1).padStart(2, '0')}.jpg`;
    writeFileSync(join(dir, name), Buffer.from(p[0], 'base64'));
    writeFileSync(join(dir, name + '.thumb'), Buffer.from(p[1], 'base64'));
  });
}
// Deletes photos past the first `keep`.
const keepPhotos = keep => readdirSync(photoDir).forEach(f => {
  const m = f.match(/-p(\d+)\.jpg/);
  if (m && +m[1] > keep) unlinkSync(join(photoDir, f));
});

// --- scenarios ---
const S = [];
const scenario = (name, fn) => S.push({ name, fn });
const NPHOTOS = 12;
const galState = () => ev(`(function(){var g=document.getElementById('gallery');return {zone:${B}.state.zone,open:/(^| )on( |$)/.test(g.className),count:(g.querySelector('.count')||{}).textContent||''}})()`);

scenario('start-up: zone and shelf tiles', async () => {
  await load();
  yes(await zone(), 'a zone');
  yes(await ev(`document.querySelectorAll('#tiles .tile').length`) > 0, 'shelf tiles');
});

scenario('focus moves: shelf, banner, sports star', async () => {
  await load();
  await ev(`${B}.state.zone='shelf'; 1`);
  await move(0, -1, 600);
  eq(await zone(), 'banner', 'up from shelf');
  await move(1, 0, 600);
  eq([await zone(), await ev(`${B}.state.sport`)], ['sports', 1], 'right to the sports star');
  await move(-1, 0, 600);
  eq(await zone(), 'banner', 'left back');
});

scenario('layout: games on the left at 40 / 60, one card, moves between them', async () => {
  await load({ language: 'pt', panelL: 'games', panelR: 'photos', split: 40 });
  eq(await ev(`[document.getElementById('sports').style.left, document.getElementById('sports').style.width, document.getElementById('banner').style.left]`),
    ['76px', '693px', '805px'], 'games left at 40 %');
  await ev(`${B}.state.zone='shelf'; ${B}.state.shelf=0; 1`);
  await move(0, -1);
  eq(await zone(), 'sports', 'up from the first tile: the left card');
  await ev(`${B}.state.sport=0; 1`);
  await move(1, 0);
  eq(await zone(), 'banner', 'right from the games page button: the photos');
  await move(-1, 0);
  eq([await zone(), await ev(`${B}.state.sport`)], ['sports', 0], 'left back: its nearest button');
  await load({ language: 'pt', panels: 1 });
  eq(await ev(`[getComputedStyle(document.getElementById('sports')).display, document.getElementById('banner').style.width]`), ['none', '1768px'], 'one card');
  await ev(`${B}.state.zone='top'; ${B}.state.top=6; 1`);
  await move(0, 1);
  eq(await zone(), 'banner', 'down from the buttons: the only card');
});

scenario('films card without a key: its button opens the TMDB key, Back returns to it', async () => {
  await load({ language: 'pt', panelL: 'films', panelR: 'games', tmdbKey: '' });   // '' wins over config.properties' key
  yes(await ev(`!!document.querySelector('#films .nokey .add')`), 'the Adicionar chave button');
  await ev(`${B}.state.zone='shelf'; ${B}.state.shelf=0; 1`);
  await move(0, -1);
  eq(await zone(), 'films', 'up from the first tile: the films');
  await ok(500);
  eq(await zone(), 'key', 'OK opens the key sheet');
  await back(300);
  eq(await zone(), 'films', 'Back: on the films again');
});

scenario('Rotten Tomatoes card: asks for the keys, its tabs take the focus', async () => {
  await load({ language: 'pt', panelL: 'photos', panelR: 'rottentomatoes', tmdbKey: '', mdbKey: '' });
  eq(await ev(`document.querySelector('#rtx .empty').textContent`), 'Os filmes precisam de uma chave grátis do TMDB', 'no keys: the TMDB one first');
  await load({ language: 'pt', panelL: 'photos', panelR: 'rottentomatoes', tmdbKey: 'x', mdbKey: '' });
  eq(await ev(`document.querySelector('#rtx .empty').textContent`), 'O Rotten Tomatoes precisa de uma chave grátis do MDBList', 'no MDBList key');
  await ev(`${B}.state.zone='top'; ${B}.state.top=6; 1`);
  await move(0, 1);
  eq([await zone(), await ev(`${B}.state.rrow`)], ['rtx', -1], 'down from the buttons: the Recentes tab');
  await move(1, 0);
  eq([await ev(`${B}.state.rtab`), await ev(`document.querySelector('#rtx .tab.on').textContent`)], [1, 'Nos seus apps'], 'right: Nos seus apps, picked');
  await move(-1, 0);
  await move(-1, 0);
  eq(await zone(), 'banner', 'left past Recentes: the photos');
});

scenario('Letterboxd card: tabs take the focus, Amigos without friends says where to add them', async () => {
  await load({ language: 'pt', panelL: 'photos', panelR: 'letterboxd' });
  await ev(`${B}.state.zone='top'; ${B}.state.top=6; 1`);
  await move(0, 1);
  eq([await zone(), await ev(`${B}.state.lrow`)], ['lbx', -1], 'down from the buttons: the Em alta tab');
  await move(1, 0);
  eq([await ev(`${B}.state.ltab`), await ev(`document.querySelector('#lbx .tab.on').textContent`)], [1, 'Amigos'], 'right: Amigos, picked');
  yes(/Ajustes › Seções › Filmes/.test(await ev(`document.querySelector('#lbx .empty').textContent`)), 'where to add friends');
  await move(-1, 0);
  await move(-1, 0);
  eq(await zone(), 'banner', 'left past Em alta: the photos');
});

scenario('gallery: open, browse, menu, view, back', async () => {
  await load();
  await toBanner();
  await ok(1500);
  eq(await zone(), 'gallery', 'gallery zone');
  await until(`/(^| )on( |$)/.test(document.getElementById('gallery').className)`, 'gallery open');
  await move(1, 0, 150); await move(1, 0, 1200);
  const c = (await galState()).count;
  yes(new RegExp(`3 de ${NPHOTOS}\\b`).test(c), `count "3 de ${NPHOTOS}", got "${c}"`);
  const menu = () => ev(`/(^| )menu( |$)/.test(document.getElementById('gallery').className)`);
  await move(0, 1, 700);
  yes(await menu(), 'down opens the menu');
  await back(400);
  yes(!(await menu()) && (await galState()).open, 'Back closes only the menu');
  await move(0, 1, 700);
  await ok(1000);
  yes(!(await menu()) && (await galState()).open, 'OK views the photo and closes the menu');
  await back(1500);
  eq(await zone(), 'banner', 'back on banner');
  eq((await galState()).open, false, 'gallery closed');
  await ok(1500);
  yes(/3 de /.test((await galState()).count), 'photo index kept, got ' + (await galState()).count);
  await back(1500);
});

scenario('gallery: closed by a relaunch', async () => {
  await load();
  await toBanner(); await ok(1500);
  eq(await zone(), 'gallery', 'gallery zone');
  await ev(`document.dispatchEvent(new Event('webOSRelaunch')); 1`);
  await sleep(600);
  const g = await galState();
  yes(!g.open && g.zone !== 'gallery', 'gallery closed and left: ' + JSON.stringify(g));
});

scenario('screensaver: photos that all fail do not spin', async () => {
  await load();
  await ev(`window.__n = 0; window.Image = function () {
    var i = document.createElement('img');
    Object.defineProperty(i, 'src', {set: function () { window.__n++; setTimeout(function () { if (i.onerror) i.onerror(); }, 0); }});
    return i;
  }; ${B}.showSaver(); 1`);
  await sleep(1500);
  const n = await ev(`window.__n`);
  await ev(`${B}.hideSaver(); 1`);
  yes(n <= NPHOTOS + 2, 'a bounded number of tries, got ' + n);
});

scenario('gallery: one photo and no photos', async () => {
  keepPhotos(1);
  await load();
  await toBanner(); await ok(1500);
  const one = await galState();
  yes(one.zone === 'gallery' && /1 de 1\b/.test(one.count), 'one photo: ' + JSON.stringify(one));
  await move(1, 0, 400);
  yes(/1 de 1\b/.test((await galState()).count), 'right stays on 1 de 1');
  await back(1500);
  keepPhotos(0);
  await load();
  await toBanner(); await ok(800);
  yes(!(await galState()).open, 'no gallery without photos');
});

scenario('settings: sections on the left, Seções rows on the right', async () => {
  await load();
  await toTop(6);
  await ok(800);
  const st = () => ev(`(function(){var s=${B}.state;return [s.zone,s.sect,s.pane,s.row]})()`);
  const keys = () => ev(`document.querySelector('#settings .box > .keys').textContent`);
  eq(await st(), ['settings', 0, false, 0], 'opens on Geral, on the left');
  yes(/Abrir/.test(await keys()) && /Fechar/.test(await keys()), 'left: Abrir, Fechar');
  await move(0, 1, 200);
  await move(0, 1, 300);
  eq(await ev(`document.querySelector('#settings .ptitle').textContent`), 'Seções', 'the pane shows Seções');
  eq(await ev(`[].map.call(document.querySelectorAll('#settings .pane .row.btn'),function(r){return r.childNodes[1].textContent})`),
    ['Layout', 'Apps', 'Fotos', 'Filmes', 'Próximos jogos', 'Clima', 'Cotações'], 'Seções: a button per home section');
  eq(await ev(`document.querySelectorAll('#settings .box > .title .sym').length`), 0, 'the title has no icon');
  await move(1, 0, 300);
  eq(await st(), ['settings', 2, true, 0], 'right goes into the rows');
  yes(/Voltar/.test(await keys()), 'inside: Voltar');
  await move(-1, 0, 300);
  eq(await st(), ['settings', 2, false, 0], 'left on a link row: back to the sections');
  await ok(300);
  await back(300);
  eq(await st(), ['settings', 2, false, 0], 'Back inside: back to the sections, on Seções');
  const focused = () => ev(`(document.querySelector('#settings .pane .row.focus')||{}).textContent||''`);
  await move(0, -1, 200);
  await move(0, -1, 300);   // Geral
  await ok(300);
  await ok(600);
  eq(await zone(), 'lang', 'Idioma opens the languages');
  await back(600);
  eq(await st(), ['settings', 0, true, 0], 'Back from Idioma: on its row, in the pane');
  yes(/Idioma/.test(await focused()), 'focus on Idioma, got ' + await focused());
  await back(300);
  await move(0, 1, 200);
  await move(0, 1, 300);   // Seções
  await ok(300);
  const title = () => ev(`document.querySelector('#settings .ptitle').textContent`);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await ok(400);
  eq(await title(), 'Próximos jogos', 'the Próximos jogos button opens its rows, titled');
  eq(await st(), ['settings', 2, true, 0], 'on its first row');
  await ok(600);
  eq(await zone(), 'sportset', 'Escolher campeonatos opens, a level deeper');
  await back(600);
  eq(await st(), ['settings', 2, true, 0], 'Back from Escolher campeonatos: on its row');
  yes(/Escolher campeonatos/.test(await focused()), 'focus on Escolher campeonatos, got ' + await focused());
  eq(await ev(`${B}.state.sub`), 'games', 'still in Próximos jogos');
  await back(400);
  eq(await ev(`${B}.state.sub`), '', 'Back: to the Seções buttons');
  eq(await st(), ['settings', 2, true, 4], 'on the Próximos jogos button');
  await move(0, 1, 150);
  await ok(400);
  eq(await title(), 'Clima', 'Clima opens its rows');
  yes(/Mostrar o clima/.test(await focused()), 'its switch first, got ' + await focused());
  await move(-1, 0, 400);
  eq(await st(), ['settings', 2, true, 5], 'left on the switch: back on the Clima button');
  await back(300);
  await move(0, -1, 150);
  await move(0, -1, 300);   // Geral
  await ok(300);
  await move(0, 1, 300);   // Modo: a ‹ › row
  const words = (await keys()).match(/Mudar/g) || [];
  eq(words.length, 1, 'a cycler: one Mudar, got ' + await keys());
  eq(await ev(`[].map.call(document.querySelectorAll('#settings .box > .keys .prompt')[0].querySelectorAll('.kc'),function(k){return k.className})`),
    ['kc', 'kc lr'], 'its prompt has both keycaps, OK and ◀▶');
  const mode = await ev(`Prefs.light()`);
  await ok(300);
  eq(await ev(`Prefs.light()`), !mode, 'OK changes it too');
  await ok(300);
  await back(300);
  await back(800);
  yes(!(await isOpen('settings')), 'Back on the sections closes Ajustes');
});

scenario('Apps exibidos: add, menu, reorder, remove', async () => {
  await load();
  await toTop(6);
  await ok(800);
  await move(0, 1, 200);
  await move(0, 1, 200);
  await ok(300);
  await move(0, 1, 200);
  await ok(800);
  eq(await zone(), 'edit', 'Seções > Apps exibidos opens the grid');
  const names = () => ev(`[].map.call(document.querySelectorAll('#shelfedit .etile .word'),function(w){return w.textContent})`);
  const shown = () => ev(`document.querySelectorAll('#shelfedit .etiles')[0].children.length`);
  const keys = () => ev(`document.querySelector('#shelfedit .keys').textContent`);
  const before = await names(), n = await shown();
  yes(n > 2 && before.length > n, 'shown ' + n + ' of ' + before.length);
  yes(/Opções/.test(await keys()), 'a shown app: Opções');
  await ok(300);
  eq(await ev(`${B}.state.epop`), 1, 'OK opens the menu on Ordenar');
  await ok(300);
  yes(await ev(`${B}.state.held`), 'Ordenar holds the app');
  yes(/Mover/.test(await keys()) && /Pronto/.test(await keys()), 'held: Mover, Pronto');
  const slot = () => ev(`document.querySelectorAll('#shelfedit .etile')[${B}.state.edit].parentNode.style.transform`);
  const at0 = await slot();
  await move(0, -1, 300);
  eq(await slot(), at0, 'Up from the first row while held: no move');
  await move(1, 0, 300);
  await ok(400);
  const moved = await names();
  eq([moved[0], moved[1]], [before[1], before[0]], 'right then OK: the app moved one place');
  const saved = await ev(`Prefs.shelf()`);
  yes(saved && saved.length === n, 'the order is saved in the prefs');
  await back(600);
  await ok(800);
  eq(await zone(), 'edit', 'Apps exibidos again');
  const again = await names();
  eq([again[0], again[1]], [before[1], before[0]], 'the order survives reopening');
  await ok(300);
  await move(0, -1, 200);
  eq(await ev(`${B}.state.epop`), 0, 'up: Remover');
  await ok(400);
  eq(await shown(), n - 1, 'Remover hides it');
  for (let i = 0; i < 4 && (await ev(`${B}.state.edit`)) < n - 1; i++) await move(0, 1, 200);
  yes(/Adicionar/.test(await keys()), 'a hidden app: Adicionar, got ' + await keys());
  await ok(400);
  eq(await shown(), n, 'OK adds it back');
  while ((await shown()) > 1) {   // remove until one is left
    await ev(`${B}.state.edit = 0; 1`);
    await ok(300);
    await move(0, -1, 150);
    await ok(300);
  }
  await ev(`${B}.state.edit = 0; 1`);
  await ok(300);
  await move(0, -1, 200);
  eq(await ev(`${B}.state.epop`), 1, 'one app shown: Up skips the greyed Remover');
  await ev(`document.querySelectorAll('#shelfedit .emenu .act')[0].onmouseover(); 1`);
  await ok(300);
  eq(await shown(), 1, 'Remover does nothing on the last app');
  eq(await ev(`${B}.state.held`), false, 'and does not grab it');
  await back(300);
  await back(600);
  eq(await zone(), 'settings', 'Back to Ajustes');
  eq(await ev(`${B}.state.pane`), true, 'on the Apps exibidos row');
});

scenario('settings sheet: gear opens, Back closes', async () => {
  await load();
  await toTop(6);
  await ok(800);
  yes(await isOpen('settings'), 'settings open');
  await back(800);
  yes(!(await isOpen('settings')), 'settings closed');
});

scenario('language switch to en', async () => {
  const t = () => ev(`document.querySelector('#buttons .round.last .tip').textContent`);
  await load({ language: 'pt' });
  eq(await t(), 'Ajustes', 'pt');
  eq(await ev(`Object.keys(I18N_CATALOGUES)`), ['pt'], 'only the chosen catalogue loads');
  await load({ language: 'en' });
  eq(await t(), 'Settings', 'en');
  eq(await ev(`Object.keys(I18N_CATALOGUES)`), [], 'English loads none');
  await ev(`I18N.load('de', function () { I18N.set('de'); window.__de = 1; }); 1`);
  await until(`window.__de === 1`, 'de catalogue');
  eq(await ev(`tr('Home Settings')`), 'Start-Einstellungen', 'switch loads de at once');
});

scenario('light mode toggle', async () => {
  await load({ language: 'pt' });
  yes(!(await ev(`document.body.classList.contains('light')`)), 'dark at start');
  await toTop(4);
  await ok(800);
  yes(await ev(`document.body.classList.contains('light')`), 'body.light');
});

scenario('games page: opens from sports card, Back closes', async () => {
  await load({ language: 'pt', sportsLoad: 'demand' });
  await ev(`document.querySelector('#sports .more').onmouseover(); 1`);
  await ok(1200);
  yes(await isOpen('gamespage'), 'games page open');
  yes(await ev(`!!document.querySelector('#gamespage .tree')`), 'games tree');
  yes(/Voltar/.test(await ev(`document.querySelector('#gamespage .box > .keys').textContent`)), 'keys row');
  await back(1000);
  yes(!(await isOpen('gamespage')), 'games page closed');
});

scenario('favorites page: tree, esports group, keys row', async () => {
  await load({ language: 'pt' });
  await toTop(6);
  await ok(800);
  await move(0, 1, 200);
  await move(0, 1, 300);   // Seções
  await ok(300);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await move(0, 1, 150);
  await ok(400);   // Próximos jogos
  await ev(`(function(){var r=[].filter.call(document.querySelectorAll('#settings .pane .row'),function(x){return /favorit/i.test(x.textContent)})[0];r.onmouseover();r.onclick();return 1})()`);
  await sleep(800);
  yes(await isOpen('favpage'), 'favorites page open');
  const keys = () => ev(`document.querySelector('#favpage .box > .keys').textContent`);
  const nodes = () => ev(`[].map.call(document.querySelectorAll('#favpage .tree .node'),function(x){return x.getAttribute('data-key')})`);
  eq((await nodes())[0], 'mine', 'Seus favoritos first');
  yes(/Desfavoritar/.test(await keys()), 'a favorite card: Desfavoritar');
  await move(-1, 0, 300);
  yes(/Ver/.test(await keys()), 'the tree: Ver');
  const head = (await nodes()).indexOf('sect:esports');
  await ev(`${B}.state.fpos = ${-100 - head}; 1`);
  await move(0, 0, 100);
  await ok(600);
  yes((await nodes()).length > head + 1, 'eSports opens');
  yes(/Fechar/.test(await keys()), 'open group: Fechar');
  await back(600);
  eq((await nodes()).length, head + 1, 'Back closes eSports');
  eq(await ev(`${B}.state.fpos`), -100 - head, 'focus on its title');
  await back(800);
  yes(!(await isOpen('favpage')), 'second Back closes the page');
});

scenario('screensaver show/hide', async () => {
  await load();
  await ev(`${B}.showSaver(); 1`);
  await until(`document.getElementById('saver').className !== 'layer'`, 'saver on', 4000);
  await ev(`${B}.hideSaver(); 1`);
  await until(`document.getElementById('saver').className === 'layer'`, 'saver off', 4000);
});

// --- main ---
async function main() {
  console.log('building preview');
  execFileSync('python3', [join(ROOT, 'webos/build.py'), '--preview'], { cwd: ROOT, stdio: 'ignore', timeout: 120000 });
  yes(existsSync(join(ROOT, 'out/webos/index.html')), 'preview built');

  const profile = mkdtempSync(join(tmpdir(), 'btv-front-')); dirs.push(profile);
  photoDir = join(profile, 'photos'); mkdirSync(photoDir);
  const port = await freePort();
  procs.push(spawn(chromePath(), ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + join(profile, 'chrome'), '--window-size=1920,1080', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore', detached: true }));
  let page;
  for (let i = 0; i < 300 && !page; i++) {   // 30 s: a cold CI runner once took over 10 s
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page'); } catch (e) {}
    if (!page) await sleep(100);
  }
  yes(page, 'chrome page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

  // Stand-in Home helper on 8090 with generated photos.
  await makePhotos(photoDir, NPHOTOS);
  const H = join(ROOT, 'webos/home-helper'), req = createRequire(import.meta.url), quiet = () => {};
  const rem = req(join(H, 'reminders')).reminders(join(profile, 'reminders.json'), quiet, quiet);
  const lp = req(join(H, 'wiki')).wiki(join(profile, 'logos'), quiet, () => new Promise(() => {}));
  // The page asks 127.0.0.1:8090; if something else holds it, use a free port and point the built copy there.
  const hport = (await new Promise(r => createServer().once('error', () => r(false)).listen(8090, function () { this.close(() => r(true)); }))) ? 8090 : await freePort();
  if (hport !== 8090) {
    const f = join(ROOT, 'out/webos/home.js');
    writeFileSync(f, readFileSync(f, 'utf8').replace('127.0.0.1:8090', '127.0.0.1:' + hport));
  }
  const helper = req(join(H, 'photos')).photos(photoDir, quiet, cb => cb(null, { total: 4e9, free: 2e9 }), rem, lp);
  server = helper.server;
  await new Promise(r => helper.listen(hport, r));

  let failed = 0;
  for (const s of S) {
    const t0 = Date.now();
    try {
      await Promise.race([s.fn(), sleep(90000).then(() => { throw new Error('scenario timeout'); })]);
      console.log('PASS', s.name, `(${Date.now() - t0} ms)`);
    } catch (e) { failed++; console.log('FAIL', s.name, '-', e.message); }
  }
  console.log(failed ? `${failed} of ${S.length} FAILED` : `all ${S.length} passed`);
  return failed;
}

const t0 = Date.now();
let code = 1;
try { code = (await main()) ? 1 : 0; } catch (e) { console.log('FAIL setup -', e.message); }
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
cleanup();
process.exit(code);
