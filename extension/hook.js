// Runs in the page's own JS world. It copies the portal's API responses (JSON) to
// content.js. It never changes a request; it only reads the responses.
(() => {
  if (window.__weUsageHooked) return;
  window.__weUsageHooked = true;

  const wanted = (url) =>
    typeof url === 'string' && url.includes('/busiservice/') && !/\/auth\/|login|password|otp/i.test(url);

  const post = (url, text) => {
    if (!text || (text[0] !== '{' && text[0] !== '[')) return;
    try {
      window.postMessage({ __weUsage: 1, url, data: JSON.parse(text) }, location.origin);
    } catch (_) { /* not JSON */ }
  };

  const err = (m) => { try { window.postMessage({ __weUsage: 2, m: String(m).slice(0, 200) }, location.origin); } catch (_) {} };
  window.addEventListener('error', (e) => err('page error: ' + (e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => err('page rejection: ' + ((e.reason && e.reason.message) || e.reason)));

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const p = origFetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : input && input.url;
      if (wanted(url)) p.then((r) => r.clone().text()).then((t) => post(url, t)).catch(() => {});
    } catch (_) {}
    return p;
  };

  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__weuUrl = String(url);
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (wanted(this.__weuUrl)) {
      this.addEventListener('load', () => {
        try {
          let t = '';
          if (this.responseType === '' || this.responseType === 'text') t = this.responseText;
          else if (this.responseType === 'json') t = JSON.stringify(this.response);
          post(this.__weuUrl, t);
        } catch (_) {}
      });
    }
    return send.apply(this, arguments);
  };
})();
