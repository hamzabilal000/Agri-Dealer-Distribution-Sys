const Inventory = require('../models/Inventory');
const { httpError } = require('../utils/httpError');

// What a return does to a bill, the udhaar, the money and the stock. The box shows these numbers before saving
// and the save uses the same ones, so both must call saleReturn or purchaseReturn and never count by themselves.

const money = (n) => Math.round(n * 100) / 100;
const count = (n) => Math.round(n * 1e6) / 1e6; // 0.3 - 0.1 is 0.19999999999999998 for a computer
const rs = (n) => `₨${n.toLocaleString()}`;
const canReturn = (line) => count(line.quantity - (line.returnedQuantity || 0));

// A line of the bill. The same product can be on two lines with two prices, so the screen sends the id of the line.
function findLine(lines, ask) {
  if (ask?.line) return lines.find((l) => String(l._id) === String(ask.line));
  const same = lines.filter((l) => String(l.inventory) === String(ask?.inventory));
  return same.find((l) => canReturn(l) > 0) || same[0];
}

// Marks the quantities as returned and gives the value of each line.
// share: the part of the price that was really charged, after the discount on the whole bill.
// left: what is still left of the bill, so all returns together are never more than the bill.
function takeBack(bill, asked, { price, share, left }) {
  if (!Array.isArray(asked) || !asked.length) throw httpError(400, 'Return items required.');
  const taken = asked.map((ask) => {
    const line = findLine(bill.items, ask);
    if (!line) throw httpError(400, 'Item is not on this bill.');
    const quantity = count(Number(ask.quantity));
    const most = canReturn(line);
    if (!(quantity > 0) || quantity > most) throw httpError(400, `You can return up to ${most} of ${line.productName}.`);
    line.returnedQuantity = count(line.returnedQuantity + quantity);
    return { inventory: line.inventory, productName: line.productName, unit: line.unit, quantity, price: price(line), value: money(quantity * price(line) * share) };
  });
  const sum = money(taken.reduce((s, t) => s + t.value, 0));
  const everything = bill.items.every((line) => canReturn(line) === 0);
  // 3 x 33.33 is 99.99: the last return also gets the paisa that is left
  const value = everything ? left : Math.min(sum, left);
  const biggest = taken.reduce((a, b) => (b.value > a.value ? b : a));
  biggest.value = money(biggest.value + value - sum);
  return { taken, value };
}

// Money goes back the way it came: first the cash that was paid on this bill, then the bank money
function splitRefund(refund, payments, billMode) {
  const paidBy = (mode) => Math.max(0, money((payments || []).reduce((s, p) => s + (p.mode === mode ? p.amount : 0), 0)));
  const cash = Math.min(refund, paidBy('cash'));
  const bank = Math.min(money(refund - cash), paidBy('bank_transfer'));
  const other = money(refund - cash - bank); // only a bill without a list of payments
  return billMode === 'bank_transfer' ? { cash, bank: money(bank + other) } : { cash: money(cash + other), bank };
}

function giveBack(bill, refund, note) {
  const split = splitRefund(refund, bill.payments, bill.paymentMode);
  bill.paidAmount = money(bill.paidAmount - refund);
  for (const [mode, amount] of [['cash', split.cash], ['bank_transfer', split.bank]]) {
    if (amount > 0) bill.payments.push({ amount: -amount, mode, date: new Date(), notes: note });
  }
  return split;
}

// direction 1: goods come back to the shop. -1: goods leave the shop.
async function stockChange(taken, direction) {
  const total = new Map();
  for (const t of taken) total.set(String(t.inventory), count((total.get(String(t.inventory)) || 0) + t.quantity));
  const rows = [];
  for (const [id, quantity] of total) {
    const item = await Inventory.findById(id).select('productName unit quantity').lean();
    if (!item) throw httpError(404, 'Product not found.');
    const to = count(item.quantity + direction * quantity);
    if (to < 0) throw httpError(400, `Insufficient stock for ${item.productName}. Available: ${count(item.quantity)}`);
    // The last 0.2 kg may be stored as 0.19999999999999998
    rows.push({ inventoryId: item._id, name: item.productName, unit: item.unit, quantity, from: count(item.quantity), to, change: to === 0 ? -item.quantity : direction * quantity });
  }
  return rows;
}

const effect = ({ value, owedBefore, owedAfter, split, stock }) => ({
  value, owesLess: money(owedBefore - owedAfter), owedAfter, cash: split.cash, bank: split.bank,
  stock: stock.map(({ name, unit, quantity, from, to }) => ({ name, unit, quantity, from, to })),
});

const nextReturn = (number, bill) => `${number}-R${String(bill.returns.length + 1).padStart(2, '0')}`;

// Changes `sale` in memory only. The caller saves it, or throws it away after showing the numbers.
async function saleReturn(sale, { items, reason }) {
  const share = sale.subtotal > 0 ? (sale.subtotal - sale.discountAmount) / sale.subtotal : 1;
  const owedBefore = Math.max(0, money(sale.totalAmount - sale.paidAmount));
  const { taken, value } = takeBack(sale, items, { price: (l) => l.salePricePerUnit - l.discountPerUnit, share, left: sale.totalAmount });
  const stock = await stockChange(taken, 1);
  const number = nextReturn(sale.invoiceNumber, sale);
  sale.returns.push({
    returnNumber: number, totalReturnAmount: value, reason: reason || '', returnedAt: new Date(),
    items: taken.map((t) => ({ inventory: t.inventory, productName: t.productName, quantity: t.quantity, salePricePerUnit: t.price, lineTotal: t.value })),
  });
  // The return first lowers what the customer owes. Anything more is money given back.
  sale.totalAmount = money(sale.totalAmount - value);
  const split = giveBack(sale, money(Math.max(0, sale.paidAmount - sale.totalAmount)), `Refund ${number}`);
  const { totalAmount: total, paidAmount: paid } = sale;
  sale.status = total <= 0 ? 'returned' : paid >= total ? 'paid' : paid > 0 ? 'partial' : 'credit';
  return { number, stock, effect: effect({ value, owedBefore, owedAfter: Math.max(0, money(total - paid)), split, stock }) };
}

async function purchaseReturn(purchase, { items, reason }) {
  const { totalAmount, discountAmount } = purchase;
  const share = totalAmount > 0 ? (totalAmount - discountAmount) / totalAmount : 1;
  const left = money(totalAmount - discountAmount - purchase.returns.reduce((s, r) => s + r.totalReturnAmount, 0));
  const owedBefore = purchase.remainingAmount;
  const { taken, value } = takeBack(purchase, items, { price: (l) => l.purchasePrice, share, left });
  const stock = await stockChange(taken, -1);
  const number = nextReturn(purchase.purchaseNumber, purchase);
  purchase.returns.push({
    returnNumber: number, totalReturnAmount: value, reason: reason || '', adjustedFromPayable: Boolean(purchase.payable), returnedAt: new Date(),
    items: taken.map((t) => ({ inventory: t.inventory, productName: t.productName, quantity: t.quantity, purchasePrice: t.price, totalPrice: t.value })),
  });
  const net = money(left - value);
  const split = giveBack(purchase, money(Math.max(0, purchase.paidAmount - net)), `Refund ${number}`);
  const paid = purchase.paidAmount;
  purchase.status = net <= 0 ? 'returned' : paid >= net ? 'paid' : paid > 0 ? 'partial' : 'pending';
  return { number, net, stock, effect: effect({ value, owedBefore, owedAfter: purchase.remainingAmount, split, stock }) };
}

// The owner agreed to the numbers in the box. If the bill was changed since then, he has to see the new ones first.
function sameAsShown(shown, now) {
  if (!shown) return;
  if (['value', 'owesLess', 'cash', 'bank'].some((key) => Number(shown[key]) !== now[key])) {
    throw httpError(409, `This bill was changed just now, so nothing was saved. The return is now worth ${rs(now.value)}. Please check the numbers again.`);
  }
}

// Saves the bill only if nobody else added a return since it was read. A transaction checks this by itself,
// a normal MongoDB does not.
async function saveBill(bill) {
  bill.$where = { [`returns.${bill.returns.length - 1}`]: { $exists: false } };
  try {
    await bill.save();
  } catch (error) {
    if (['DocumentNotFoundError', 'VersionError'].includes(error.name)) throw httpError(409, 'Someone else changed this bill at the same moment. Nothing was saved. Please check the numbers again.');
    throw error;
  } finally { bill.$where = undefined; }
}

module.exports = { purchaseReturn, saleReturn, sameAsShown, saveBill };
