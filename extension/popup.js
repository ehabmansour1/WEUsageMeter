import { primaryUnit, parseDate } from './parse.js';

const demo = new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);
const fmt = (n) => (n == null ? '–' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));

async function load() {
  if (demo) return (await import('./demo.js')).DEMO;
  return chrome.storage.local.get(['usage', 'status']);
}

function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
}

function unitLabel(u) {
  if (u.unit) return u.unit;
  return /internet|data|إنترنت|انترنت/i.test(u.name || '') ? 'GB' : '';
}

function color(pct) {
  return pct > 0.5 ? 'ok' : pct > 0.2 ? 'warn' : 'low';
}

const STATUS = {
  refreshing: { cls: 'info', text: 'Refreshing in the background…' },
  needLogin: { cls: 'warn', action: 'settings', actionText: 'Add login' },
  loginFailed: { cls: 'error', action: 'settings', actionText: 'Check login' },
  error: { cls: 'error', action: 'settings', actionText: 'Details' },
};

function renderStatus(status) {
  const box = $('status');
  const def = status && STATUS[status.state];
  if (!def) { box.hidden = true; return; }
  box.className = 'status ' + def.cls;
  box.textContent = status.msg || def.text || '';
  if (def.action) {
    const b = document.createElement('button');
    b.textContent = def.actionText;
    b.onclick = openSettings;
    box.append(' ', b);
  }
  box.hidden = false;
  $('refresh').classList.toggle('spin', status.state === 'refreshing');
}

function renderUsage(usage) {
  const units = (usage && usage.units) || [];
  const main = primaryUnit(units);
  $('empty').hidden = !!main;
  $('primary').hidden = !main;
  $('others').replaceChildren();
  $('updated').textContent = usage ? `Updated ${ago(usage.updatedAt)}` : 'No data yet';
  if (!main) return;

  const pct = main.total ? Math.max(0, Math.min(1, main.remaining / main.total)) : 1;
  const C = 2 * Math.PI * 50;
  const arc = $('arc');
  arc.style.strokeDasharray = `${C * 0.75} ${C}`;
  arc.style.strokeDashoffset = String(C * 0.75 * (1 - pct));
  $('primary').dataset.level = color(pct);
  $('pRemain').textContent = fmt(main.remaining);
  $('pUnit').textContent = `${unitLabel(main)} left`.trim();
  $('pName').textContent = main.name || 'Quota';
  $('pUsed').textContent = fmt(main.used);
  $('pTotal').textContent = fmt(main.total);
  $('pPct').textContent = main.total ? Math.round(pct * 100) + '%' : '–';

  const end = parseDate(main.expiry);
  const renew = $('pRenew');
  if (end) {
    const days = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
    renew.textContent = `Renews in ${days} day${days === 1 ? '' : 's'} · ${end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
    renew.hidden = false;
  } else renew.hidden = true;

  for (const u of units.filter((x) => x !== main)) {
    const row = document.createElement('div');
    row.className = 'unit';
    const p = u.total ? Math.max(0, Math.min(1, u.remaining / u.total)) : 1;
    row.innerHTML = `<div class="row"><span class="name"></span><span class="val"></span></div>
      <div class="meter"><i style="width:${(p * 100).toFixed(1)}%"></i></div>`;
    row.querySelector('.name').textContent = u.name || 'Other';
    row.querySelector('.val').textContent = `${fmt(u.remaining)} left · ${fmt(u.used)} used`;
    $('others').append(row);
  }
}

function openSettings() {
  if (demo) return;
  chrome.runtime.openOptionsPage();
}

async function render() {
  const { usage, status } = await load();
  renderUsage(usage);
  renderStatus(status);
}

$('settings').onclick = openSettings;
$('refresh').onclick = async () => {
  if (demo) return;
  $('refresh').classList.add('spin');
  await chrome.runtime.sendMessage({ type: 'refresh' });
};

render();
if (!demo) chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c.usage || c.status)) render(); });
