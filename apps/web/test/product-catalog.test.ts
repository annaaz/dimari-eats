import test from 'node:test';
import assert from 'node:assert/strict';
import { filterProductsByCategory } from '../src/lib/products';
import { seedDb } from '../src/lib/db';
import { addProduct, deleteProduct, recordSale, setProductStock, updateProduct } from '../src/lib/services';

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
  const bangkokSauce = addProduct(db, {
    name: 'Saus Bangkok',
    price: 7000,
    cost: 2000,
    category: 'add-ons',
  });
  setProductStock(db, { branch: 'Main', productType: 'dimsum-kukus', quantity: 10, restockDate: '2026-12-28' });
  setProductStock(db, { branch: 'Okaz', productType: 'dimsum-kukus', quantity: 10, restockDate: '2026-12-28' });

  const sale = recordSale(db, {
    paymentMethod: 'cash',
    sessionName: 'Sesi 1',
    branch: 'Main',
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
  assert.ok(sale.soldAt);
  assert.equal(db.stock.Main['dimsum-kukus'], 2);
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

  const sale = recordSale(db, {
    soldOn: '2026-12-28',
    paymentMethod: 'cash',
    sessionName: 'Sesi 1',
    branch: 'Okaz',
    items: [{ productId: product.id, quantity: 10 }],
  });

  assert.equal(db.stock.Okaz['dimsum-kukus'], 110);
  assert.equal(db.stockHistory[0].restockDate, '2026-12-28');
  assert.equal(db.stockHistory[0].previousQuantity, 0);
  assert.equal(db.stockHistory[0].quantity, 150);
  assert.ok(sale.soldAt);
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
