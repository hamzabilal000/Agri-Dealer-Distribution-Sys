// Runs the real server against a throwaway database and checks the money and stock rules.
//   npm test          (needs MongoDB on 127.0.0.1:27017, or set TEST_MONGODB_URI)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');

const DB = process.env.TEST_MONGODB_URI || `mongodb://127.0.0.1:27017/gv_test_${Date.now()}`;
const PORT = 5099;
const API = `http://127.0.0.1:${PORT}/api`;
let server; let token; let branchA; let branchB; let company;

const start = () => new Promise((resolve, reject) => {
  server = spawn('node', [path.join(__dirname, '../src/server.js')], {
    env: { ...process.env, PORT, MONGODB_URI: DB, JWT_SECRET: 'test', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'first-pass', NODE_ENV: 'test' },
  });
  server.stdout.on('data', (d) => String(d).includes('Port:') && resolve());
  server.on('exit', (code) => reject(new Error(`server stopped (${code})`)));
});
const stop = () => new Promise((resolve) => { server.removeAllListeners('exit'); server.on('exit', resolve); server.kill(); });

async function call(method, url, body, branch = branchA) {
  const res = await fetch(API + url, {
    method, body: body && JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }), ...(branch && { 'x-branch-id': branch }) },
  });
  return { status: res.status, ...(await res.json()) };
}
const addItem = async (productName, quantity = 100, extra = {}) =>
  (await call('POST', '/inventory', { company, productName, quantity, purchasePricePerUnit: 1000, salePricePerUnit: 1500, unit: 'bottles', packagingSize: '500ml', ...extra })).item._id;
const stock = async (id) => (await call('GET', `/inventory/${id}`)).item.quantity;
const cash = async () => { const b = (await call('GET', '/accounts/cashbook')).books[0]; return b ? b.closingBalance : 0; };
const sell = (items, extra = {}) => call('POST', '/sales', { items, paymentMode: 'cash', ...extra });
const addCustomer = async (name) => (await call('POST', '/customers', { name })).customer._id;

before(async () => {
  await start();
  token = (await call('POST', '/auth/login', { username: 'admin', password: 'first-pass' }, null)).token;
  branchA = (await call('POST', '/branches', { name: 'Vehari', code: 'VHR' }, null)).branch._id;
  branchB = (await call('POST', '/branches', { name: 'Burewala', code: 'BRW' }, null)).branch._id;
  company = (await call('POST', '/companies', { name: 'Syngenta' })).company._id;
});
after(async () => {
  await stop();
  await mongoose.connect(DB);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('bill total includes the per-unit discount', async () => {
  const id = await addItem('Discount item');
  const { sale } = await sell([{ inventory: id, quantity: 10, salePricePerUnit: 1500, discountPerUnit: 100 }], { discountAmount: 500 });
  assert.equal(sale.totalAmount, 13500);
  assert.equal(await stock(id), 90);
});

test('new bills still work after an old bill is deleted', async () => {
  const id = await addItem('Numbering item');
  const first = await sell([{ inventory: id, quantity: 1 }]);
  await sell([{ inventory: id, quantity: 1 }]);
  await call('DELETE', `/sales/${first.sale._id}`);
  const next = await sell([{ inventory: id, quantity: 1 }]);
  assert.equal(next.status, 201);
  assert.notEqual(next.sale.invoiceNumber, first.sale.invoiceNumber);
});

test('many bills at the same moment never oversell or share a number', async () => {
  const id = await addItem('Busy item', 10);
  const results = await Promise.all(Array.from({ length: 15 }, () => sell([{ inventory: id, quantity: 1 }])));
  const ok = results.filter((r) => r.status === 201);
  assert.equal(ok.length, 10);
  assert.equal(new Set(ok.map((r) => r.sale.invoiceNumber)).size, 10);
  assert.equal(await stock(id), 0);
});

test('a refused bill or edit changes nothing', async () => {
  const id = await addItem('Edit item', 50);
  const twice = await sell([{ inventory: id, quantity: 30 }, { inventory: id, quantity: 30 }]);
  assert.equal(twice.status, 400);
  assert.equal(await stock(id), 50);
  const { sale } = await sell([{ inventory: id, quantity: 40 }]);
  const edit = await call('PUT', `/sales/${sale._id}`, { items: [{ inventory: id, quantity: 500 }], paymentMode: 'cash' });
  assert.equal(edit.status, 400);
  assert.equal(await stock(id), 10);
});

test('editing and deleting bills keeps the cash book right', async () => {
  const id = await addItem('Cash item');
  const start0 = await cash();
  const { sale } = await sell([{ inventory: id, quantity: 10 }]);
  assert.equal(await cash(), start0 + 15000);
  await call('PUT', `/sales/${sale._id}`, { items: [{ inventory: id, quantity: 2 }], paymentMode: 'cash' });
  assert.equal(await cash(), start0 + 3000);
  await call('DELETE', `/sales/${sale._id}`);
  assert.equal(await cash(), start0);
  const bank = await sell([{ inventory: id, quantity: 2 }], { paymentMode: 'bank_transfer' });
  await call('DELETE', `/sales/${bank.sale._id}`);
  assert.equal(await cash(), start0);
  assert.equal(await stock(id), 100);
});

test('expired products cannot be sold and are marked in the list', async () => {
  const id = await addItem('Old medicine', 10, { expiryDate: '2025-01-01' });
  assert.equal((await sell([{ inventory: id, quantity: 1 }])).status, 400);
  assert.equal((await call('GET', '/inventory?search=Old')).inventory[0].isExpired, true);
});

test('khata: ledger opens, payments are limited and collected money survives an edit', async () => {
  const customer = await addCustomer('Ali Raza');
  const id = await addItem('Khata item');
  const { sale } = await sell([{ inventory: id, quantity: 2 }], { customer, paymentMode: 'credit' });
  assert.equal((await call('POST', '/accounts/collect-payment', { customerId: customer, amount: 100000 })).status, 400);
  assert.equal((await call('POST', '/accounts/collect-payment', { customerId: customer, amount: -500 })).status, 400);
  assert.equal((await call('POST', '/accounts/collect-payment', { customerId: customer, amount: 1000 })).customer.outstandingBalance, 2000);
  await call('PUT', `/sales/${sale._id}`, { items: [{ inventory: id, quantity: 3 }], paymentMode: 'credit' });
  const ledger = await call('GET', `/accounts/customer-ledger/${customer}`);
  assert.equal(ledger.status, 200);
  assert.equal(ledger.outstandingBalance, 3500);
  assert.equal(ledger.entries.at(-1).runningBalance, 3500);
  assert.equal((await call('DELETE', `/customers/${customer}`)).status, 400);
  assert.equal((await call('GET', `/reports/sales?customer=${customer}`)).summary.saleCount, 1);
});

test('returns give back what was charged and balance the ledger', async () => {
  const customer = await addCustomer('Return customer');
  const id = await addItem('Return item');
  const before0 = await cash();
  const { sale } = await sell([{ inventory: id, quantity: 4 }], { customer, discountAmount: 600 }); // 5400
  const back = await call('POST', `/sales/${sale._id}/return`, { items: [{ inventory: id, quantity: 1 }] });
  assert.equal(back.sale.totalAmount, 4050);
  assert.equal(await cash(), before0 + 4050);
  assert.equal(await stock(id), 97);
  assert.equal((await call('GET', `/accounts/customer-ledger/${customer}`)).entries.at(-1).runningBalance, 0);
});

test('changing a sale price does not change what we owe the company', async () => {
  const id = await addItem('Credit stock', 100, { purchaseMode: 'credit' });
  const owed = async () => (await call('GET', '/payables')).payables.find((p) => p.inventory === id).amount;
  await sell([{ inventory: id, quantity: 60 }]);
  await call('PUT', `/inventory/${id}`, { salePricePerUnit: 1600 });
  assert.equal(await owed(), 100000);
  await call('PUT', `/inventory/${id}`, { purchasePricePerUnit: 1100 });
  assert.equal(await owed(), 110000);
});

test('purchases and company payments reach the cash book and stay in step', async () => {
  const id = await addItem('Purchase item', 0);
  const start0 = await cash();
  await call('POST', '/purchases', { company, items: [{ inventory: id, quantity: 10, purchasePrice: 1000 }], paymentMode: 'cash' });
  assert.equal(await cash(), start0 - 10000);
  const { purchase } = await call('POST', '/purchases', { company, items: [{ inventory: id, quantity: 5, purchasePrice: 1000 }], paymentMode: 'credit' });
  await call('POST', `/payables/${purchase.payable}/pay`, { paidAmount: 5000 });
  assert.equal((await call('GET', `/purchases/${purchase._id}`)).purchase.status, 'paid');
  assert.equal(await cash(), start0 - 15000);
  assert.equal(await stock(id), 15);
});

test('stock transfer reaches the other branch once', async () => {
  const id = await addItem('Transfer item');
  const send = () => call('POST', '/branches/transfers', { sourceBranch: branchA, destinationBranch: branchB, items: [{ inventory: id, quantity: 30 }] });
  const { transfer } = await send();
  await Promise.all([1, 2].map(() => call('PUT', `/branches/transfers/${transfer._id}/receive`)));
  assert.equal(await stock(id), 70);
  const there = (await call('GET', '/inventory?search=Transfer', null, branchB)).inventory;
  assert.deepEqual(there.map((i) => i.quantity), [30]);
  const second = await send();
  for (let i = 0; i < 3; i += 1) await call('PUT', `/branches/transfers/${second.transfer._id}/cancel`);
  assert.equal(await stock(id), 70);
});

test('profit uses the real cost', async () => {
  const branch = (await call('POST', '/branches', { name: 'Profit', code: 'PRF' })).branch._id;
  const comp = (await call('POST', '/companies', { name: 'P' }, branch)).company._id;
  const { item } = await call('POST', '/inventory', { company: comp, productName: 'P', quantity: 10, purchasePricePerUnit: 1000, salePricePerUnit: 1500 }, branch);
  await call('POST', '/sales', { items: [{ inventory: item._id, quantity: 2 }], paymentMode: 'cash' }, branch);
  assert.equal((await call('GET', '/reports/financial', null, branch)).grossProfit, 1000);
});

test('the default login does not come back after the username is changed', async () => {
  await call('PUT', '/auth/profile', { username: 'haider', currentPassword: 'first-pass', newPassword: 'second-pass' });
  await stop();
  await start();
  const login = (username, password) => call('POST', '/auth/login', { username, password }, null);
  assert.equal((await login('admin', 'first-pass')).status, 401);
  assert.equal((await login('haider', 'second-pass')).status, 200);
});

test('register products replace the sample ones, and undo brings them back', async () => {
  const sample = await addItem('Sample medicine', 5);
  const { sale } = await sell([{ inventory: sample, quantity: 1 }]);
  await mongoose.connect(DB);
  const { load, undo, plan } = require('../src/scripts/load-register');
  const list = require('../src/data/register-products.json');
  const names = async (q = '') => (await call('GET', `/inventory?${q}`)).inventory;

  assert.ok((await plan()).old.some((o) => o.productName === 'Sample medicine'));
  // The button on the Inventory page: it must send the number of products the user agreed to remove
  const shown = await call('GET', '/inventory/register');
  assert.equal(shown.loaded, false);
  assert.ok(shown.old.some((o) => o.name === 'Sample medicine') && shown.total === list.length);
  assert.equal((await call('POST', '/inventory/register', { remove: shown.old.length - 1 })).status, 409);
  assert.equal((await plan()).old.length, shown.old.length, 'a refused click changes nothing');
  const clicked = await call('POST', '/inventory/register', { remove: shown.old.length });
  assert.equal(clicked.hidden, shown.old.length);
  assert.equal((await call('GET', '/inventory/register')).loaded, true);
  assert.equal((await call('POST', '/inventory/register', { remove: 0 })).status, 400);
  let items = await names();
  assert.equal(items.length, list.length);
  assert.ok(items.every((i) => i.quantity === 0 && !i.isLowStock), 'no low stock alarm for products that were never stocked');
  assert.equal((await names('search=ایبامیکٹن')).length, 1);
  assert.equal((await names('search=abamectin')).length, 1);
  assert.equal((await names('unfinished=true')).length, list.length);
  assert.equal((await call('GET', '/companies')).companies.some((c) => c.name === 'Syngenta'), true);
  assert.equal((await call('GET', `/sales/${sale._id}`)).sale.items[0].productName, 'Sample medicine');

  // Name checked, price set, stock added: a normal product. A price of 0 is never billed.
  const ardent = items.find((i) => i.productName.startsWith('Agile Super'));
  await call('POST', `/inventory/${ardent._id}/stock-in`, { quantity: 20 });
  assert.equal((await sell([{ inventory: ardent._id, quantity: 1 }])).status, 400);
  const saved = await call('PUT', `/inventory/${ardent._id}`, { productName: 'Agile (ایجائل)', purchasePricePerUnit: 400, salePricePerUnit: 500 });
  assert.equal(saved.item.checkName, false);
  assert.equal((await sell([{ inventory: ardent._id, quantity: 1 }])).sale.totalAmount, 500);

  // Running it again must not double anything, undo a corrected name, or hide what was added later
  const later = await addItem('Added later');
  assert.deepEqual(await load(), { added: 0, hidden: 0 });
  items = await names();
  assert.equal(items.length, list.length + 1);
  assert.ok(items.some((i) => i.productName === 'Agile (ایجائل)') && items.some((i) => i._id === later));

  await undo();
  items = await names();
  assert.ok(items.some((i) => i.productName === 'Sample medicine'));
  assert.ok(!items.some((i) => i.productName.startsWith('Ardent')));
  await load();
  assert.ok((await names()).some((i) => i.productName.startsWith('Ardent')));
});
