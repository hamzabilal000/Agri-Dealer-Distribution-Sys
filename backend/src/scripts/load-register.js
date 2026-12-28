// Puts the products from the shop's own register in place of the sample products.
//   node src/scripts/load-register.js          shows what would change, then asks
//   node src/scripts/load-register.js --undo   brings the old products back
// Nothing is erased: old products are only hidden, so old bills and stock history keep working.
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const readline = require('node:readline/promises');
const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const Company = require('../models/Company');
const Branch = require('../models/Branch');
const Notification = require('../models/Notification');
const { checkTransactions, saveAll } = require('../utils/transaction');
// In the order of the register, so the list on the screen can be checked against the book
const products = require('../data/register-products.json').sort((a, b) => (a.page || 9999) - (b.page || 9999));

const NO_COMPANY = 'Company not set';
const REGISTER = { registerKey: { $gt: '' } };

// The branches that show products now. A new shop with none gets them in its main branch.
async function branchesToFill() {
  const used = await Inventory.distinct('branchId', { isActive: true });
  if (used.length) return used;
  const main = (await Branch.findOne({ isActive: true, isMain: true })) || (await Branch.findOne({ isActive: true }).sort({ createdAt: 1 }));
  return [main?._id || null];
}

async function plan() {
  // Already loaded: only add what is missing. Whatever was added since then is real.
  if (await Inventory.exists({ ...REGISTER, isActive: true })) return { old: [], branches: await Inventory.distinct('branchId', { ...REGISTER, isActive: true }), loaded: true };
  const old = await Inventory.find({ isActive: true, registerKey: { $in: [null, ''] } }).select('productName quantity').sort({ productName: 1 }).lean();
  return { old, branches: await branchesToFill() };
}

// load and undo change many records, so run them inside saveAll
async function load() {
  const { old, branches } = await plan();
  let added = 0;
  // New products first: without transactions, the shop still has its old list if the connection drops half way
  for (const branchId of branches) {
    let company = await Company.findOne({ name: NO_COMPANY, branchId, isActive: true });
    if (!company) company = await Company.create({ name: NO_COMPANY, branchId, notes: 'Products from the register. Edit each product to choose its real company.' });
    const have = new Set(await Inventory.distinct('registerKey', { branchId, ...REGISTER }));
    const now = Date.now();
    const rows = products.filter((p) => !have.has(p.key)).map((p, n) => ({
      createdAt: new Date(now - n), // the list shows the newest first
      registerKey: p.key, checkName: Boolean(p.check), branchId, company: company._id, companyName: company.name,
      productName: `${p.name} (${p.urdu})`, activeIngredient: p.chemical || '', chemicalType: p.chemical || '',
      purchasePricePerUnit: 0, salePricePerUnit: 0, quantity: 0,
      notes: [p.page ? `Register page ${p.page}` : 'Register index', p.note].filter(Boolean).join('. '),
    }));
    if (rows.length) await Inventory.insertMany(rows);
    added += rows.length;
  }
  // After an undo the register products are hidden, so show them again
  await Inventory.updateMany({ ...REGISTER, hiddenByUndo: true }, { $set: { isActive: true, hiddenByUndo: false } });
  const ids = old.map((o) => o._id);
  await Inventory.updateMany({ _id: { $in: ids } }, { $set: { isActive: false, hiddenByRegister: true } });
  await Notification.updateMany({ reference: { $in: ids }, type: { $in: ['low_stock', 'expiry'] }, isDismissed: false }, { $set: { isDismissed: true } });
  return { added, hidden: ids.length };
}

async function undo() {
  const back = await Inventory.updateMany({ hiddenByRegister: true }, { $set: { isActive: true, hiddenByRegister: false } });
  const hidden = await Inventory.updateMany({ ...REGISTER, isActive: true }, { $set: { isActive: false, hiddenByUndo: true } });
  return { back: back.modifiedCount, hidden: hidden.modifiedCount };
}

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/GreenVault_75k';
  await mongoose.connect(uri);
  await checkTransactions();
  console.log(`\nDatabase: ${mongoose.connection.name} @ ${mongoose.connection.host}\n`);
  const ask = async (text) => {
    if (process.argv.includes('--yes')) return true;
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`${text}\nType YES and press Enter (anything else stops): `);
    rl.close();
    return answer.trim().toUpperCase() === 'YES';
  };

  if (process.argv.includes('--undo')) {
    if (!(await ask('This brings the old products back and hides the register products.'))) return console.log('Stopped. Nothing changed.');
    const done = await saveAll(undo);
    return console.log(`\nDone. ${done.back} old products are back, ${done.hidden} register products are hidden.`);
  }

  const { old, branches, loaded } = await plan();
  if (loaded) console.log('Your register products are already loaded. Only missing ones will be added.\n');
  const names = await Branch.find({ _id: { $in: branches.filter(Boolean) } }).distinct('name');
  console.log(`${old.length} products will be HIDDEN (not erased):`);
  old.slice(0, 60).forEach((o) => console.log(`  - ${o.productName}  (stock ${o.quantity})`));
  if (old.length > 60) console.log(`  ... and ${old.length - 60} more`);
  console.log(`\n${products.length} products from your register will be shown instead, with stock 0 and price 0.`);
  console.log(`Branch: ${names.join(', ') || 'no branch'}\nCompanies, customers and old bills stay as they are.\n`);
  if (!(await ask('If a product in the list above is REAL, stop here and tell Claude.'))) return console.log('Stopped. Nothing changed.');
  const done = await saveAll(load);
  console.log(`\nDone. ${done.added} added, ${done.hidden} hidden. To go back, run undo-register-products.bat`);
}

if (require.main === module) {
  main().catch((e) => { console.error('\nIt did not work:', e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}
module.exports = { load, undo, plan, total: products.length };
