import test from 'node:test';
import assert from 'node:assert/strict';
import { datePeriod, isWithinPeriod, todayInJakarta } from '../src/lib/period';

test('period: computes cashier business date in Jakarta time', () => {
  assert.equal(todayInJakarta(new Date('2026-12-28T16:30:00.000Z')), '2026-12-28');
  assert.equal(todayInJakarta(new Date('2026-12-28T17:30:00.000Z')), '2026-12-29');
});

test('period: filters dates inclusively and supports open-ended ranges', () => {
  const period = datePeriod({ from: '2026-12-01', to: '2026-12-23' });

  assert.equal(isWithinPeriod('2026-12-01', period), true);
  assert.equal(isWithinPeriod('2026-12-23', period), true);
  assert.equal(isWithinPeriod('2026-11-30', period), false);
  assert.equal(isWithinPeriod('2026-12-24', period), false);
  assert.equal(isWithinPeriod('2026-12-23', datePeriod({ from: '2026-12-23' })), true);
});

test('period: ignores invalid calendar dates from query parameters', () => {
  const period = datePeriod({ from: '2026-02-30', to: '2026-12-23' });

  assert.deepEqual(period, { to: '2026-12-23' });
  assert.equal(isWithinPeriod('2026-01-01', period), true);
  assert.equal(isWithinPeriod('2026-12-24', period), false);
});
