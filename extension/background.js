// Service worker: runs refreshes, stores usage, draws the badge.
import { findUnits, mergeUnits, primaryUnit } from './parse.js';

// A refresh first loads my.te.eg in a hidden frame inside an offscreen document
// ('bg' below), so nothing appears on screen. If that fails it falls back to a
// minimized, unfocused window and remembers to use the window for a day.
const BG = 'bg';
const OVERVIEW = 'https://my.te.eg/echannel/#/accountoverview';
const DEFAULTS = { intervalMin: 120, lowThreshold: 10, notify: true };
const LIMIT_MS = { frame: 45_000, window: 90_000 };
const FRAME_RETRY_MS = 24 * 3600_000;

// Handlers read-modify-write storage, so run them one at a time.
let chain = Promise.resolve();
const serial = (f) => (chain = chain.then(f, f));

const local = chrome.storage.local;
const session = chrome.storage.session;

async function settings() {
  const { settings = {} } = await local.get('settings');
  return { ...DEFAULTS, ...settings };
}

async function setStatus(state, msg = '') {
  await local.set({ status: { state, msg, at: Date.now() } });
}

async function setupAlarm() {
  const s = await settings();
  await chrome.alarms.clear('refresh');
  if (s.intervalMin > 0) chrome.alarms.create('refresh', { delayInMinutes: 1, periodInMinutes: s.intervalMin });
}

// ---------- badge ----------
function short(n) {
  if (n == null) return '';
  if (n >= 10000) return Math.round(n / 1000) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  if (n < 10 && n % 1) return n.toFixed(1);
  return String(Math.round(n));
}

async function renderBadge() {
  const { usage } = await local.get('usage');
  const u = usage && primaryUnit(usage.units);
  if (!u) {
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: 'WE Usage: no data yet' });
    return;
  }
  const pct = u.total ? u.remaining / u.total : 1;
  const color = pct > 0.5 ? '#1f9d55' : pct > 0.2 ? '#d97706' : '#dc2626';
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  await chrome.action.setBadgeText({ text: short(u.remaining) });
  await chrome.action.setTitle({
    title: `${u.name}: ${u.remaining} remaining of ${u.total ?? '?'}\nUpdated ${new Date(usage.updatedAt).toLocaleString()}`,
  });
}

// ---------- low-quota notice ----------
async function maybeNotify(prev, next) {
  const s = await settings();
  if (!s.notify) return;
  const a = prev && primaryUnit(prev.units);
  const b = primaryUnit(next.units);
  if (!b || b.remaining == null) return;
  const was = a ? a.remaining : Infinity;
  if (b.remaining <= s.lowThreshold && was > s.lowThreshold) {
    chrome.notifications.create('low', {
      type: 'basic',
      iconUrl: 'icons/128.png',
      title: 'WE quota is running low',
      message: `${b.name}: ${b.remaining} left of ${b.total ?? '?'}.`,
    });
  }
}

// ---------- storing results ----------
async function commit(units, source) {
  if (!units || !units.length) return;
  const { usage: prev } = await local.get('usage');
  const usage = { units, updatedAt: Date.now(), source };
  await local.set({ usage });
  await renderBadge();
  await maybeNotify(prev, usage);
}

async function onJson(tabId, url, data) {
  const units = findUnits(data);
  const path = String(url).replace(/^.*\/busiservice\//, '').split('?')[0];
  const { debug = { calls: [], raw: {} } } = await local.get('debug');
  debug.calls = [{ path, at: Date.now(), units: units.length }, ...debug.calls.filter((c) => c.path !== path)].slice(0, 25);
  if (units.length || /freeunit|usage|balance|point/i.test(path)) {
    debug.raw[path] = JSON.stringify(data, null, 2).slice(0, 40_000);
  }
  await local.set({ debug });
  if (!units.length) return;

  const { json = {} } = await session.get('json');
  json[tabId] = { units, at: Date.now() };
  await session.set({ json });

  // No gauges read yet from this tab: store what the API said for now.
  const { dom = {} } = await session.get('dom');
  if (!dom[tabId] || Date.now() - dom[tabId].at > 60_000) await commit(units, 'api');
}

async function onDom(tabId, units) {
  const { dom = {} } = await session.get('dom');
  dom[tabId] = { units, at: Date.now() };
  await session.set({ dom });
  const { json = {} } = await session.get('json');
  const api = json[tabId] && Date.now() - json[tabId].at < 120_000 ? json[tabId].units : [];
  await commit(mergeUnits(units, api), 'page');

  const { run } = await session.get('run');
  if (run && run.tabId === tabId) setTimeout(() => serial(() => finish(tabId, 'idle')), 1500);
}

// ---------- refresh runs ----------
async function log(line) {
  const { run } = await session.get('run');
  if (!run) return;
  const t = ((Date.now() - run.started) / 1000).toFixed(1);
  run.trace = [...(run.trace || []), `+${t}s [${run.mode}] ${line}`].slice(-80);
  await session.set({ run });
}

async function refresh() {
  const { run } = await session.get('run');
  if (run && Date.now() - run.started < LIMIT_MS[run.mode] + 10_000) return { busy: true };
  const { frameFailedAt = 0 } = await local.get('frameFailedAt');
  const mode = Date.now() - frameFailedAt < FRAME_RETRY_MS ? 'window' : 'frame';
  await setStatus('refreshing');
  await startRun(mode, []);
  return { started: true };
}

async function startRun(mode, trace) {
  await closeOffscreen();
  const run = { mode, started: Date.now(), trace };
  if (mode === 'frame') {
    run.tabId = BG;
    await session.set({ run });
    await log('opening hidden page');
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
      justification: 'Read the WE usage numbers from my.te.eg in the background.',
    });
  } else {
    const win = await chrome.windows.create({ url: OVERVIEW, state: 'minimized', focused: false });
    run.tabId = win.tabs[0].id;
    run.windowId = win.id;
    await session.set({ run });
    await log('opened minimized window');
  }
  chrome.alarms.create('runTimeout', { delayInMinutes: LIMIT_MS[mode] / 60_000 });
}

async function endRun(run) {
  await session.remove('run');
  await chrome.alarms.clear('runTimeout');
  if (run.mode === 'frame') await closeOffscreen();
  else if (run.windowId) { try { await chrome.windows.remove(run.windowId); } catch (_) {} }
  const { json = {}, dom = {} } = await session.get(['json', 'dom']);
  delete json[run.tabId]; delete dom[run.tabId];
  await session.set({ json, dom });
}

async function saveTrace(run, result) {
  const { debug = { calls: [], raw: {} } } = await local.get('debug');
  debug.lastRun = { at: run.started, mode: run.mode, result, trace: run.trace || [] };
  await local.set({ debug });
}

async function finish(tabId, state, msg = '') {
  const { run: current } = await session.get('run');
  if (!current || current.tabId !== tabId) return;
  await log('finished: ' + state + (msg ? ' (' + msg + ')' : ''));
  const { run } = await session.get('run');
  await endRun(run);
  await saveTrace(run, state);
  await setStatus(state, msg);
}

async function onRunTimeout() {
  const { run } = await session.get('run');
  if (!run) return;
  const { json = {} } = await session.get('json');
  if (json[run.tabId]) {
    await commit(json[run.tabId].units, 'api');
    return finish(run.tabId, 'idle');
  }
  await log('no usage after ' + LIMIT_MS[run.mode] / 1000 + ' s');
  const { run: last } = await session.get('run');
  await endRun(last);
  if (last.mode === 'frame') {
    // hidden page did not work here: use a minimized window, and keep using it for a day
    await local.set({ frameFailedAt: Date.now() });
    return startRun('window', [...last.trace, '--- hidden page failed, trying a minimized window ---']);
  }
  await saveTrace(last, 'timeout');
  await setStatus('error', 'Could not read the usage page. See Settings → Diagnostics, or open my.te.eg.');
}

async function closeOffscreen() {
  try { await chrome.offscreen.closeDocument(); } catch (_) { /* none open */ }
}

// ---------- wiring ----------
chrome.runtime.onInstalled.addListener(() => { setupAlarm(); renderBadge(); });
chrome.runtime.onStartup.addListener(() => { setupAlarm(); renderBadge(); });

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'refresh') serial(refresh);
  if (a.name === 'runTimeout') serial(onRunTimeout);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) setupAlarm();
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // a normal my.te.eg tab is keyed by its tab id; the hidden frame has no tab
  const fromSite = /^https://my.te.eg//.test(sender.url || '');
  const tabId = sender.tab ? sender.tab.id : fromSite ? BG : null;
  serial(async () => {
    switch (msg.type) {
      case 'hello': {
        const { run } = await session.get('run');
        const managed = !!(run && run.tabId === tabId);
        const { creds = null } = managed ? await local.get('creds') : {};
        return { managed, creds };
      }
      case 'json': return onJson(tabId, msg.url, msg.data);
      case 'trace': {
        const { run } = await session.get('run');
        if (run && (run.tabId === tabId || !sender.tab)) await log(msg.m);
        return;
      }
      case 'dom': return onDom(tabId, msg.units);
      case 'needLogin':
        return finish(tabId, 'needLogin', 'Your WE session has ended. Save your login in Settings, or log in on my.te.eg once.');
      case 'loginFailed':
        return finish(tabId, 'loginFailed', msg.msg || 'Login failed. Check the service number and password in Settings.');
      case 'refresh': return refresh();
    }
  }).then(reply, (e) => reply({ error: String(e) }));
  return true;
});
