// Service worker: runs refreshes, stores usage, draws the badge.
import { findUnits, mergeUnits, primaryUnit } from './parse.js';

// Background runs load my.te.eg in a hidden frame inside an offscreen document,
// so no tab or window ever appears. 'bg' is that frame's key below.
const BG = 'bg';
const DEFAULTS = { intervalMin: 120, lowThreshold: 10, notify: true };
const RUN_LIMIT_MS = 90_000;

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
  if (run && run.tabId === tabId) setTimeout(() => finish(tabId, 'idle'), 1500);
}

// ---------- refresh runs ----------
async function refresh() {
  const { run } = await session.get('run');
  if (run && Date.now() - run.started < RUN_LIMIT_MS) return { busy: true };
  await closeOffscreen();
  await session.set({ run: { tabId: BG, started: Date.now() } });
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
    justification: 'Read the WE usage numbers from my.te.eg in the background.',
  });
  await setStatus('refreshing');
  chrome.alarms.create('runTimeout', { delayInMinutes: RUN_LIMIT_MS / 60_000 });
  return { started: true };
}

async function finish(tabId, state, msg = '') {
  const { run } = await session.get('run');
  if (!run || run.tabId !== tabId) return;
  await session.remove('run');
  await chrome.alarms.clear('runTimeout');
  await closeOffscreen();
  const { json = {}, dom = {} } = await session.get(['json', 'dom']);
  delete json[tabId]; delete dom[tabId];
  await session.set({ json, dom });
  await setStatus(state, msg);
}

async function onRunTimeout() {
  const { run } = await session.get('run');
  if (!run) return;
  const { json = {} } = await session.get('json');
  if (json[run.tabId]) {
    await commit(json[run.tabId].units, 'api');
    await finish(run.tabId, 'idle');
  } else {
    await finish(run.tabId, 'error', 'The usage page did not load in time. Try again, or open my.te.eg.');
  }
}

async function closeOffscreen() {
  try { await chrome.offscreen.closeDocument(); } catch (_) { /* none open */ }
}

// ---------- wiring ----------
chrome.runtime.onInstalled.addListener(() => { setupAlarm(); renderBadge(); });
chrome.runtime.onStartup.addListener(() => { setupAlarm(); renderBadge(); });

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'refresh') refresh();
  if (a.name === 'runTimeout') onRunTimeout();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) setupAlarm();
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // a normal my.te.eg tab is keyed by its tab id; the hidden frame has no tab
  const fromSite = /^https://my.te.eg//.test(sender.url || '');
  const tabId = sender.tab ? sender.tab.id : fromSite ? BG : null;
  (async () => {
    switch (msg.type) {
      case 'hello': {
        const { run } = await session.get('run');
        const managed = !!(run && run.tabId === tabId);
        const { creds = null } = managed ? await local.get('creds') : {};
        return { managed, creds };
      }
      case 'json': return onJson(tabId, msg.url, msg.data);
      case 'dom': return onDom(tabId, msg.units);
      case 'needLogin':
        return finish(tabId, 'needLogin', 'Your WE session has ended. Save your login in Settings, or log in on my.te.eg once.');
      case 'loginFailed':
        return finish(tabId, 'loginFailed', msg.msg || 'Login failed. Check the service number and password in Settings.');
      case 'refresh': return refresh();
    }
  })().then(reply, (e) => reply({ error: String(e) }));
  return true;
});
