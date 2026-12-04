// Runs on my.te.eg (isolated world). Three jobs:
//  1. relay API responses caught by hook.js to the background worker;
//  2. read the usage gauges from the Account Overview page;
//  3. in the hidden frame the extension opened itself, log in with the saved credentials.
(() => {
  // run in normal tabs, and in our own hidden frame (offscreen.html), nowhere else
  const ours = 'chrome-extension://' + chrome.runtime.id;
  const inOurFrame = window !== window.top && location.ancestorOrigins &&
    location.ancestorOrigins[location.ancestorOrigins.length - 1] === ours;
  if (window !== window.top && !inOurFrame) return;

  const send = (msg) => {
    try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (_) { /* extension reloaded */ }
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // step log for Settings → Diagnostics, only during a background refresh
  const trace = (m) => { if (ctx.managed) send({ type: 'trace', m }); };

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data) return;
    if (e.data.__weUsage === 1) send({ type: 'json', url: e.data.url, data: e.data.data });
    if (e.data.__weUsage === 2) trace(e.data.m);
  });

  // ---------- reading the overview gauges ----------
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const toNum = (s) => {
    const latin = String(s).replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[٬,]/g, '').replace('٫', '.');
    const n = parseFloat(latin);
    return Number.isFinite(n) ? n : null;
  };
  const NUM = '([\\d٠-٩][\\d٠-٩.,٬٫]*)';
  const REM_ONLY = new RegExp('^\\s*' + NUM + '\\s*(Remaining|متبقي|المتبقي|متبقى)\\s*$', 'i');
  const REM = new RegExp(NUM + '\\s*(Remaining|متبقي|المتبقي|متبقى)', 'i');
  const USED = new RegExp(NUM + '\\s*(Used|مستخدم|المستخدم|مستهلك)', 'i');
  const WORDS = /remaining|used|متبقي|المتبقي|متبقى|مستخدم|المستخدم|مستهلك/i;

  function scrape() {
    const units = [];
    const seen = new Set();
    for (const el of document.body ? document.body.querySelectorAll('*') : []) {
      if (el.children.length > 4) continue;
      const own = (el.innerText || '').trim();
      if (!own || own.length > 40 || !REM_ONLY.test(own)) continue;
      // climb until the box also holds the "Used" line and a label
      let box = el;
      for (let i = 0; i < 6 && box.parentElement; i++) {
        box = box.parentElement;
        if (USED.test(box.innerText || '')) break;
      }
      const text = box.innerText || '';
      const rm = text.match(REM);
      const um = text.match(USED);
      if (!rm || !um || seen.has(box)) continue;
      seen.add(box);
      const label = text.split('\n').map((l) => l.trim())
        .find((l) => l && !WORDS.test(l) && !/^[\d٠-٩.,٬٫\s%]+$/.test(l)) || 'Quota';
      const remaining = toNum(rm[1]);
      const used = toNum(um[1]);
      if (remaining == null || used == null) continue;
      units.push({ name: label, remaining, used, total: remaining + used });
    }
    // all zeros = count-up animation that has not run (hidden frame); not real data
    if (units.every((u) => !u.remaining && !u.used)) return [];
    return units;
  }

  // ---------- auto-login (only in tabs the extension opened) ----------
  const visible = (el) => !!el && el.offsetParent !== null;
  const LOGIN_BTN = /^\s*(login|log in|sign in|تسجيل الدخول|دخول)\s*$/i;
  const INTERNET = /internet|إنترنت|انترنت|الإنترنت|الانترنت/i;

  function setValue(input, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
  }

  function loginBox(pw) {
    let box = pw;
    while (box.parentElement) {
      box = box.parentElement;
      if ([...box.querySelectorAll('button')].some((b) => LOGIN_BTN.test(b.textContent))) return box;
    }
    return document.body;
  }

  async function ensureInternet(box) {
    const native = [...box.querySelectorAll('select')].find(visible);
    if (native) {
      const opt = [...native.options].find((o) => INTERNET.test(o.textContent));
      if (opt && native.value !== opt.value) {
        native.value = opt.value;
        native.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    const sel = [...box.querySelectorAll('.ant-select, [role="combobox"]')].find(visible);
    if (!sel) return;
    const holder = sel.closest('.ant-select') || sel;
    if (INTERNET.test(holder.textContent)) return;
    const opener = holder.querySelector('.ant-select-selector') || holder;
    opener.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    opener.click();
    await sleep(500);
    const opt = [...document.querySelectorAll('.ant-select-item-option, [role="option"], li')]
      .find((o) => visible(o) && INTERNET.test(o.textContent) && o.textContent.trim().length < 30);
    if (opt) opt.click();
    await sleep(300);
  }

  function loginError() {
    const el = [...document.querySelectorAll('.ant-message-notice, .ant-form-item-explain-error, [role="alert"], .ant-modal-body, .ant-notification-notice')]
      .find((e) => visible(e) && e.textContent.trim());
    return el ? el.textContent.trim().slice(0, 160) : '';
  }

  let ctx = { managed: false, creds: null };
  let loggingIn = false;
  // kept in memory: sessionStorage can be blocked inside a frame
  let loginTries = +(safe(() => sessionStorage.getItem('weu_login_tries')) || 0);
  function safe(f) { try { return f(); } catch (_) { return null; } }

  async function doLogin(pw) {
    if (loggingIn) return;
    if (!ctx.creds || !ctx.creds.number || !ctx.creds.password) {
      trace('login form shown, but no saved login');
      send({ type: 'needLogin' });
      ctx.managed = false;
      return;
    }
    if (loginTries >= 2) {
      send({ type: 'loginFailed', msg: loginError() });
      ctx.managed = false;
      return;
    }
    loggingIn = true;
    loginTries++;
    safe(() => sessionStorage.setItem('weu_login_tries', String(loginTries)));
    trace('logging in, try ' + loginTries);
    try {
      await sleep(800);
      const box = loginBox(pw);
      const number = [...box.querySelectorAll('input')].find((i) =>
        visible(i) && !i.readOnly && !i.closest('.ant-select') && i.getAttribute('role') !== 'combobox' &&
        !['password', 'hidden', 'checkbox', 'radio', 'submit'].includes(i.type));
      if (number) setValue(number, ctx.creds.number);
      else trace('service number field not found');
      await ensureInternet(box);
      setValue(pw, ctx.creds.password);
      await sleep(500);
      const btn = [...box.querySelectorAll('button')].find((b) => LOGIN_BTN.test(b.textContent));
      if (btn) { btn.click(); trace('pressed Login'); } else trace('Login button not found');
      const e = loginError();
      if (e) trace('page says: ' + e);
    } finally {
      setTimeout(() => { loggingIn = false; }, 9000);
    }
  }

  // ---------- main loop ----------
  let lastSig = '';
  let candidateSig = '';
  let offOverviewSince = 0;
  let emptyOverviewSince = 0;

  let lastHash = null;
  let ticks = 0;
  async function tick() {
    try { await step(); } catch (e) { trace('script error: ' + (e && e.message)); }
  }

  async function step() {
    const hash = location.hash || '';
    ticks++;
    if (hash !== lastHash) { trace('at ' + (hash || '/')); lastHash = hash; }
    else if (ticks % 10 === 0) {
      const text = document.body ? document.body.innerText.replace(/s+/g, ' ').trim() : '';
      trace(`still at ${hash || '/'}; page text: "${text.slice(0, 90)}"`);
    }
    const pw = [...document.querySelectorAll('input[type="password"]')].find(visible);
    const onLogin = /login/i.test(hash) || (pw && !/accountoverview/i.test(hash));

    if (onLogin && pw) {
      offOverviewSince = 0;
      if (ctx.managed) await doLogin(pw);
      return;
    }

    if (/accountoverview/i.test(hash)) {
      offOverviewSince = 0;
      const units = scrape();
      if (!units.length) {
        // In a frame the portal cannot redirect to its login page by itself
        // (it touches top.location), so after a while we go there ourselves.
        if (ctx.managed) {
          if (!emptyOverviewSince) emptyOverviewSince = Date.now();
          else if (Date.now() - emptyOverviewSince > 8000) {
            emptyOverviewSince = 0;
            trace('overview empty for 8 s, opening the login form');
            location.hash = '#/login';
          }
        }
        return;
      }
      emptyOverviewSince = 0;
      const sig = JSON.stringify(units);
      // wait for two equal reads so count-up animations have settled
      if (sig === candidateSig && sig !== lastSig) {
        lastSig = sig;
        trace('read ' + units.map((u) => `${u.name} ${u.remaining}/${u.total}`).join(', '));
        send({ type: 'dom', units });
      }
      candidateSig = sig;
      return;
    }

    // logged in but somewhere else: in our own tab, go to the overview
    if (ctx.managed) {
      if (!offOverviewSince) offOverviewSince = Date.now();
      else if (Date.now() - offOverviewSince > 3000) {
        offOverviewSince = 0;
        location.hash = '#/accountoverview';
      }
    }
  }

  async function start() {
    try { ctx = (await chrome.runtime.sendMessage({ type: 'hello' })) || ctx; } catch (_) {}
    trace(`script started in a ${inOurFrame ? 'hidden frame' : 'tab'}, saved login: ${ctx.creds ? 'yes' : 'no'}`);
    setInterval(tick, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
