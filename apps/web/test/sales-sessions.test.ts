import test from 'node:test';
import assert from 'node:assert/strict';
import { groupSalesByCashierSession } from '../src/lib/sales-sessions';
import type { CashierSession, Sale } from '../src/lib/types';

const session = (id: string, branch: string): CashierSession => ({
  id,
  branch,
  sessionDate: '2026-12-28',
  status: 'closed',
  openingStock: { 'dimsum-kukus': 20, 'dimsum-goreng': 10 },
  closingStock: { 'dimsum-kukus': 8, 'dimsum-goreng': 4 },
  openedAt: '2026-12-28T02:00:00.000Z',
  closedAt: '2026-12-28T12:00:00.000Z',
});

const sale = (id: string, branch: string, sessionId?: string, sessionName = 'Sesi Harian'): Sale => ({
  id,
  ...(sessionId ? { sessionId } : {}),
  soldOn: '2026-12-28',
  totalRevenue: 10000,
  totalCost: 5000,
  paymentMethod: 'cash',
  orderPlatform: 'direct',
  sessionName,
  branch,
  items: [],
});

test('sales history: associates sales with their branch session and retains empty sessions', () => {
  const sessions = [session('okaz-session', 'Okaz'), session('madusari-session', 'Madusari')];
  const groups = groupSalesByCashierSession(sessions, [
    sale('okaz-sale', 'Okaz', 'okaz-session'),
    sale('madusari-sale', 'Madusari', 'madusari-session'),
  ]);

  assert.equal(groups.length, 2);
  assert.deepEqual(groups.map((group) => group.branch), ['Madusari', 'Okaz']);
  assert.deepEqual(groups.map((group) => group.sales.map((entry) => entry.id)), [
    ['madusari-sale'],
    ['okaz-sale'],
  ]);
});

test('sales history: groups legacy sales by branch, date, and session label', () => {
  const groups = groupSalesByCashierSession([], [
    sale('old-okaz-1', 'Okaz', undefined, 'Sesi 1'),
    sale('old-okaz-2', 'Okaz', undefined, 'Sesi 1'),
    sale('old-madusari', 'Madusari', undefined, 'Sesi 1'),
  ]);

  assert.equal(groups.length, 2);
  assert.equal(groups.find((group) => group.branch === 'Okaz')?.sales.length, 2);
  assert.equal(groups.find((group) => group.branch === 'Madusari')?.sales.length, 1);
});
