import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findUnits, mergeUnits, primaryUnit, parseDate } from '../extension/parse.js';

test('finds quota objects with loose field names', () => {
  const data = {
    header: { retCode: '0' },
    body: [
      { offerName: 'Super 250', freeUnitTypeName: 'Home Internet', total: 249, used: 191, remain: 58, measureUnit: 'GB', expireTime: '2026-12-16 23:59:59' },
      { itemName: 'Bonus', initialAmount: '10', usedAmount: '2.5' },
    ],
  };
  const u = findUnits(data);
  assert.equal(u.length, 2);
  assert.deepEqual(
    { r: u[0].remaining, us: u[0].used, t: u[0].total, unit: u[0].unit },
    { r: 58, us: 191, t: 249, unit: 'GB' });
  assert.equal(u[0].expiry, '2026-12-16 23:59:59');
  assert.equal(u[1].remaining, 7.5);
});

test('ignores ids, codes and times that look numeric', () => {
  assert.equal(findUnits({ subscriberId: 123, totalCount: 2, retCode: '0' }).length, 0);
  assert.equal(findUnits({ total: 5, effectiveTime: 20261201000000, usedTime: 3 }).length, 0);
});

test('gauges win, API adds unit and renewal date', () => {
  const dom = [{ name: 'Home Internet', remaining: 58, used: 191, total: 249 }];
  const api = [{ name: 'x', remaining: 58.2, used: 190.8, total: 249, unit: 'GB', expiry: '20261216' }];
  const m = mergeUnits(dom, api);
  assert.equal(m[0].name, 'Home Internet');
  assert.equal(m[0].unit, 'GB');
  assert.equal(m[0].expiry, '20261216');
  assert.equal(mergeUnits(dom, [{ remaining: 3, used: 1 }])[0].unit, undefined);
});

test('internet quota is the primary one, not points', () => {
  const units = [{ name: 'Points', remaining: 1983 }, { name: 'Home Internet', remaining: 58 }];
  assert.equal(primaryUnit(units).name, 'Home Internet');
  assert.equal(primaryUnit([{ name: 'نقاط' }, { name: 'باقة' }]).name, 'باقة');
  assert.equal(primaryUnit([]), null);
});

test('reads the date formats the portal uses', () => {
  assert.equal(parseDate('20261216235959').getDate(), 16);
  assert.equal(parseDate('16/12/2026').getMonth(), 11);
  assert.equal(parseDate('2026-12-16 10:00:00').getFullYear(), 2026);
  assert.equal(parseDate(1765843200000).getUTCFullYear(), 2025);
  assert.equal(parseDate(''), null);
  assert.equal(parseDate('soon'), null);
});
