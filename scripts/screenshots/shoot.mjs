// Regenerates docs/images/*.png from the demo data:  npm run shots
// Uses the Chrome you already have (headless, throwaway profile). Override with CHROME=path.
// Serves the repo over a local static server because the pages are ES modules.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const out = path.join(root, 'docs', 'images');
fs.mkdirSync(out, { recursive: true });

const chrome = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('Chrome not found; set CHROME=/path/to/chrome');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'weu-shot-'));
async function shot(url, file, w, h, { scale = 2, dark = false, light = false } = {}) {
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
    `--user-data-dir=${profile}`, `--window-size=${w},${h}`, `--force-device-scale-factor=${scale}`,
    '--virtual-time-budget=3000', `--screenshot=${path.join(out, file)}`,
  ];
  if (dark) args.push('--force-dark-mode', '--blink-settings=preferredColorScheme=0');
  if (light) args.push('--blink-settings=preferredColorScheme=1');
  // async: a sync spawn would block the static server this script runs
  await promisify(execFile)(chrome, [...args, url], { timeout: 60000 });
  console.log('wrote', file);
}

try {
  await shot(`${base}/extension/popup.html?demo`, 'popup.png', 340, 500, { light: true });
  await shot(`${base}/extension/popup.html?demo`, 'popup-dark.png', 340, 500, { dark: true });
  await shot(`${base}/extension/options.html?demo`, 'options.png', 760, 1180, { scale: 1, light: true });
  await shot(`${base}/scripts/screenshots/social.html`, 'social-preview.png', 1280, 640, { scale: 1 });
  await shot(`${base}/scripts/screenshots/social.html`, 'store-screenshot-1280x800.png', 1280, 800, { scale: 1 });
} finally {
  server.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
