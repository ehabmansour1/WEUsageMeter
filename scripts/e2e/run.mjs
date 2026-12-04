// End-to-end test of the real extension against a local mock of my.te.eg:  npm run e2e
// Loads extension/ into a throwaway headless Chrome (DevTools pipe + Extensions.loadUnpacked),
// maps my.te.eg to a local HTTPS server, and checks three refreshes:
//   saved login → logs in and reads 58/249;  no login → needLogin;  wrong password → loginFailed.
// Needs Chrome and openssl (Git for Windows ships it). No internet is used.
import { spawn, execFileSync } from 'node:child_process';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(here, '..', '..', 'extension');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'weu-e2e-'));
const chromePath = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
].find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// self-signed certificate for my.te.eg
const key = path.join(tmp, 'key.pem'), cert = path.join(tmp, 'cert.pem');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1',
  '-subj', '/CN=my.te.eg', '-addext', 'subjectAltName=DNS:my.te.eg'], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const page = fs.readFileSync(path.join(here, 'mock-site.html'));
const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
  if (req.url.includes('/busiservice/')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ header: { retCode: '0' }, body: [{ freeUnitTypeName: 'Home Internet', total: 249, used: 191, remain: 58, measureUnit: 'GB', expireTime: '2026-12-16 23:59:59' }] }));
  } else { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

async function scenario(name, creds, expect) {
  const profile = fs.mkdtempSync(path.join(tmp, 'p-'));
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
    '--no-first-run', `--user-data-dir=${profile}`, `--host-resolver-rules=MAP my.te.eg:443 127.0.0.1:${port}`,
    '--ignore-certificate-errors', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [out, inp] = [chrome.stdio[3], chrome.stdio[4]];
  let id = 0, buf = '';
  const pending = new Map();
  inp.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } }
  });
  const cdp = (method, params = {}, sessionId) => new Promise((r) => { const i = ++id; pending.set(i, r); out.write(JSON.stringify({ id: i, method, params, sessionId }) + '\0'); });
  try {
    const loaded = await cdp('Extensions.loadUnpacked', { path: extDir });
    if (loaded.error) throw new Error('loadUnpacked: ' + loaded.error.message);
    const ext = loaded.result.id;
    const { result: { targetId } } = await cdp('Target.createTarget', { url: `chrome-extension://${ext}/popup.html` });
    const { result: { sessionId } } = await cdp('Target.attachToTarget', { targetId, flatten: true });
    await sleep(800);
    const ev = async (expression) => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.result?.value;
    if (creds) await ev(`chrome.storage.local.set({ creds: ${JSON.stringify(creds)} })`);
    const started = await ev(`chrome.runtime.sendMessage({ type: 'refresh' })`);
    if (!started || !started.started) throw new Error('refresh did not start: ' + JSON.stringify(started));
    let state = '', data;
    for (let s = 0; s < 60 && !/idle|error|needLogin|loginFailed/.test(state); s++) {
      await sleep(1000);
      data = await ev(`chrome.storage.local.get(null)`);
      state = data?.status?.state || '';
    }
    const problem = expect(state, data);
    const trace = (data?.debug?.lastRun?.trace || []).map((l) => '      ' + l).join('\n');
    console.log(`${problem ? '✖' : '✔'} ${name}: ${state}${problem ? ' — ' + problem : ''}`);
    if (problem) { console.log(trace); process.exitCode = 1; }
  } catch (e) {
    console.log(`✖ ${name}: ${e.message}`); process.exitCode = 1;
  } finally {
    chrome.kill(); await sleep(700);
  }
}

if (!chromePath) { console.log('Chrome not found; set CHROME=/path/to/chrome'); process.exit(1); }
await scenario('saved login: logs in and reads usage', { number: '0225551234', password: 'pw123' }, (state, d) => {
  const u = d?.usage?.units?.[0];
  if (state !== 'idle') return 'expected idle';
  if (!u || u.remaining !== 58 || u.total !== 249 || u.unit !== 'GB') return 'wrong usage ' + JSON.stringify(d?.usage);
});
await scenario('no saved login: asks for it', null, (state) => (state === 'needLogin' ? null : 'expected needLogin'));
await scenario('wrong password: stops after two tries', { number: '0225551234', password: 'nope' }, (state) => (state === 'loginFailed' ? null : 'expected loginFailed'));
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
