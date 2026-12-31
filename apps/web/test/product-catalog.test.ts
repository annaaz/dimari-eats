import test from 'node:test';
import assert from 'node:assert/strict';
import { filterProductsByCategory } from '../src/lib/products';
import { seedDb } from '../src/lib/db';
import { addProduct, closeCashierSession, deleteProduct, recordSale, reopenCashierSession, setProductStock, startCashierSession, updateProduct } from '../src/lib/services';
import { todayInJakarta } from '../src/lib/period';

const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

test('cashier session: carries a branch balance forward and saves its physical closing count', () => {
  const db = seedDb();
  const today = todayInJakarta();
  const tomorrow = addDays(today, 1);
  db.stock.Okaz = { 'dimsum-kukus': 80, 'dimsum-goreng': 35 };
  db.stock.Madusari = { 'dimsum-kukus': 20, 'dimsum-goreng': 10 };

  const session = startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: today,
    openingStock: { 'dimsum-kukus': 78, 'dimsum-goreng': 35 },
  });
  closeCashierSession(db, {
    sessionId: session.id,
    closingStock: { 'dimsum-kukus': 42, 'dimsum-goreng': 18 },
  });
  const nextSession = startCashierSession(db, { branch: 'Okaz', sessionDate: tomorrow });
  const otherBranchSession = startCashierSession(db, { branch: 'Madusari', sessionDate: today });

  assert.deepEqual(session.openingStock, { 'dimsum-kukus': 78, 'dimsum-goreng': 35 });
  assert.deepEqual(nextSession.openingStock, { 'dimsum-kukus': 42, 'dimsum-goreng': 18 });
  assert.deepEqual(otherBranchSession.openingStock, { 'dimsum-kukus': 20, 'dimsum-goreng': 10 });
  assert.equal(session.status, 'closed');
  assert.deepEqual(db.stock.Okaz, { 'dimsum-kukus': 42, 'dimsum-goreng': 18 });
});

test('cashier session: closed sessions cannot accept sales or reopen on the same date', () => {
  const db = seedDb();
  const today = todayInJakarta();
  const product = addProduct(db, {
    name: 'Dimsum Session Test',
    price: 30000,
    cost: 15000,
    category: 'classic-series',
    portionPcs: 4,
  });
  const session = startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: today,
    openingStock: { 'dimsum-kukus': 20, 'dimsum-goreng': 0 },
  });
  closeCashierSession(db, {
    sessionId: session.id,
    closingStock: { 'dimsum-kukus': 20, 'dimsum-goreng': 0 },
  });

  assert.throws(() => recordSale(db, {
    sessionId: session.id,
    soldOn: today,
    paymentMethod: 'cash',
    sessionName: 'Sesi Harian',
    branch: 'Okaz',
    items: [{ productId: product.id, quantity: 1 }],
  }), /Tidak ada sesi kasir yang aktif/);
  assert.throws(() => startCashierSession(db, { branch: 'Okaz', sessionDate: today }), /sudah ditutup/);
});

test('cashier session: requires closing the current session and opening dates in order', () => {
  const db = seedDb();
  const today = todayInJakarta();
  const tomorrow = addDays(today, 1);
  const session = startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: today,
    openingStock: { 'dimsum-kukus': 10, 'dimsum-goreng': 0 },
  });

  assert.throws(() => startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: tomorrow,
  }), /Tutup sesi cabang/);

  closeCashierSession(db, {
    sessionId: session.id,
    closingStock: { 'dimsum-kukus': 8, 'dimsum-goreng': 0 },
  });

  assert.throws(() => startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: addDays(today, -1),
  }), /setelah sesi terakhir/);
  assert.equal(startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: tomorrow,
  }).openingStock['dimsum-kukus'], 8);
});

test('cashier session: allows reopening the latest closed session for today', () => {
  const db = seedDb();
  const today = todayInJakarta();
  const session = startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: today,
    openingStock: { 'dimsum-kukus': 14, 'dimsum-goreng': 7 },
  });
  closeCashierSession(db, {
    sessionId: session.id,
    closingStock: { 'dimsum-kukus': 10, 'dimsum-goreng': 5 },
  });

  const reopened = reopenCashierSession(db, session.id);

  assert.equal(reopened.status, 'open');
  assert.equal(reopened.closedAt, undefined);
  assert.equal(reopened.closingStock, undefined);
  assert.deepEqual(db.stock.Okaz, { 'dimsum-kukus': 10, 'dimsum-goreng': 5 });
});

test('product catalog: stores category and image and filters by category', () => {
  const db = seedDb();
  const imageDataUrl = 'data:image/jpeg;base64,/9j/';
  const product = addProduct(db, {
    name: 'Dimsum Classic',
    price: 40000,
    cost: 20000,
    category: 'classic-series',
    imageDataUrl,
  });

  assert.equal(product.category, 'classic-series');
  assert.equal(product.imageDataUrl, imageDataUrl);
  assert.deepEqual(filterProductsByCategory(db.products, 'classic-series'), [product]);
  assert.equal(filterProductsByCategory(db.products, 'all').length, db.products.length);
});

test('product catalog: category and photo can be changed or cleared', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Crispy',
    price: 42000,
    cost: 21000,
    category: 'crispy-series',
    imageDataUrl: 'data:image/jpeg;base64,/9j/',
  });

  updateProduct(db, {
    productId: product.id,
    name: product.name,
    price: product.price,
    cost: product.cost,
    category: 'signature-series',
    imageDataUrl: null,
  });

  assert.equal(product.category, 'signature-series');
  assert.equal(product.imageDataUrl, undefined);
});

test('product catalog: add-on products use their own type and a fixed one-item portion', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Chili Oil Type Test',
    price: 5000,
    cost: 1000,
    category: 'classic-series',
    portionPcs: 4,
  });

  updateProduct(db, {
    productId: product.id,
    name: product.name,
    price: product.price,
    cost: product.cost,
    category: 'add-ons',
    productType: 'dimsum-goreng',
    portionPcs: 4,
  });
  assert.equal(product.productType, 'add-on');
  assert.equal(product.portionPcs, 1);

  updateProduct(db, {
    productId: product.id,
    name: product.name,
    price: product.price,
    cost: product.cost,
    category: 'classic-series',
    productType: 'add-on',
  });
  assert.equal(product.productType, 'dimsum-kukus');
  assert.equal(product.portionPcs, undefined);
});

test('product catalog: product can be deleted', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Party',
    price: 90000,
    cost: 45000,
    category: 'party-box',
  });

  deleteProduct(db, product.id);

  assert.equal(db.products.some((item) => item.id === product.id), false);
});

test('product catalog: supports 3-piece portions', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum 3 pcs',
    price: 30000,
    cost: 15000,
    category: 'classic-series',
    portionPcs: 3,
  });

  assert.equal(product.portionPcs, 3);
});

test('product catalog: add-on category items are included in sale totals', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Main',
    price: 30000,
    cost: 15000,
    category: 'classic-series',
    productType: 'dimsum-kukus',
    portionPcs: 4,
  });
  const chiliOil = addProduct(db, {
    name: 'Chili Oil',
    price: 5000,
    cost: 1000,
    category: 'add-ons',
  });
  assert.equal(chiliOil.productType, 'add-on');
  assert.equal(chiliOil.portionPcs, 1);
  const bangkokSauce = addProduct(db, {
    name: 'Saus Bangkok',
    price: 7000,
    cost: 2000,
    category: 'add-ons',
  });
  setProductStock(db, { branch: 'Okaz', productType: 'dimsum-kukus', quantity: 10, restockDate: '2026-12-28' });
  const session = startCashierSession(db, { branch: 'Okaz', sessionDate: '2026-12-28' });

  const sale = recordSale(db, {
    sessionId: session.id,
    soldOn: '2026-12-28',
    paymentMethod: 'cash',
    sessionName: 'Sesi 1',
    branch: 'Okaz',
    cashReceived: 80000,
    items: [{
      productId: product.id,
      quantity: 2,
      freeAddOnId: chiliOil.id,
      paidAddOnIds: [bangkokSauce.id],
    }],
  });

  assert.deepEqual(sale.items[0].addOns.map((addOn) => addOn.name), ['Chili Oil', 'Saus Bangkok']);
  assert.equal(sale.items[0].addOns[0].freeQuantity, 1);
  assert.equal(sale.items[0].addOns[0].paidQuantity, 0);
  assert.equal(sale.totalRevenue, 74000);
  assert.equal(sale.totalCost, 34000);
  assert.equal(sale.cashReceived, 80000);
  assert.equal(sale.cashChange, 6000);
  assert.ok(sale.soldAt);
  assert.equal(db.stock.Okaz['dimsum-kukus'], 2);
});

test('standalone add-on sales do not decrease dimsum stock', () => {
  const db = seedDb();
  const sauce = addProduct(db, {
    name: 'Saus Add-on Stock Test',
    price: 5000,
    cost: 1000,
    category: 'add-ons',
  });
  setProductStock(db, { branch: 'Okaz', productType: 'dimsum-kukus', quantity: 12, restockDate: '2026-12-28' });
  setProductStock(db, { branch: 'Okaz', productType: 'dimsum-goreng', quantity: 7, restockDate: '2026-12-28' });
  const session = startCashierSession(db, { branch: 'Okaz', sessionDate: '2026-12-28' });

  const sale = recordSale(db, {
    sessionId: session.id,
    soldOn: '2026-12-28',
    paymentMethod: 'cashless',
    orderPlatform: 'grabfood',
    sessionName: 'Sesi Harian',
    branch: 'Okaz',
    items: [{ productId: sauce.id, quantity: 3 }],
  });

  assert.equal(sale.orderPlatform, 'grabfood');
  assert.equal(db.stock.Okaz['dimsum-kukus'], 12);
  assert.equal(db.stock.Okaz['dimsum-goreng'], 7);
});

test('GrabFood transactions reject cash tender fields', () => {
  const db = seedDb();
  const sauce = addProduct(db, {
    name: 'Saus Grab Cash Validation',
    price: 5000,
    cost: 1000,
    category: 'add-ons',
  });
  const session = startCashierSession(db, { branch: 'Okaz', sessionDate: '2026-12-28' });

  assert.throws(() => recordSale(db, {
    sessionId: session.id,
    soldOn: '2026-12-28',
    paymentMethod: 'cash',
    cashReceived: 5000,
    orderPlatform: 'grabfood',
    sessionName: 'Sesi Harian',
    branch: 'Okaz',
    items: [{ productId: sauce.id, quantity: 1 }],
  }), /GrabFood dan ShopeeFood harus Cashless/);
});

test('product catalog: general stock decreases after sale', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Okaz',
    price: 30000,
    cost: 15000,
    category: 'classic-series',
    portionPcs: 4,
  });
  setProductStock(db, {
    branch: 'Okaz',
    productType: 'dimsum-kukus',
    quantity: 150,
    restockDate: '2026-12-28',
  });
  const session = startCashierSession(db, {
    branch: 'Okaz',
    sessionDate: '2026-12-28',
  });

  const sale = recordSale(db, {
    sessionId: session.id,
    soldOn: '2026-12-28',
    paymentMethod: 'cash',
    sessionName: 'Sesi 1',
    branch: 'Okaz',
    cashReceived: 300000,
    items: [{ productId: product.id, quantity: 10 }],
  });

  assert.equal(db.stock.Okaz['dimsum-kukus'], 110);
  assert.equal(db.stockHistory[0].restockDate, '2026-12-28');
  assert.equal(db.stockHistory[0].previousQuantity, 0);
  assert.equal(db.stockHistory[0].quantity, 150);
  assert.ok(sale.soldAt);
});

test('cash payment rejects insufficient tender before changing sales or stock', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Cash Test',
    price: 30000,
    cost: 15000,
    category: 'classic-series',
    portionPcs: 4,
  });
  setProductStock(db, { branch: 'Okaz', productType: 'dimsum-kukus', quantity: 10, restockDate: '2026-12-28' });
  const session = startCashierSession(db, { branch: 'Okaz', sessionDate: '2026-12-28' });

  assert.throws(() => recordSale(db, {
    sessionId: session.id,
    soldOn: '2026-12-28',
    paymentMethod: 'cash',
    cashReceived: 29999,
    sessionName: 'Sesi Harian',
    branch: 'Okaz',
    items: [{ productId: product.id, quantity: 1 }],
  }), /Uang tunai yang diterima/);
  assert.equal(db.sales.length, 0);
  assert.equal(db.stock.Okaz['dimsum-kukus'], 10);
});

test('product catalog: product type can be kukus or goreng', () => {
  const db = seedDb();
  const product = addProduct(db, {
    name: 'Dimsum Goreng Test',
    price: 30000,
    cost: 15000,
    category: 'crispy-series',
    productType: 'dimsum-goreng',
  });

  assert.equal(product.productType, 'dimsum-goreng');
});
