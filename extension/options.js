const demo = new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);
const DEFAULTS = { intervalMin: 120, lowThreshold: 10, notify: true };

const store = demo
  ? { get: async () => (await import('./demo.js')).DEMO, set: async () => {}, remove: async () => {} }
  : chrome.storage.local;

function flash(id, text) {
  $(id).textContent = text;
  setTimeout(() => { $(id).textContent = ''; }, 2000);
}

async function init() {
  const { creds = {}, settings = {}, debug = { calls: [], raw: {} } } = await store.get(['creds', 'settings', 'debug']);
  const s = { ...DEFAULTS, ...settings };
  $('number').value = creds.number || '';
  $('password').value = creds.password || '';
  $('interval').value = String(s.intervalMin);
  $('notify').checked = s.notify;
  $('threshold').value = s.lowThreshold;

  const body = $('calls');
  body.replaceChildren();
  for (const c of debug.calls) {
    const tr = document.createElement('tr');
    for (const v of [c.path, c.units, new Date(c.at).toLocaleTimeString()]) {
      const td = document.createElement('td');
      td.textContent = v;
      tr.append(td);
    }
    body.append(tr);
  }
  if (!debug.calls.length) body.innerHTML = '<tr><td colspan="3" class="muted">Nothing yet. Open my.te.eg or press refresh.</td></tr>';

  const lr = debug.lastRun;
  $('lastRun').textContent = lr
    ? `${new Date(lr.at).toLocaleString()} · ${lr.mode === 'frame' ? 'hidden page' : 'minimized window'} · ${lr.result}\n\n${lr.trace.join('\n')}`
    : 'No background refresh yet.';

  const pick = $('rawPick');
  pick.replaceChildren();
  for (const k of Object.keys(debug.raw)) pick.append(new Option(k, k));
  const showRaw = () => { $('raw').textContent = debug.raw[pick.value] || '–'; };
  pick.onchange = showRaw;
  showRaw();
}

$('credsForm').onsubmit = async (e) => {
  e.preventDefault();
  const number = $('number').value.replace(/\s+/g, '');
  const password = $('password').value;
  if (!number || !password) return flash('credsSaved', 'Enter both fields');
  await store.set({ creds: { number, password, serviceType: 'Internet' } });
  flash('credsSaved', 'Saved');
};
$('forget').onclick = async () => {
  await store.remove('creds');
  $('number').value = ''; $('password').value = '';
  flash('credsSaved', 'Removed');
};
$('showPw').onclick = () => {
  const p = $('password');
  p.type = p.type === 'password' ? 'text' : 'password';
  $('showPw').textContent = p.type === 'password' ? 'Show' : 'Hide';
};

async function saveSettings() {
  await store.set({ settings: {
    intervalMin: +$('interval').value,
    notify: $('notify').checked,
    lowThreshold: Math.max(0, +$('threshold').value || 0),
  } });
  flash('setSaved', 'Saved');
}
for (const id of ['interval', 'notify', 'threshold']) $(id).addEventListener('change', saveSettings);

$('copyRaw').onclick = () => navigator.clipboard.writeText($('raw').textContent);
$('clearAll').onclick = async () => {
  await store.remove(['usage', 'debug', 'status']);
  if (!demo) chrome.action.setBadgeText({ text: '' });
  init();
};

init();
