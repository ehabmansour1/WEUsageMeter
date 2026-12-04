// Sample data for screenshots (popup.html?demo, options.html?demo). Not used otherwise.
const now = Date.now();
export const DEMO = {
  usage: {
    updatedAt: now - 4 * 60_000,
    source: 'page',
    units: [
      { name: 'Home Internet', remaining: 58, used: 191, total: 249, unit: 'GB', expiry: new Date(now + 12 * 864e5).toISOString() },
      { name: 'Points', remaining: 1983, used: 0, total: 1983 },
    ],
  },
  status: { state: 'idle', at: now },
  settings: { intervalMin: 120, lowThreshold: 10, notify: true },
  creds: { number: '0225551234', password: 'demo-password' },
  debug: {
    calls: [
      { path: 'cz/cbs/bb/queryFreeUnit', at: now - 4 * 60_000, units: 1 },
      { path: 'cz/v1/freeUnit/queryFreeUnitName', at: now - 4 * 60_000, units: 0 },
    ],
    raw: {},
    lastRun: {
      at: now - 4 * 60_000, mode: 'frame', result: 'idle',
      trace: [
        '+0.0s [frame] opening hidden page',
        '+0.4s [frame] script started in a hidden frame, saved login: yes',
        '+0.4s [frame] at #/accountoverview',
        '+3.1s [frame] hidden frame loaded',
        '+9.2s [frame] overview empty for 8 s, opening the login form',
        '+9.3s [frame] at #/login',
        '+11.0s [frame] logging in, try 1',
        '+12.4s [frame] pressed Login',
        '+15.6s [frame] at #/accountoverview',
        '+18.1s [frame] read Home Internet 58/249, Points 1983/1983',
        '+19.7s [frame] finished: idle',
      ],
    },
  },
};
