// Runs the real server against a throwaway database and checks the money and stock rules.
//   npm test          (needs MongoDB on 127.0.0.1:27017, or set TEST_MONGODB_URI)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

const DB = process.env.TEST_MONGODB_URI || `mongodb://127.0.0.1:27017/gv_test_${Date.now()}`;
const PORT = 5099;
const API = `http://127.0.0.1:${PORT}/api`;
let server; let token; let branchA; let branchB; let company;

const start = () => new Promise((resolve, reject) => {
  server = spawn('node', [path.join(__dirname, '../src/server.js')], {
    env: { ...process.env, PORT, MONGODB_URI: DB, JWT_SECRET: 'test', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'first-pass', NODE_ENV: 'test', ML_SERVICE_URL: `http://127.0.0.1:${PORT + 1}` },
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
  token = (await call('PUT', '/auth/profile', { username: 'haider', currentPassword: 'first-pass', newPassword: 'second-pass' })).token;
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

// ── Safe delete and safe login. The database is still connected from the test above. ──
const rows = (name, filter = {}) => mongoose.connection.db.collection(name).countDocuments(filter);
const oid = (id) => new mongoose.Types.ObjectId(id);
const verify = async (withToken) => (await fetch(`${API}/auth/verify`, { headers: { authorization: `Bearer ${withToken}` } })).status;
const signIn = async (password) => (await call('POST', '/auth/login', { username: 'haider', password }, null)).token;

test('the main branch and the last active branch cannot be erased', async () => {
  const before = await rows('sales', { branchId: oid(branchA) });
  assert.ok(before > 0);
  assert.equal((await call('DELETE', `/branches/${branchA}/hard`, { name: 'Vehari' })).status, 400);

  // Old data can have no main branch at all. Then only the "last active" rule protects the shop.
  const branches = mongoose.connection.db.collection('branches');
  await branches.updateOne({ _id: oid(branchA) }, { $set: { isMain: false } });
  const others = (await branches.find({ _id: { $ne: oid(branchA) }, isActive: true }).toArray()).map((b) => b._id);
  await branches.updateMany({ _id: { $in: others } }, { $set: { isActive: false } });
  const last = await call('DELETE', `/branches/${branchA}/hard`, { name: 'Vehari' });
  assert.equal(last.status, 400);
  assert.match(last.message, /last active/);
  await branches.updateOne({ _id: oid(branchA) }, { $set: { isMain: true } });
  await branches.updateMany({ _id: { $in: others } }, { $set: { isActive: true } });
  assert.equal(await rows('sales', { branchId: oid(branchA) }), before);
});

test('a branch is erased only with its exact name, and other branches stay', async () => {
  const branch = (await call('POST', '/branches', { name: 'Test Mandi', code: 'TMD' })).branch._id;
  await call('POST', '/customers', { name: 'Mandi customer' }, branch);
  const others = await rows('customers', { branchId: oid(branchA) });
  for (const body of [undefined, {}, { name: '' }, { name: 'test mandi' }, { name: 'Vehari' }, { name: { $ne: '' } }]) {
    assert.equal((await call('DELETE', `/branches/${branch}/hard`, body)).status, 400);
  }
  assert.equal(await rows('branches', { _id: oid(branch) }), 1);
  assert.equal(await rows('customers', { branchId: oid(branch) }), 1);

  assert.equal((await call('DELETE', `/branches/${branch}/hard`, { name: 'Test Mandi' })).status, 200);
  assert.equal(await rows('branches', { _id: oid(branch) }), 0);
  assert.equal(await rows('customers', { branchId: oid(branch) }), 0);
  assert.equal(await rows('customers', { branchId: oid(branchA) }), others);
});

test('a full copy of a bill is kept, once, before it is deleted', async () => {
  const id = await addItem('Copy item', 50);
  const { sale } = await sell([{ inventory: id, quantity: 4 }], { notes: 'keep me' });
  const results = await Promise.all([1, 2, 3].map(() => call('DELETE', `/sales/${sale._id}`)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 404, 404]);
  assert.equal(await stock(id), 50, 'stock comes back once');
  const copies = await mongoose.connection.db.collection('deletedrecords').find({ number: sale.invoiceNumber }).toArray();
  assert.equal(copies.length, 1);
  assert.ok(copies[0].deletedAt instanceof Date);
  const { record } = copies[0];
  assert.deepEqual([record.totalAmount, record.notes, record.items[0].quantity, record.payments[0].amount], [6000, 'keep me', 4, 6000]);
});

test('no copy, no delete', async () => {
  const id = await addItem('No copy item', 50);
  const { sale } = await sell([{ inventory: id, quantity: 5 }]);
  const money = await cash();
  const { db } = mongoose.connection;
  await db.command({ collMod: 'deletedrecords', validator: { blocked: true } }); // the database refuses every copy
  const refused = await call('DELETE', `/sales/${sale._id}`);
  await db.command({ collMod: 'deletedrecords', validator: {} });
  assert.equal(refused.status, 500);
  assert.match(refused.message, /not deleted/);
  assert.equal((await call('GET', `/sales/${sale._id}`)).status, 200);
  assert.equal(await stock(id), 45);
  assert.equal(await cash(), money);
  assert.equal((await call('DELETE', `/sales/${sale._id}`)).status, 200);
  assert.equal(await stock(id), 50);
});

test('an old token still works, and a changed password logs out every other device', async () => {
  await mongoose.connection.db.collection('users').updateOne({ username: 'haider' }, { $unset: { sessionVersion: '' } }); // a user from before this update
  const user = await mongoose.connection.db.collection('users').findOne({ username: 'haider' });
  const oldToken = jwt.sign({ id: user._id }, 'test', { expiresIn: '7d' });
  assert.equal(await verify(oldToken), 200);

  token = await signIn('second-pass');
  const phone = await signIn('second-pass');
  const wrong = await call('PUT', '/auth/profile', { currentPassword: 'not-it', newPassword: 'third-pass' });
  assert.equal(wrong.status, 400);
  assert.equal(await verify(phone), 200, 'a wrong password logs nobody out');
  assert.equal((await call('PUT', '/auth/profile', { fullName: 'Haider' })).token, undefined);
  assert.equal(await verify(phone), 200, 'a new name logs nobody out');

  const changed = await call('PUT', '/auth/profile', { currentPassword: 'second-pass', newPassword: 'third-pass' });
  assert.equal(changed.status, 200);
  assert.equal(await verify(changed.token), 200);
  for (const t of [oldToken, token, phone]) assert.equal(await verify(t), 401);
  token = changed.token;
});

test('logout ends one device, log out of all devices ends all', async () => {
  const phone = await signIn('third-pass');
  await call('POST', '/auth/logout');
  assert.equal(await verify(phone), 200);
  assert.equal((await fetch(`${API}/auth/logout-all`, { method: 'POST' })).status, 401);
  assert.equal(await verify(phone), 200);
  assert.equal((await call('POST', '/auth/logout-all')).status, 200);
  assert.equal(await verify(phone), 401);
  assert.equal(await verify(token), 401);
  token = await signIn('third-pass');
  assert.equal(await verify(token), 200);
});

test('uploaded files need a login', async () => {
  const file = path.join(__dirname, '../src/uploads/documents', `test-${Date.now()}.txt`);
  fs.writeFileSync(file, 'company paper');
  try {
    const url = `http://127.0.0.1:${PORT}/uploads/documents/${path.basename(file)}`;
    assert.equal((await fetch(url)).status, 401);
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
    assert.equal(await res.text(), 'company paper');
  } finally {
    fs.unlinkSync(file);
  }
});

// ── Everything is saved or nothing. These need a MongoDB with transactions (a replica set). ──
const hasTransactions = async () => Boolean((await mongoose.connection.db.admin().command({ hello: 1 })).setName);
const NEEDS_REPLICA_SET = 'this MongoDB is not a replica set';

// Every record in the shop, to compare before and after. Counters only make numbers, a gap there is harmless.
async function everything(skip = []) {
  const { db } = mongoose.connection;
  const out = {};
  for (const { name } of await db.listCollections().toArray()) {
    if (!['counters', 'users', ...skip].includes(name)) out[name] = await db.collection(name).find().sort({ _id: 1 }).toArray();
  }
  return out;
}
// The database refuses every write there. For savedrequests only the answer is refused, which is the very last step.
const block = (name, blocked) => mongoose.connection.db.command({
  collMod: name, validator: !blocked ? {} : name === 'savedrequests' ? { answer: null } : { blocked: true },
});

const COLLECTIONS = ['inventories', 'stocklogs', 'sales', 'customers', 'notifications', 'purchases', 'payables', 'cashbook', 'stock_transfers', 'deletedrecords', 'savedrequests'];
const line = (inventory, quantity = 4) => [{ inventory, quantity }];
const buy = (inventory, paymentMode) => call('POST', '/purchases', { company, paymentMode, items: [{ inventory, quantity: 5, purchasePrice: 1000 }] });
const creditSale = async (id, customer) => (await sell(line(id), { customer, paymentMode: 'credit' })).sale._id;

// Each one prepares new records and returns the request to test. `last` is where its last step is saved.
const ACTIONS = {
  'sale, cash': { last: 'cashbook', make: (id, customer) => ['POST', '/sales', { items: line(id), customer, paymentMode: 'cash' }] },
  'sale, partial': { last: 'cashbook', make: (id, customer) => ['POST', '/sales', { items: line(id), customer, paymentMode: 'partial', paidAmount: 1000 }] },
  'sale edit': { last: 'cashbook', make: async (id, customer) => ['PUT', `/sales/${(await sell(line(id), { customer })).sale._id}`, { items: line(id, 2), paymentMode: 'cash' }] },
  'sale delete': { last: 'cashbook', make: async (id, customer) => ['DELETE', `/sales/${(await sell(line(id), { customer })).sale._id}`] },
  'sale payment': { last: 'cashbook', make: async (id, customer) => ['POST', `/sales/${await creditSale(id, customer)}/pay`, { amount: 500 }] },
  'sale return': { last: 'cashbook', make: async (id, customer) => ['POST', `/sales/${(await sell(line(id), { customer })).sale._id}/return`, { items: line(id, 1) }] },
  'sale return, udhaar and cash back': {
    last: 'cashbook',
    make: async (id, customer) => ['POST', `/sales/${(await sell(line(id), { customer, paymentMode: 'partial', paidAmount: 5000 })).sale._id}/return`, { items: line(id, 3), reason: 'Wrong item' }],
  },
  'purchase, cash': { last: 'cashbook', make: (id) => ['POST', '/purchases', { company, paymentMode: 'cash', items: [{ inventory: id, quantity: 5, purchasePrice: 1000 }] }] },
  'purchase, credit': { last: 'stocklogs', make: (id) => ['POST', '/purchases', { company, paymentMode: 'credit', items: [{ inventory: id, quantity: 5, purchasePrice: 1000 }] }] },
  'purchase payment': { last: 'cashbook', make: async (id) => ['POST', `/purchases/${(await buy(id, 'credit')).purchase._id}/pay`, { amount: 700 }] },
  'purchase return, cash': { last: 'cashbook', make: async (id) => ['POST', `/purchases/${(await buy(id, 'cash')).purchase._id}/return`, { items: line(id, 2) }] },
  'purchase return, credit': { last: 'payables', make: async (id) => ['POST', `/purchases/${(await buy(id, 'credit')).purchase._id}/return`, { items: line(id, 2) }] },
  'bill to pay payment': { last: 'cashbook', make: async (id) => ['POST', `/payables/${(await buy(id, 'credit')).purchase.payable}/pay`, { paidAmount: 700 }] },
  'customer payment on two bills': {
    last: 'notifications',
    make: async (id, customer) => { await creditSale(id, customer); await creditSale(id, customer); return ['POST', '/accounts/collect-payment', { customerId: customer, amount: 9000 }]; },
  },
  'new product': {
    last: 'notifications', // on credit and low on stock, so it writes everywhere a new product can
    make: () => ['POST', '/inventory', { company, productName: 'Step product', quantity: 2, lowStockThreshold: 10, purchasePricePerUnit: 10, salePricePerUnit: 20, unit: 'bottles', purchaseMode: 'credit' }],
  },
  'product edit, on credit': {
    last: 'payables',
    make: async (id) => ['PUT', `/inventory/${await addItem(`Edit ${id}`, 10, { purchaseMode: 'credit' })}`, { quantity: 12, purchasePricePerUnit: 1100, purchaseMode: 'credit' }],
  },
  'product edit, credit to cash': {
    last: 'stocklogs', // after this it only deletes the unpaid bill, which a validator cannot refuse
    make: async (id) => ['PUT', `/inventory/${await addItem(`Edit ${id}`, 10, { purchaseMode: 'credit' })}`, { quantity: 12, purchaseMode: 'debit' }],
  },
  'stock in': { last: 'stocklogs', make: (id) => ['POST', `/inventory/${id}/stock-in`, { quantity: 3 }] },
  'stock out': { last: 'stocklogs', make: (id) => ['POST', `/inventory/${id}/stock-out`, { quantity: 3 }] },
  'stock adjust': { last: 'stocklogs', make: (id) => ['POST', `/inventory/${id}/adjust`, { newQuantity: 7 }] },
  'transfer create': { last: 'notifications', make: (id) => ['POST', '/branches/transfers', { sourceBranch: branchA, destinationBranch: branchB, items: line(id) }] },
  'transfer receive': { last: 'stocklogs', make: async (id) => ['PUT', `/branches/transfers/${(await call('POST', '/branches/transfers', { sourceBranch: branchA, destinationBranch: branchB, items: line(id) })).transfer._id}/receive`] },
  'transfer cancel': { last: 'stocklogs', make: async (id) => ['PUT', `/branches/transfers/${(await call('POST', '/branches/transfers', { sourceBranch: branchA, destinationBranch: branchB, items: line(id) })).transfer._id}/cancel`] },
};

test('when any step of an action fails, nothing at all is changed', async (t) => {
  if (!(await hasTransactions())) return t.skip(NEEDS_REPLICA_SET);
  await addCustomer('Opens the collection');
  for (const [name, { last, make }] of Object.entries(ACTIONS)) {
    await t.test(name, async () => {
      const failedAt = [];
      for (const collection of COLLECTIONS) {
        const id = await addItem(`Step ${name} ${collection}`, 50);
        const [method, url, fields] = await make(id, await addCustomer(`Step ${name} ${collection}`));
        const body = { ...fields, requestId: randomUUID() }; // as the forms do; the other actions ignore it
        const before = await everything();
        await block(collection, true);
        const result = await call(method, url, body);
        await block(collection, false);
        if (result.status < 400) continue; // this action does not write there
        failedAt.push(collection);
        assert.deepEqual(await everything(), before, `${name}: something changed although ${collection} failed`);
        const again = await call(method, url, body);
        assert.ok(again.status < 300, `${name} works again after ${collection} failed: ${again.message}`);
      }
      assert.ok(failedAt.includes(last), `${name}: the last step (${last}) was tested`);
      assert.ok(failedAt.length >= 2, `${name}: changes more than one place`);
    });
  }
});

// ── Returns. Every number here was worked out by hand. ──
const L = (inventory, quantity, price, discountPerUnit = 0) => ({ inventory, quantity, salePricePerUnit: price, purchasePrice: price, discountPerUnit });
const N = (value, owesLess, cash, bank) => ({ value, owesLess, cash, bank });
// pay: paid later. back: each return as [[line of the bill, quantity]] or the error. bill: [total, paid, status, due] after all returns.
// drawer: what the returns did to today's cash. left: stock after all returns; it starts at 100.
const SALE_RETURNS = {
  // 5 x 100 - 50 = 450, so one is really 90
  'discount on the bill': { items: [[5, 100]], extra: { discountAmount: 50 }, back: [[[[0, 2]], N(180, 0, 180, 0)], [[[0, 3]], N(270, 0, 270, 0)]], bill: [0, 0, 'returned', 0], drawer: -450, left: 100 },
  // 4 x (100 - 10) = 360 - 36 = 324, so one is 81
  'discount per unit and on the bill': { items: [[4, 100, 10]], extra: { discountAmount: 36 }, back: [[[[0, 1]], N(81, 0, 81, 0)]], bill: [243, 243, 'paid', 0], drawer: -81, left: 97 },
  'full udhaar': { items: [[5, 100]], extra: { paymentMode: 'credit' }, back: [[[[0, 2]], N(200, 200, 0, 0)]], bill: [300, 0, 'credit', 300], drawer: 0, left: 97 },
  // 500, paid 300, owes 200. First return 100: owes 100. Second 200: owes 0 and gets 100
  'part paid, two returns': { items: [[5, 100]], extra: { paymentMode: 'partial', paidAmount: 300 }, back: [[[[0, 1]], N(100, 100, 0, 0)], [[[0, 2]], N(200, 100, 100, 0)]], bill: [200, 200, 'paid', 0], drawer: -100, left: 98 },
  'paid by bank': { items: [[5, 100]], extra: { paymentMode: 'bank_transfer' }, back: [[[[0, 2]], N(200, 0, 0, 200)]], bill: [300, 300, 'paid', 0], drawer: 0, left: 97 },
  'udhaar, paid later by bank': { items: [[5, 100]], extra: { paymentMode: 'credit' }, pay: [500, 'bank_transfer'], back: [[[[0, 2]], N(200, 0, 0, 200)]], bill: [300, 300, 'paid', 0], drawer: 0, left: 97 },
  // 100 cash and 400 bank. 300 goes back: the 100 cash first, then 200 by bank. The next 200 is all bank.
  'cash and bank on one bill': { items: [[5, 100]], extra: { paymentMode: 'partial', paidAmount: 100 }, pay: [400, 'bank_transfer'], back: [[[[0, 3]], N(300, 0, 100, 200)], [[[0, 2]], N(200, 0, 0, 200)]], bill: [0, 0, 'returned', 0], drawer: -100, left: 100 },
  // 3 x 100 - 200 = 100
  'the last paisa': { items: [[3, 100]], extra: { discountAmount: 200 }, back: [[[[0, 1]], N(33.33, 0, 33.33, 0)], [[[0, 1]], N(33.33, 0, 33.33, 0)], [[[0, 1]], N(33.34, 0, 33.34, 0)]], bill: [0, 0, 'returned', 0], drawer: -100, left: 100 },
  // 2 x 100 + 3 x 90 = 470
  'the same product twice': { items: [[2, 100], [3, 90]], back: [[[[1, 1]], N(90, 0, 90, 0)], [[[0, 2], [1, 1]], N(290, 0, 290, 0)], [[[0, 1]], /up to 0 of/], [[[1, 2]], /up to 1 of/]], bill: [90, 90, 'paid', 0], drawer: -380, left: 99 },
  'small quantities': { items: [[0.3, 100]], back: [[[[0, 0.1]], N(10, 0, 10, 0)], [[[0, 0.2]], N(20, 0, 20, 0)]], bill: [0, 0, 'returned', 0], drawer: -30, left: 100 },
  'more than was sold': { items: [[2, 100]], back: [[[[0, 3]], /up to 2 of/], [[[0, 1], [0, 1], [0, 1]], /up to 0 of/], [[[0, -1]], /up to 2 of/], [[], /items required/]], bill: [200, 200, 'paid', 0], drawer: 0, left: 98 },
};
const PURCHASE_RETURNS = {
  'discount on the bill': { items: [[5, 100]], extra: { discountAmount: 50 }, back: [[[[0, 2]], N(180, 0, 180, 0)], [[[0, 3]], N(270, 0, 270, 0)]], bill: [0, 0, 'returned', 0], drawer: 450, left: 100 },
  'full udhaar': { items: [[5, 100]], extra: { paymentMode: 'credit' }, back: [[[[0, 2]], N(200, 200, 0, 0)]], bill: [300, 0, 'pending', 300], drawer: 0, left: 103 },
  // 500, paid 400, we owe 100. 200 goes back: we owe 0 and get 100
  'part paid, two returns': { items: [[5, 100]], extra: { paymentMode: 'credit' }, pay: [400, 'cash'], back: [[[[0, 2]], N(200, 100, 100, 0)], [[[0, 3]], N(300, 0, 300, 0)]], bill: [0, 0, 'returned', 0], drawer: 400, left: 100 },
  'paid by bank': { items: [[5, 100]], extra: { paymentMode: 'bank_transfer' }, back: [[[[0, 2]], N(200, 0, 0, 200)]], bill: [300, 300, 'paid', 0], drawer: 0, left: 103 },
  'udhaar, paid later by bank': { items: [[5, 100]], extra: { paymentMode: 'credit' }, pay: [500, 'bank_transfer'], back: [[[[0, 2]], N(200, 0, 0, 200)]], bill: [300, 300, 'paid', 0], drawer: 0, left: 103 },
  // 3 x 100 - 100 = 200
  'the last paisa': { items: [[3, 100]], extra: { discountAmount: 100 }, back: [[[[0, 1]], N(66.67, 0, 66.67, 0)], [[[0, 1]], N(66.67, 0, 66.67, 0)], [[[0, 1]], N(66.66, 0, 66.66, 0)]], bill: [0, 0, 'returned', 0], drawer: 200, left: 100 },
  'the last paisa, udhaar': { items: [[3, 100]], extra: { discountAmount: 200, paymentMode: 'credit' }, back: [[[[0, 1]], N(33.33, 33.33, 0, 0)], [[[0, 1]], N(33.33, 33.33, 0, 0)]], bill: [33.34, 0, 'pending', 33.34], drawer: 0, left: 101 },
  'the same product twice': { items: [[2, 100], [3, 90]], back: [[[[0, 2]], N(200, 0, 200, 0)], [[[1, 1]], N(90, 0, 90, 0)]], bill: [180, 180, 'paid', 0], drawer: 290, left: 102 },
  'small quantities, nothing else in stock': { start: 0, items: [[0.3, 100]], back: [[[[0, 0.1]], N(10, 0, 10, 0)], [[[0, 0.2]], N(20, 0, 20, 0)]], bill: [0, 0, 'returned', 0], drawer: 30, left: 0 },
  'goods already sold': { start: 0, items: [[5, 100]], sold: 4, back: [[[[0, 2]], /Insufficient stock .* Available: 1/], [[[0, 1]], N(100, 0, 100, 0)]], bill: [400, 400, 'paid', 0], drawer: 100, left: 0 },
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a}, by hand ${b}`);

for (const [kind, cases] of [['sale', SALE_RETURNS], ['purchase', PURCHASE_RETURNS]]) {
  test(`${kind} returns: bill, khata, cash and stock are as worked out by hand, and the box shows the same`, async (t) => {
    for (const [name, c] of Object.entries(cases)) {
      await t.test(name, async () => {
        const id = await addItem(`${kind} return ${name}`, c.start ?? 100);
        const customer = await addCustomer(`${kind} return ${name}`);
        const url = `/${kind}s`;
        const items = c.items.map(([quantity, price, less]) => L(id, quantity, price, less));
        const made = await call('POST', url, { ...(kind === 'sale' ? { customer } : { company }), paymentMode: 'cash', items, ...c.extra });
        assert.equal(made.status, 201, made.message);
        let bill = made[kind];
        if (c.pay) assert.equal((await call('POST', `${url}/${bill._id}/pay`, { amount: c.pay[0], mode: c.pay[1] })).status, 200);
        if (c.sold) await sell(line(id, c.sold));
        const ids = bill.items.map((i) => i._id);
        const drawer = await cash();

        for (const [take, want] of c.back) {
          const body = { items: take.map(([row, quantity]) => ({ line: ids[row], quantity })), reason: 'Test' };
          const before = await everything();
          const shown = await call('POST', `${url}/${bill._id}/return/preview`, body);
          assert.deepEqual(await everything(), before, 'the preview saves nothing');
          const saved = await call('POST', `${url}/${bill._id}/return`, { ...body, shown: shown.effect });
          if (want instanceof RegExp) {
            for (const answer of [shown, saved]) { assert.equal(answer.status, 400); assert.match(answer.message, want); }
            assert.deepEqual(await everything(), before, 'a refused return changes nothing');
            continue;
          }
          assert.equal(saved.status, 200, saved.message);
          const { value, owesLess, cash: money, bank, stock: moved } = shown.effect;
          assert.deepEqual({ value, owesLess, cash: money, bank }, want);
          assert.deepEqual(saved.effect, shown.effect, 'the box showed what was saved');
          assert.equal(moved.length, 1);
          near(await stock(id), moved[0].to, 'stock in the box');
          bill = saved[kind];
          const last = bill.returns.at(-1);
          assert.equal(last.totalReturnAmount, value);
          near(last.items.reduce((s, i) => s + (i.lineTotal ?? i.totalPrice), 0), value, 'the lines of the return');
        }

        const returned = bill.returns.reduce((s, r) => s + r.totalReturnAmount, 0);
        const total = kind === 'sale' ? bill.totalAmount : bill.totalAmount - bill.discountAmount - returned;
        const [wantTotal, wantPaid, status, due] = c.bill;
        near(total, wantTotal, 'bill');
        assert.deepEqual([bill.paidAmount, bill.status, bill.remainingAmount], [wantPaid, status, due]);
        near((await cash()) - drawer, c.drawer, 'cash');
        near(await stock(id), c.left, 'stock');
        if (kind === 'sale') {
          near((await call('GET', `/customers/${customer}`)).customer.outstandingBalance, due, 'khata');
          near((await call('GET', `/accounts/customer-ledger/${customer}`)).entries.at(-1).runningBalance, due, 'ledger');
        } else if (bill.payable) {
          const toPay = (await call('GET', '/payables')).payables.find((p) => p._id === bill.payable);
          near(toPay.amount - toPay.paidAmount, due, 'bills to pay');
        }
      });
    }
  });
}

test('people who return the same item at the same moment never return more than the bill has', async () => {
  for (const [url, make] of [['/sales', async (id) => (await sell(line(id, 5))).sale._id], ['/purchases', async (id) => (await buy(id, 'cash')).purchase._id]]) {
    const id = await addItem(`Rush return ${url}`, 50);
    const bill = await make(id);
    const held = await stock(id);
    const drawer = await cash();
    // 6 people want 2 each, but the bill has 5: two of them can get it
    const answers = await Promise.all(Array.from({ length: 6 }, () => call('POST', `${url}/${bill}/return`, { items: line(id, 2), requestId: randomUUID() })));
    const good = answers.filter((a) => a.status === 200);
    assert.ok(good.length >= 1 && good.length <= 2 && answers.every((a) => [200, 400, 409, 503].includes(a.status)), JSON.stringify(answers.map((a) => [a.status, a.message])));
    if (await hasTransactions()) assert.equal(good.length, 2);
    const after = await call('GET', `${url}/${bill}`);
    const saved = after.sale || after.purchase;
    assert.equal(saved.items[0].returnedQuantity, good.length * 2);
    assert.equal(saved.returns.length, good.length);
    assert.equal(await stock(id), held + (url === '/sales' ? 1 : -1) * good.length * 2);
    near((await cash()) - drawer, (url === '/sales' ? -1 : 1) * good.reduce((s, a) => s + a.effect.value, 0), 'cash');
  }
});

test('a return is not saved with other numbers than the box showed', async () => {
  const id = await addItem('Changed bill', 50);
  const { sale } = await sell(line(id, 4), { paymentMode: 'credit' });
  const body = { items: line(id, 1) };
  const { effect: shown } = await call('POST', `/sales/${sale._id}/return/preview`, body);
  assert.deepEqual([shown.owesLess > 0, shown.cash], [true, 0]);
  await call('POST', `/sales/${sale._id}/pay`, { amount: sale.totalAmount }); // somebody else collects the udhaar
  const requestId = randomUUID();
  const refused = await call('POST', `/sales/${sale._id}/return`, { ...body, shown, requestId });
  assert.equal(refused.status, 409);
  assert.equal(await stock(id), 46);
  const { effect: now } = await call('POST', `/sales/${sale._id}/return/preview`, body);
  assert.deepEqual([now.owesLess, now.cash], [0, now.value]);
  assert.equal((await call('POST', `/sales/${sale._id}/return`, { ...body, shown: now, requestId })).status, 200);
});

test('20 sales at the same moment with 10 in stock: 10 save, khata and cash match', async () => {
  const id = await addItem('Rush item', 10);
  const customer = await addCustomer('Rush customer');
  const money = await cash();
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => sell([{ inventory: id, quantity: 1 }], { customer, paymentMode: i % 2 ? 'credit' : 'cash' })));
  const saved = results.filter((r) => r.status === 201).map((r) => r.sale);
  assert.equal(saved.length, 10);
  assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 400 && /Insufficient stock/.test(r.message)));
  assert.equal(await stock(id), 0);
  const total = (mode) => saved.filter((s) => s.paymentMode === mode).reduce((sum, s) => sum + s.totalAmount, 0);
  assert.equal((await call('GET', `/customers/${customer}`)).customer.outstandingBalance, total('credit'));
  assert.equal((await cash()) - money, total('cash'));
});

test('a server killed in the middle of a sale leaves nothing behind', async (t) => {
  if (!(await hasTransactions())) return t.skip(NEEDS_REPLICA_SET);
  const admin = mongoose.connection.db.admin();
  const id = await addItem('Killed item', 30);
  await sell(line(id)); // opens the cash book day
  const before = await everything(['notifications']);
  // Holds the server on its first "update", which is the cash book: stock and bill are already written
  let point;
  try {
    point = await admin.command({ configureFailPoint: 'failCommand', mode: { times: 1 }, data: { failCommands: ['update'], blockConnection: true, blockTimeMS: 5000 } });
  } catch { return t.skip('start mongod with --setParameter enableTestCommands=1 for this test'); }
  const lost = sell(line(id)).catch(() => 'no answer');
  await admin.command({ waitForFailPoint: 'failCommand', timesEntered: point.count + 1, maxTimeMS: 5000 });
  server.removeAllListeners('exit');
  const dead = new Promise((resolve) => { server.on('exit', resolve); });
  server.kill('SIGKILL');
  await dead;
  assert.equal(await lost, 'no answer');
  await start();
  assert.deepEqual(await everything(['notifications']), before);
  assert.equal((await sell(line(id))).status, 201);
  assert.equal(await stock(id), 22);
});

test('the same form never saves twice, one after another or at the same moment', async (t) => {
  const customer = await addCustomer('Same form customer');
  const purchase = async (id) => (await buy(id, 'credit')).purchase;
  const forms = {
    sale: { make: (id) => ['/sales', { items: line(id, 10), customer, paymentMode: 'partial', paidAmount: 1000 }], status: 201 }, // takes all the stock
    purchase: { make: (id) => ['/purchases', { company, paymentMode: 'cash', items: [{ inventory: id, quantity: 5, purchasePrice: 1000 }] }], status: 201 },
    'sale payment': { make: async (id) => [`/sales/${await creditSale(id, customer)}/pay`, { amount: 500 }] },
    'purchase payment': { make: async (id) => [`/purchases/${(await purchase(id))._id}/pay`, { amount: 5000 }] }, // pays all of it
    'bill to pay payment': { make: async (id) => [`/payables/${(await purchase(id)).payable}/pay`, { paidAmount: 700 }] },
    'customer payment': { make: async (id) => { await creditSale(id, customer); return ['/accounts/collect-payment', { customerId: customer, amount: 300 }]; } },
  };
  Object.assign(forms, {
    'sale return': { make: async (id) => [`/sales/${(await sell(line(id), { customer })).sale._id}/return`, { items: line(id, 2) }], count: [0, 0, 0, 1] },
    'purchase return': { make: async (id) => [`/purchases/${(await buy(id, 'cash')).purchase._id}/return`, { items: line(id, 2) }], count: [0, 0, 0, 1] },
    'stock in': { make: (id) => [`/inventory/${id}/stock-in`, { quantity: 3 }], count: [0, 0, 0, 0, 1] },
    'stock out': { make: (id) => [`/inventory/${id}/stock-out`, { quantity: 10 }], count: [0, 0, 0, 0, 1] }, // takes all the stock
    'stock adjust': { make: (id) => [`/inventory/${id}/adjust`, { newQuantity: 7 }], count: [0, 0, 0, 0, 1] },
    transfer: { make: (id) => ['/branches/transfers', { sourceBranch: branchA, destinationBranch: branchB, items: line(id, 10) }], status: 201, count: [0, 0, 0, 0, 1, 1] },
    'new product': { make: () => ['/inventory', { company, productName: 'Form product', quantity: 5, purchasePricePerUnit: 10, salePricePerUnit: 20, unit: 'bottles', purchaseMode: 'credit' }], status: 201, count: [0, 0, 1, 0, 1, 0, 1] },
    'new customer': { make: () => ['/customers', { name: 'Form customer' }], status: 201, count: [0, 0, 0, 0, 0, 0, 0, 1] },
    price: { method: 'PUT', make: (id) => [`/inventory/${id}`, { salePricePerUnit: 1750 }], count: [0, 0, 0, 0] },
  });
  for (const [name, { make, status = 200, method = 'POST', count: want }] of Object.entries(forms)) {
    await t.test(name, async () => {
      // One after another. The second time also changes the amount, as an owner could do before pressing Save again.
      let [url, body] = await make(await addItem(`Form ${name}`, 10));
      const requestId = randomUUID();
      const first = await call(method, url, { ...body, requestId });
      assert.equal(first.status, status, first.message);
      assert.equal(first.alreadySaved, undefined);
      const after = await everything();
      const second = await call(method, url, { ...body, notes: 'changed', requestId });
      assert.deepEqual(second, { ...first, alreadySaved: true });
      assert.deepEqual(await everything(), after);

      // Five at the same moment
      [url, body] = await make(await addItem(`Form ${name} together`, 10));
      const count = async () => [await rows('sales'), await rows('purchases'), await rows('payables'), (await mongoose.connection.db.collection('cashbook').find().toArray()).flatMap((b) => b.entries).length,
        await rows('stocklogs'), await rows('stock_transfers'), await rows('inventories'), await rows('customers')];
      const before = await count();
      const together = { ...body, requestId: randomUUID() };
      const answers = await Promise.all([1, 2, 3, 4, 5].map(() => call(method, url, together)));
      const good = answers.filter((a) => a.status === status);
      assert.equal(good.filter((a) => !a.alreadySaved).length, 1, JSON.stringify(answers.map((a) => [a.status, a.message])));
      if (await hasTransactions()) assert.equal(good.length, 5);
      else assert.ok(answers.every((a) => a.status === status || a.status === 409));
      const added = (await count()).map((n, i) => n - before[i]);
      const expected = want || [name === 'sale' ? 1 : 0, name === 'purchase' ? 1 : 0, 0, 1];
      // The older forms move stock too, so there only the bills and the cash are compared
      assert.deepEqual(want ? added : added.slice(0, 4), want ? [...expected, 0, 0, 0, 0].slice(0, 8).map((n, i) => (name.endsWith('return') && i === 4 ? 1 : n)) : expected);
    });
  }
});

test('a new company and a new branch are never made twice', async () => {
  let n = 0;
  const forms = [['/companies', 'companies', () => ({ name: 'Form company' })], ['/branches', 'branches', () => { n += 1; return { name: `Form branch ${n}`, code: `FB${n}` }; }]];
  for (const [url, name, make] of forms) {
    const before = await rows(name);
    const body = { ...make(), requestId: randomUUID() };
    const first = await call('POST', url, body);
    assert.equal(first.status, 201, first.message);
    assert.deepEqual(await call('POST', url, body), { ...first, alreadySaved: true });
    assert.equal(await rows(name), before + 1);
    const together = { ...make(), requestId: randomUUID() };
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => call('POST', url, together)));
    assert.equal(answers.filter((a) => a.status === 201 && !a.alreadySaved).length, 1, JSON.stringify(answers));
    assert.equal(await rows(name), before + 2);
    // A refused form can be corrected and sent again with the same id
    const requestId = randomUUID();
    assert.equal((await call('POST', url, { requestId })).status, 400);
    assert.equal((await call('POST', url, { ...make(), requestId })).status, 201);
  }
  assert.equal((await call('POST', '/branches', { name: 'Form branch 1', code: 'OTHER', requestId: randomUUID() })).status, 409, 'the name is taken');
});

test('erasing a branch removes everything or nothing', async (t) => {
  if (!(await hasTransactions())) return t.skip(NEEDS_REPLICA_SET);
  const admin = mongoose.connection.db.admin();
  const branch = (await call('POST', '/branches', { name: 'Erase me', code: 'ERS' })).branch._id;
  const co = (await call('POST', '/companies', { name: 'Erase company' }, branch)).company._id;
  const customer = (await call('POST', '/customers', { name: 'Erase customer' }, branch)).customer._id;
  const id = (await call('POST', '/inventory', { company: co, productName: 'Erase item', quantity: 50, purchasePricePerUnit: 10, salePricePerUnit: 20, unit: 'bottles' }, branch)).item._id;
  assert.equal((await call('POST', '/sales', { customer, items: line(id), paymentMode: 'partial', paidAmount: 10 }, branch)).status, 201);
  assert.equal((await call('POST', '/purchases', { company: co, paymentMode: 'credit', items: [{ inventory: id, quantity: 5, purchasePrice: 10 }] }, branch)).status, 201);
  assert.equal((await call('POST', '/branches/transfers', { sourceBranch: branch, destinationBranch: branchA, items: line(id) }, branch)).status, 201);
  const before = await everything();
  const erase = () => call('DELETE', `/branches/${branch}/hard`, { name: 'Erase me' });
  for (let step = 0; step < 11; step++) { // 9 kinds of records, the transfers and the branch itself
    try {
      await admin.command({ configureFailPoint: 'failCommand', mode: { skip: step }, data: { failCommands: ['delete'], errorCode: 8 } });
    } catch { return t.skip('start mongod with --setParameter enableTestCommands=1 for this test'); }
    const result = await erase();
    await admin.command({ configureFailPoint: 'failCommand', mode: 'off' });
    assert.equal(result.status, 500, `step ${step} was refused`);
    assert.deepEqual(await everything(), before, `something changed although step ${step} failed`);
  }
  assert.equal((await erase()).status, 200);
  for (const name of ['inventories', 'companies', 'customers', 'sales', 'purchases', 'payables', 'stocklogs', 'cashbook']) assert.equal(await rows(name, { branchId: oid(branch) }), 0, name);
  assert.deepEqual([await rows('branches', { _id: oid(branch) }), await rows('stock_transfers', { sourceBranch: oid(branch) })], [0, 0]);
});

test('a refused form can be sent again with the same id, and a wrong id is refused', async () => {
  const id = await addItem('Refused form', 5);
  const requestId = randomUUID();
  assert.equal((await sell(line(id, 9), { requestId })).status, 400);
  assert.equal((await sell(line(id, 2), { requestId })).status, 201);
  assert.equal(await stock(id), 3);
  assert.equal((await call('POST', '/accounts/collect-payment', { requestId })).status, 409, 'an id that another form used');
  for (const bad of ['short', 5, { $ne: '' }, null, 'x'.repeat(65)]) assert.equal((await sell(line(id, 1), { requestId: bad })).status, 400);
  assert.equal(await stock(id), 3);
  assert.equal((await sell(line(id, 1))).status, 201);
  assert.equal((await sell(line(id, 1))).status, 201, 'without an id every request is a new bill');
  assert.equal(await stock(id), 1);
});

test('a direct request cannot change which branch is main or active', async () => {
  const made = (await call('POST', '/branches', { name: 'Sneaky', code: 'SNK', phone: '0300', isMain: true, isActive: false })).branch;
  assert.deepEqual([made.isMain, made.isActive, made.phone], [false, true, '0300']);
  const main = await call('PUT', `/branches/${branchA}`, { isMain: false, isActive: false, manager: 'Haider', $set: { isMain: false } });
  assert.deepEqual([main.status, main.branch.isMain, main.branch.isActive, main.branch.manager, main.branch.name], [200, true, true, 'Haider', 'Vehari']);
  const other = await call('PUT', `/branches/${made._id}`, { isMain: true, createdAt: '2000-01-01', address: 'Club Road' });
  assert.deepEqual([other.branch.isMain, other.branch.address, other.branch.createdAt], [false, 'Club Road', made.createdAt]);
  assert.equal(await rows('branches', { isMain: true }), 1);
});

test('loading and undoing the register changes everything or nothing', async (t) => {
  if (!(await hasTransactions())) return t.skip(NEEDS_REPLICA_SET);
  const run = (...args) => new Promise((resolve) => {
    const child = spawn('node', [path.join(__dirname, '../src/scripts/load-register.js'), '--yes', ...args], { env: { ...process.env, MONGODB_URI: DB } });
    child.on('exit', resolve);
  });
  const { db } = mongoose.connection;
  const refuse = (name, validator) => db.command({ collMod: name, validator });
  assert.equal(await run('--undo'), 0);
  // Undo: the old products come back first, then the register products are hidden. Only the second step fails.
  assert.equal(await run(), 0);
  const loaded = await everything();
  await refuse('inventories', { hiddenByUndo: { $ne: true } });
  assert.equal(await run('--undo'), 1);
  await refuse('inventories', {});
  assert.deepEqual(await everything(), loaded, 'a failed undo changes nothing');
  assert.equal(await run('--undo'), 0);

  // Load with the button: a new branch company, new products, the hidden ones shown, the old ones hidden, their alerts closed
  const low = await addItem('Low before register', 1, { lowStockThreshold: 10 });
  await db.collection('inventories').deleteMany({ registerKey: { $gt: '' } });
  await db.collection('companies').deleteMany({ name: 'Company not set' });
  const before = await everything();
  const { old } = await call('GET', '/inventory/register');
  for (const [name, validator] of [['companies', { blocked: true }], ['inventories', { registerKey: { $in: [null, ''] } }], ['inventories', { hiddenByRegister: { $ne: true } }], ['notifications', { isDismissed: { $ne: true } }]]) {
    await refuse(name, validator);
    const result = await call('POST', '/inventory/register', { remove: old.length });
    await refuse(name, {});
    assert.ok(result.status >= 400, `${name} was refused`);
    assert.deepEqual(await everything(), before, `load: something changed although ${name} failed`);
  }
  assert.equal((await call('POST', '/inventory/register', { remove: old.length })).status, 200);
  assert.equal(await rows('notifications', { reference: oid(low), isDismissed: false }), 0);
  assert.equal(await run('--undo'), 0);
  assert.equal(await stock(low), 1);
});

test('Money to Receive only reads', async () => {
  const id = await addItem('Receivable item');
  const customer = await addCustomer('Receivable customer');
  await sell(line(id, 2), { customer, paymentMode: 'credit' });
  await mongoose.connection.db.collection('customers').updateOne({ _id: oid(customer) }, { $set: { outstandingBalance: 5 } });
  const before = await everything();
  const { customers } = await call('GET', '/accounts/receivables');
  assert.equal(customers.find((c) => c._id === customer).outstandingBalance, 3000, 'the list still shows what the bills say');
  assert.deepEqual(await everything(), before);
});

// ── AI Help: the list of questions. A fake AI service answers, so no Gemini key and no Python is needed. ──
const eventually = async (check) => {
  for (let i = 0; ; i++) {
    try { return await check(); } catch (error) { if (i > 40) throw error; }
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
};
const chats = (query = '') => call('GET', `/predict/chats?${query}`);

test('every question and answer is saved, and the answer never depends on it', async () => {
  let reply = null; const asked = [];
  const ai = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { asked.push(JSON.parse(body)); res.writeHead(reply ? 200 : 500, { 'content-type': 'application/json' }); res.end(JSON.stringify(reply || { detail: 'secret reason' })); });
  });
  await new Promise((resolve) => { ai.listen(PORT + 1, '127.0.0.1', resolve); });
  const { db } = mongoose.connection;
  const say = (message, extra = {}) => call('POST', '/predict/agent-chat', { message, chatId: 'chat-one', ...extra });
  try {
    const product = await addItem('Polo');
    const cardId = randomUUID().replace(/-/g, '');
    reply = {
      success: true, reply: 'کپاس: سفید مکھی۔', lang: 'ur', mode: 'smart', learned: null, chips: [{ label: '5 کلہ', send: '5 کلہ' }],
      cards: [{ type: 'treatment', crop: 'کپاس', problem: 'سفید مکھی', medicine: { name: 'Polo' } }],
      actions: [{ id: cardId, title: 'Naya bill', payload: {} }], state: { crop: 'Cotton', problem: 'Whitefly', waiting: 'area' }, log: { answered: true, photo: '' },
    };
    const urdu = await say('کپاس پر سفید مکھی ہے');
    assert.equal(urdu.reply, reply.reply);
    assert.equal(urdu.log, undefined, 'the screen does not get the log');
    const row = await eventually(async () => { const { chats: [first] } = await chats(); assert.equal(first._id, urdu.turnId); return first; });
    assert.deepEqual([row.question, row.lang, row.crop, row.problem, row.medicine, row.askedBack, row.chatId, row.photo, row.answered, row.error, row.wrong],
      ['کپاس پر سفید مکھی ہے', 'ur', 'Cotton', 'Whitefly', 'Polo', 'area: 5 کلہ', 'chat-one', false, true, '', false]);
    assert.ok(row.seconds >= 0 && row.branchId === branchA);

    // A photo is never saved, only what the photo model said
    const image = `data:image/jpeg;base64,${'A'.repeat(5000)}`;
    reply = { ...reply, reply: 'Yeh fasal ki photo nahi hai.', lang: 'roman', cards: [], actions: [], chips: [], state: {}, log: { answered: true, photo: 'Gemini: not_plant 90%. Result: not_plant' } };
    const photo = await say('', { imageBase64: image });
    assert.equal(asked.at(-1).image_base64, image);
    await eventually(async () => assert.equal(await rows('ai_chats', { _id: oid(photo.turnId) }), 1));
    const saved = await db.collection('ai_chats').findOne({ _id: oid(photo.turnId) });
    assert.deepEqual([saved.photo, saved.photoSaid, saved.crop, saved.question], [true, 'Gemini: not_plant 90%. Result: not_plant', '', '']);
    assert.ok(!JSON.stringify(saved).includes('AAAA'));

    // An older crop in the memory of the chat does not belong to a question about sales
    reply = { ...reply, reply: 'Aaj ki dukan:', state: { crop: 'Cotton', problem: 'Whitefly', waiting: 'problem' }, cards: [{ type: 'summary' }], log: undefined };
    const sale = await say('=1+1 Aaj ki "sale", kitni?');
    // Not understood, and an error of the AI service
    reply = { ...reply, reply: 'I did not understand that.', lang: 'en', cards: [], log: { answered: false, photo: '' } };
    await say('qwrt');
    await say('', { bill: { product, quantity: 2 } });
    reply = null;
    const failed = await say('Which medicine for cotton?');
    assert.equal(failed.status, 502);
    assert.ok(!failed.message.includes('secret'));
    await eventually(async () => assert.equal((await chats()).total, 6));
    assert.equal((await chats()).chats.find((c) => c._id === sale.turnId).crop, '');
    assert.ok((await chats()).chats.some((c) => c.question === '2 Polo: bill'));

    // "Ghalat hai" and Confirm
    assert.equal((await call('POST', '/predict/wrong', { question: 'q', answer: 'a', turnId: urdu.turnId })).status, 201);
    assert.equal((await call('POST', '/predict/wrong', { question: 'q', answer: 'a', turnId: { $ne: '' } })).status, 201);
    assert.equal((await sell(line(product, 999), { requestId: cardId, aiTurn: urdu.turnId })).status, 400);
    assert.equal((await chats('filter=wrong')).chats[0].cards[0].confirmed, false, 'a refused bill is not confirmed');
    assert.equal((await sell(line(product, 1), { requestId: cardId, aiTurn: urdu.turnId })).status, 201);
    await eventually(async () => assert.deepEqual((await chats('filter=wrong')).chats.map((c) => [c._id, c.cards[0].confirmed]), [[urdu.turnId, true]]));
    assert.deepEqual((await chats('filter=error')).chats.map((c) => [c.question, c.answered]), [['Which medicine for cotton?', false]]);
    assert.deepEqual((await chats('filter=noanswer')).chats.map((c) => c.question).sort(), ['2 Polo: bill', 'qwrt']);
    assert.equal((await chats(`search=${encodeURIComponent('سفید')}`)).total, 1);
    assert.equal((await chats('search=whitefly')).total, 1);
    assert.equal((await chats('search=.*')).total, 0, 'signs are only text');
    assert.equal((await call('GET', '/predict/chats', undefined, branchB)).total, 0);

    // The file for Excel
    const res = await fetch(`${API}/predict/chats/file`, { headers: { authorization: `Bearer ${token}`, 'x-branch-id': branchA } });
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = bytes.toString('utf8');
    assert.equal(csv.trim().split('\r\n').length, 7);
    assert.ok(csv.includes('"کپاس پر سفید مکھی ہے"') && csv.includes('"\'=1+1 Aaj ki ""sale"", kitni?"') && csv.includes('"Naya bill"'));
    assert.equal((await fetch(`${API}/predict/chats/file`)).status, 401);

    // The row cannot be saved: the owner still gets the answer
    reply = { success: true, reply: 'Ji', lang: 'roman', cards: [], actions: [], chips: [], state: {} };
    await block('ai_chats', true);
    const anyway = await say('salam');
    await new Promise((resolve) => { setTimeout(resolve, 500); }); // the row is saved after the answer
    await block('ai_chats', false);
    assert.deepEqual([anyway.status, anyway.reply], [200, 'Ji']);
    assert.equal((await chats()).total, 6);

    const ttl = (await db.collection('ai_chats').indexes()).find((i) => i.expireAfterSeconds);
    assert.deepEqual([ttl.key, ttl.expireAfterSeconds], [{ createdAt: 1 }, 31536000]);
  } finally {
    ai.close();
  }
});

test('the list knows the result of each turn, the unknown word, and Haan or Nahi', async () => {
  let reply = null;
  let sent = null;
  const ai = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => { sent = JSON.parse(body); res.writeHead(reply ? 200 : 500, { 'content-type': 'application/json' }); res.end(JSON.stringify(reply || {})); });
  });
  await new Promise((resolve) => { ai.listen(PORT + 1, '127.0.0.1', resolve); });
  const { db } = mongoose.connection;
  const branch = (await call('POST', '/branches', { name: 'Result branch', code: 'RES' })).branch._id;
  const base = { success: true, reply: 'Same words?', lang: 'roman', cards: [], actions: [], chips: [], state: {} };
  const say = async (message, log, extra = {}, state = {}) => {
    reply = log === null ? null : { ...base, ...extra, log };
    const answer = await call('POST', '/predict/agent-chat', { message, state }, branch);
    await eventually(async () => assert.equal(await rows('ai_chats', { question: message, branchId: oid(branch) }), 1));
    return answer;
  };
  const one = (question) => db.collection('ai_chats').findOne({ question, branchId: oid(branch) });
  const list = async (query = '') => (await call('GET', `/predict/chats?${query}`, undefined, branch)).chats;
  const guess = { state: { waiting: 'confirm', pending: { crop: 'Maize', problem: 'Fall Armyworm' } }, cards: [{ type: 'check', word: 'zurgoo' }], chips: [{ label: 'Haan' }, { label: 'Nahi' }] };
  try {
    await say('a answered', { result: 'answered', answered: true, version: '3.1.0-abc1234' });
    await say('b asked', { result: 'asked', answered: true });
    await say('c refused', { result: 'refused', answered: false });
    await say('d no answer', { result: 'no_answer', answered: false, word: 'jhooti' });
    await say('e error', null);
    const first = await say('f guessed', { result: 'guessed', answered: true, word: 'zurgoo' }, guess);
    const second = await say('g guessed', { result: 'guessed', answered: true, word: 'زرگو' }, guess);
    await say('h guessed', { result: 'guessed', answered: true, word: 'tokka' }, guess);
    assert.equal(first.state.guess, first.turnId);
    assert.deepEqual([(await one('f guessed')).word, (await one('f guessed')).guessRight, (await one('f guessed')).problem], ['zurgoo', null, 'Fall Armyworm']);
    // The next message settles it. A second tap on the old card changes nothing.
    await say('Haan', { result: 'answered', answered: true, settled: 'yes' }, {}, first.state);
    assert.equal(sent.state.guess, first.turnId);
    await eventually(async () => assert.equal((await one('f guessed')).guessRight, true));
    await say('Nahi', { result: 'asked', answered: true, settled: 'no' }, {}, second.state);
    await eventually(async () => assert.equal((await one('g guessed')).guessRight, false));
    await say('Nahi again', { result: 'asked', answered: true, settled: 'no' }, {}, first.state);
    await say('Nahi bad', { result: 'asked', answered: true, settled: 'no' }, {}, { guess: { $ne: null } });
    await new Promise((resolve) => { setTimeout(resolve, 200); });
    assert.deepEqual([(await one('f guessed')).guessRight, (await one('h guessed')).guessRight], [true, null]);

    // Rows from before this version, and an AI service that is not updated yet
    await db.collection('ai_chats').insertMany([
      { question: 'old good', reply: 'x', answered: true, error: '' }, { question: 'old no answer', reply: 'x', answered: false, error: '' }, { question: 'old error', reply: '', answered: false, error: 'broken' },
    ].map((r, i) => ({ ...r, branchId: oid(branch), createdAt: new Date(Date.now() - 1000 * (i + 60)), chatId: '', lang: '', photo: false, photoSaid: '', crop: '', problem: '', medicine: '', askedBack: '', seconds: 1, wrong: false, cards: [] })));
    await say('older service', { answered: false, photo: '', word: 'zurgoo' });
    assert.deepEqual([(await one('older service')).result, (await one('older service')).word], ['no_answer', 'zurgoo']);

    const names = async (query) => (await list(query)).map((c) => c.question).sort();
    assert.deepEqual(await names('filter=guessed'), ['f guessed', 'g guessed', 'h guessed']);
    assert.deepEqual(await names('filter=noanswer'), ['c refused', 'd no answer', 'old no answer', 'older service']);
    assert.deepEqual(await names('filter=error'), ['e error', 'old error']);
    assert.equal((await list()).length, 16);
    assert.deepEqual(await names('search=jhooti'), ['d no answer']);

    const res = await fetch(`${API}/predict/chats/file`, { headers: { authorization: `Bearer ${token}`, 'x-branch-id': branch } });
    const [head, ...body] = (await res.text()).trim().split('\r\n').map((l) => l.replace(/^\uFEFF/, '').slice(1, -1).split(/","|",|,"/));
    const table = Object.fromEntries(body.map((cells) => [cells[head.indexOf('Question')], ['Result', 'Unknown word', 'Guess was right', 'AI version'].map((name) => cells[cells.length - head.length + head.indexOf(name)])]));
    assert.deepEqual([table['a answered'], table['b asked'], table['c refused'], table['d no answer'], table['e error'], table['f guessed'], table['g guessed'], table['h guessed']],
      [['answered', '', '', '3.1.0-abc1234'], ['asked', '', '', ''], ['refused', '', '', ''], ['no_answer', 'jhooti', '', ''], ['error', '', '', ''], ['guessed', 'zurgoo', 'yes', ''], ['guessed', 'زرگو', 'no', ''], ['guessed', 'tokka', '', '']]);
    assert.deepEqual([table['old good'][0], table['old no answer'][0], table['old error'][0]], ['', 'no_answer', 'error']);
  } finally {
    ai.close();
  }
});

test('text that looks like a formula is never run by Excel', async () => {
  const { csv } = require('../src/services/aichat.service');
  const AiChat = require('../src/models/AiChat');
  const starts = ['=1', '+1', '-1', '@x', ' =1', '\t=1', '\n=1', '\u200e=1', '＝1'];
  const branchId = new mongoose.Types.ObjectId();
  await AiChat.create(starts.map((question) => ({ question: `${question},"`, reply: 'a\nb', branchId })));
  let file = '';
  for await (const part of csv({ branchId })) file += part;
  const lines = file.trim().split('\r\n').slice(1);
  assert.equal(lines.length, starts.length, 'a new line inside a question stays in its cell');
  for (const l of lines) assert.match(l, /^"[^"]*","[^"]*","","'[^"]*,""","a b"/);
});
