// Shared helpers: find quota objects in any API JSON, merge them with what the
// page shows, pick the main (internet) quota, read dates.

const num = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return parseFloat(v);
  return null;
};

// Walk the JSON and keep every object that carries at least two of
// total / used / remaining. Field names are matched loosely on purpose.
export function findUnits(root) {
  const out = [];
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 14) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, depth + 1)); return; }
    let total = null, used = null, remain = null, name = '', unit = '', expiry = null;
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') continue;
      const lk = k.toLowerCase();
      const n = num(v);
      if (n != null && !/id$|code$|type$|time$|date$/.test(lk)) {
        if (remain == null && /remain|left|available|balance/.test(lk)) remain = n;
        else if (used == null && /used|consum/.test(lk)) used = n;
        else if (total == null && /total|initial|quota|^amount$|limit/.test(lk)) total = n;
      }
      if (typeof v === 'string' && v.trim()) {
        if (!name && /name|desc|title|label/.test(lk) && v.length < 80 && num(v) == null) name = v.trim();
        if (!unit && /unit|measure/.test(lk) && !/name|id/.test(lk) && v.length < 12 && num(v) == null) unit = v.trim();
      }
      if (expiry == null && /expir|enddate|endtime|renew|validto|effectiveend|deadline/.test(lk) && v !== '') expiry = v;
    }
    if ([total, used, remain].filter((x) => x != null).length >= 2) {
      out.push({
        name,
        remaining: remain ?? (total != null && used != null ? total - used : null),
        used: used ?? (total != null && remain != null ? total - remain : null),
        total: total ?? (used != null && remain != null ? used + remain : null),
        unit,
        expiry,
      });
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, depth + 1);
  };
  walk(root, 0);
  return out;
}

// Page gauges are what the user sees, so they win; API data only adds
// the unit and the renewal date when its numbers agree with a gauge.
export function mergeUnits(domUnits, apiUnits) {
  return domUnits.map((d) => {
    const match = (apiUnits || []).find((a) =>
      a.remaining != null && Math.abs(a.remaining - d.remaining) < 0.6 &&
      (a.used == null || Math.abs(a.used - d.used) < 0.6));
    return match
      ? { ...d, unit: match.unit || d.unit, expiry: match.expiry ?? d.expiry, apiName: match.name }
      : d;
  });
}

export function primaryUnit(units) {
  if (!units || !units.length) return null;
  return units.find((u) => /internet|data|إنترنت|انترنت|بيانات/i.test(u.name || '')) ||
    units.find((u) => !/point|نقاط/i.test(u.name || '')) || units[0];
}

export function parseDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' || /^\d{10,13}$/.test(String(v))) {
    const n = Number(v);
    return new Date(n < 1e12 ? n * 1000 : n);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d) ? null : d;
}
