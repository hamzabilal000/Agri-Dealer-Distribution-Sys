const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Inventory = require('../models/Inventory');
const Notification = require('../models/Notification');
const DeletedRecord = require('../models/DeletedRecord');
const { postCash } = require('../services/cashbook.service');
const { moveStockAll, isExpired } = require('../services/stock.service');
const { refreshCustomer } = require('../services/customer.service');
const { nextNumber } = require('../utils/numbering');
const { httpError, sendError } = require('../utils/httpError');
const { escapeRegex } = require('../utils/text');
const { dayRange } = require('../utils/dates');
const { currentTransaction, saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

const MODES = ['cash', 'credit', 'partial', 'bank_transfer'];
const round = (n) => Math.round(n * 100) / 100;
const branchFilter = (req) => (req.branchId ? { branchId: { $in: [req.branchId, null] } } : {});
const payMode = (paymentMode) => (paymentMode === 'bank_transfer' ? 'bank_transfer' : 'cash');
const cashIn = (payments) => (payments || []).reduce((s, p) => s + (p.mode === 'cash' ? p.amount : 0), 0);
// Real cash still held for a bill
const cashHeld = (sale) => Math.min(cashIn(sale.payments), sale.paidAmount);

const findSale = async (req) => {
  const sale = await Sale.findOne({ _id: req.params.id, ...branchFilter(req) });
  if (!sale) throw httpError(404, 'Sale not found.');
  return sale;
};

const statusFor = (total, paid) => (paid >= total ? 'paid' : paid > 0 ? 'partial' : 'credit');

// Checks every line before anything is saved. `held` is stock this same bill already holds (when editing).
async function buildItems(req, items, held = new Map()) {
  if (!Array.isArray(items) || !items.length) throw httpError(400, 'At least one item required.');
  const needed = new Map();
  const lines = [];
  for (const it of items) {
    const inv = await Inventory.findOne({ _id: it.inventory, ...branchFilter(req) });
    if (!inv) throw httpError(404, 'Product not found in this branch.');
    const key = inv._id.toString();
    const quantity = Number(it.quantity);
    if (!(quantity > 0)) throw httpError(400, `Enter a valid quantity for ${inv.productName}.`);
    if (isExpired(inv) && !held.has(key)) {
      throw httpError(400, `${inv.productName} expired on ${inv.expiryDate.toISOString().split('T')[0]}. It cannot be sold.`);
    }
    const price = it.salePricePerUnit === undefined || it.salePricePerUnit === '' ? inv.salePricePerUnit : Number(it.salePricePerUnit);
    const disc = Number(it.discountPerUnit) || 0;
    if (price === 0 && !inv.salePricePerUnit) throw httpError(400, `Set the sale price of ${inv.productName} first.`);
    if (!(price >= 0)) throw httpError(400, `Enter a valid price for ${inv.productName}.`);
    if (disc < 0 || disc > price) throw httpError(400, `Discount is more than the price of ${inv.productName}.`);

    needed.set(key, (needed.get(key) || 0) + quantity);
    const available = inv.quantity + (held.get(key) || 0);
    if (needed.get(key) > available) throw httpError(400, `Insufficient stock for ${inv.productName}. Available: ${available}`);

    lines.push({
      inventory: inv._id, productName: inv.productName, packagingSize: inv.packagingSize || '', quantity, unit: inv.unit,
      salePricePerUnit: price, discountPerUnit: disc, lineTotal: round(quantity * (price - disc)), costPricePerUnit: inv.purchasePricePerUnit || 0,
    });
  }
  return { lines, needed };
}

function buildTotals(lines, discountAmount) {
  const subtotal = round(lines.reduce((s, l) => s + l.lineTotal, 0));
  const discount = Number(discountAmount) || 0;
  if (discount < 0 || discount > subtotal) throw httpError(400, 'Discount cannot be more than the bill.');
  return { subtotal, discount, total: round(subtotal - discount) };
}

// ── CREATE SALE ──
exports.createSale = async (req, res) => {
  try {
    const { customer, customerName, customerPhone, items, discountAmount, paymentMode = 'cash', paidAmount, bankReference, notes, saleDate, saveCustomerRecord } = req.body;
    if (!MODES.includes(paymentMode)) throw httpError(400, 'Invalid payment mode.');

    const check = async () => {
      let custDoc = null;
      if (customer) {
        custDoc = await Customer.findOne({ _id: customer, ...branchFilter(req) });
        if (!custDoc) throw httpError(404, 'Customer not found.');
      }
      const { lines, needed } = await buildItems(req, items);
      const totals = buildTotals(lines, discountAmount);

      let paid = totals.total;
      if (paymentMode === 'credit') paid = 0;
      if (paymentMode === 'partial') {
        paid = Number(paidAmount) || 0;
        if (paid < 0 || paid > totals.total) throw httpError(400, 'Paid amount must be between 0 and the bill total.');
      }
      return { custDoc, lines, needed, ...totals, paid };
    };

    await check(); // a refused bill does not use up an invoice number
    const invoiceNumber = await nextNumber({ model: 'Sale', field: 'invoiceNumber', prefix: 'INV' });

    const answer = await saveAll(async () => {
      const { custDoc, lines, needed, subtotal, discount, total, paid } = await check();
      const custName = custDoc?.name || (customerName || '').trim() || 'Walk-in Customer';
      const moves = [...needed].map(([id, qty]) => ({ inventoryId: id, change: -qty, reason: `Sale ${invoiceNumber}`, branchId: req.branchId, user: req.user?.username, alert: true }));
      await moveStockAll(moves);

      let sale;
      try {
        sale = await Sale.create({
          invoiceNumber, customer: custDoc?._id || null, customerName: custName, customerPhone: customerPhone || custDoc?.phone || '',
          items: lines, subtotal, discountAmount: discount, totalAmount: total, paidAmount: paid, paymentMode,
          bankReference: bankReference || '', status: statusFor(total, paid),
          payments: paid > 0 ? [{ amount: paid, mode: payMode(paymentMode), reference: bankReference || '', date: new Date() }] : [],
          notes: notes || '', saleDate: saleDate ? new Date(saleDate) : new Date(), saveCustomerRecord: saveCustomerRecord || false,
          branchId: req.branchId || null,
        });
      } catch (error) {
        if (currentTransaction()) throw error; // the transaction puts the stock back
        await moveStockAll(moves.map((m) => ({ ...m, change: -m.change, alert: false, reason: `Undo: ${m.reason}` })));
        throw error;
      }

      await refreshCustomer(custDoc?._id);
      const unpaid = total - paid;
      if (custDoc && unpaid > 0) {
        await Notification.create({ type: 'payment_due', category: 'payment_alert', title: 'Credit Sale Alert', message: `${custName} owes ₨${unpaid.toLocaleString()} from sale ${invoiceNumber}`, reference: sale._id, referenceModel: 'Sale', branchId: req.branchId || null });
      }
      await postCash({ type: 'sale', description: `Sale ${invoiceNumber} - ${custName}`, amount: cashIn(sale.payments), reference: invoiceNumber, referenceModel: 'Sale', referenceId: sale._id, branchId: req.branchId });
      return { success: true, message: 'Sale created.', sale };
    }, { cash: req.branchId || null, once: req.form, status: 201 });

    res.status(201).json(answer);
  } catch (e) { await sendErrorOnce(req, res, e); }
};

// ── GET SALES ──
exports.getSales = async (req, res) => {
  try {
    const { customer, status, search, startDate, endDate, page = 1, limit = 500 } = req.query;
    const f = {};
    if (req.branchId) f.branchId = req.branchId;
    if (customer) f.customer = customer;
    if (status) f.status = status;
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      f.$or = [{ invoiceNumber: rx }, { customerName: rx }, { customerPhone: rx }];
    }
    const range = dayRange(startDate, endDate);
    if (range) f.saleDate = range;
    const total = await Sale.countDocuments(f);
    const sales = await Sale.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit)).lean();
    res.json({ success: true, sales, total });
  } catch (e) { sendError(res, e); }
};

exports.getSale = async (req, res) => {
  try {
    res.json({ success: true, sale: await findSale(req) });
  } catch (e) { sendError(res, e); }
};

// ── RECORD PAYMENT ──
exports.recordPayment = async (req, res) => {
  try {
    const { amount, mode = 'cash', reference, notes } = req.body;
    if (!(Number(amount) > 0)) throw httpError(400, 'Valid amount required.');
    const answer = await saveAll(async () => {
      const sale = await findSale(req);
      const remaining = round(sale.totalAmount - sale.paidAmount);
      if (remaining <= 0) throw httpError(400, 'This bill is already paid.');
      if (Number(amount) > remaining) throw httpError(400, `Only ₨${remaining.toLocaleString()} is due on this bill.`);

      const pay = round(Number(amount));
      sale.paidAmount = round(sale.paidAmount + pay);
      sale.payments.push({ amount: pay, mode, reference: reference || '', date: new Date(), notes: notes || '' });
      sale.status = statusFor(sale.totalAmount, sale.paidAmount);
      await sale.save();

      await refreshCustomer(sale.customer);
      if (mode === 'cash') {
        await postCash({ type: 'collection', description: `Payment for ${sale.invoiceNumber}`, amount: pay, reference: sale.invoiceNumber, referenceModel: 'Sale', referenceId: sale._id, branchId: req.branchId });
      }
      return { success: true, message: 'Payment recorded.', sale };
    }, { cash: req.branchId || null, once: req.form });
    res.json(answer);
  } catch (e) { await sendErrorOnce(req, res, e); }
};

// ── UPDATE SALE ──
exports.updateSale = async (req, res) => {
  try {
    const answer = await saveAll(async () => {
      const sale = await findSale(req);
      if (sale.returns.length) throw httpError(400, 'This bill has returned items, so it cannot be edited.');
      const { customerName, customerPhone, items, discountAmount, paymentMode = sale.paymentMode, paidAmount, notes } = req.body;
      if (!MODES.includes(paymentMode)) throw httpError(400, 'Invalid payment mode.');

      const held = new Map();
      for (const it of sale.items) held.set(it.inventory.toString(), (held.get(it.inventory.toString()) || 0) + it.quantity);

      // Everything is checked first, so a refused edit changes nothing
      const { lines, needed } = await buildItems(req, items, held);
      const { subtotal, discount, total } = buildTotals(lines, discountAmount);

      let paid = total;
      // Money collected later on an udhaar bill must not disappear when the bill is edited
      if (paymentMode === 'credit') paid = sale.paymentMode === 'credit' ? Math.min(sale.paidAmount, total) : 0;
      if (paymentMode === 'partial') {
        paid = paidAmount === undefined ? Math.min(sale.paidAmount, total) : Number(paidAmount) || 0;
        if (paid < 0 || paid > total) throw httpError(400, 'Paid amount must be between 0 and the bill total.');
      }

      const moves = [...new Set([...held.keys(), ...needed.keys()])]
        .map((id) => ({ inventoryId: id, change: (held.get(id) || 0) - (needed.get(id) || 0), reason: `Edited sale ${sale.invoiceNumber}`, branchId: req.branchId, user: req.user?.username, alert: true }))
        .filter((m) => m.change !== 0);
      await moveStockAll(moves);

      const oldCash = cashHeld(sale);
      const difference = round(paid - sale.paidAmount);
      if (payMode(paymentMode) === payMode(sale.paymentMode)) {
        if (difference) sale.payments.push({ amount: difference, mode: payMode(paymentMode), date: new Date(), notes: 'Bill edited' });
      } else {
        sale.payments = paid > 0 ? [{ amount: paid, mode: payMode(paymentMode), date: new Date(), notes: 'Bill edited' }] : [];
      }

      // Keep the original cost of products that were already on the bill
      const oldCost = new Map(sale.items.map((it) => [it.inventory.toString(), it.costPricePerUnit]));
      sale.items = lines.map((l) => ({ ...l, costPricePerUnit: oldCost.get(l.inventory.toString()) ?? l.costPricePerUnit }));
      sale.customerName = customerName || sale.customerName;
      if (customerPhone !== undefined) sale.customerPhone = customerPhone;
      if (notes !== undefined) sale.notes = notes;
      Object.assign(sale, { subtotal, discountAmount: discount, totalAmount: total, paidAmount: paid, paymentMode, status: statusFor(total, paid) });
      await sale.save();

      await refreshCustomer(sale.customer);
      await postCash({ type: 'adjustment', description: `Edited sale ${sale.invoiceNumber}`, amount: cashHeld(sale) - oldCash, reference: sale.invoiceNumber, referenceModel: 'Sale', referenceId: sale._id, branchId: req.branchId });
      return { success: true, message: 'Sale updated.', sale };
    }, { cash: req.branchId || null });
    res.json(answer);
  } catch (e) { sendError(res, e); }
};

// ── DELETE SALE ──
async function keepCopy(sale, user) {
  try {
    await DeletedRecord.updateOne(
      { _id: sale._id },
      { $set: { type: 'sale', number: sale.invoiceNumber, branchId: sale.branchId, record: sale.toObject({ virtuals: false }), deletedBy: user || '', deletedAt: new Date() } },
      { upsert: true, runValidators: true },
    );
  } catch (error) {
    if (error.hasErrorLabel?.('TransientTransactionError')) throw error; // MongoDB will run the delete again
    console.error('Could not keep a copy of the bill:', error);
    throw httpError(500, 'Could not save a copy of this bill, so it was not deleted. Please try again.');
  }
}

exports.deleteSale = async (req, res) => {
  try {
    const answer = await saveAll(async () => {
      const sale = await findSale(req);
      await keepCopy(sale, req.user?.username);
      // Remove the bill first, so clicking delete twice can never put the stock back twice
      const removed = await Sale.findOneAndDelete({ _id: sale._id });
      if (!removed) throw httpError(404, 'Sale not found.');

      for (const it of sale.items) {
        const back = it.quantity - (it.returnedQuantity || 0);
        if (back > 0 && (await Inventory.exists({ _id: it.inventory }))) {
          await moveStockAll([{ inventoryId: it.inventory, change: back, reason: `Deleted sale ${sale.invoiceNumber}`, branchId: req.branchId, user: req.user?.username }]);
        }
      }
      await refreshCustomer(sale.customer);
      await postCash({ type: 'adjustment', description: `Deleted sale ${sale.invoiceNumber}`, amount: -cashHeld(sale), reference: sale.invoiceNumber, referenceModel: 'Sale', referenceId: sale._id, branchId: req.branchId });
      return { success: true, message: 'Sale deleted.' };
    }, { cash: req.branchId || null });
    res.json(answer);
  } catch (e) { sendError(res, e); }
};

// ── SALE RETURN ──
exports.createReturn = async (req, res) => {
  try {
    const { items, reason } = req.body;
    if (!Array.isArray(items) || !items.length) throw httpError(400, 'Return items required.');
    const answer = await saveAll(async () => {
      const sale = await findSale(req);

      // The overall discount is shared across the lines, so give back only what was really charged
      const share = sale.subtotal > 0 ? (sale.subtotal - sale.discountAmount) / sale.subtotal : 1;
      const retItems = []; let totalReturn = 0;
      for (const ri of items) {
        const si = sale.items.find((i) => i.inventory.toString() === String(ri.inventory));
        if (!si) throw httpError(400, 'Item is not on this bill.');
        const qty = Number(ri.quantity);
        const max = si.quantity - si.returnedQuantity;
        if (!(qty > 0) || qty > max) throw httpError(400, `You can return up to ${max} of ${si.productName}.`);
        const lineTotal = round(qty * (si.salePricePerUnit - si.discountPerUnit) * share);
        totalReturn += lineTotal;
        si.returnedQuantity += qty;
        retItems.push({ inventory: si.inventory, productName: si.productName, quantity: qty, salePricePerUnit: si.salePricePerUnit, lineTotal });
      }
      totalReturn = Math.min(round(totalReturn), sale.totalAmount);

      const retNum = `${sale.invoiceNumber}-R${String(sale.returns.length + 1).padStart(2, '0')}`;
      sale.returns.push({ returnNumber: retNum, items: retItems, totalReturnAmount: totalReturn, reason: reason || '', returnedAt: new Date() });

      // The return first lowers what the customer owes. Anything more is money given back.
      sale.totalAmount = round(sale.totalAmount - totalReturn);
      const refund = round(Math.max(0, sale.paidAmount - sale.totalAmount));
      if (refund > 0) {
        sale.paidAmount = round(sale.paidAmount - refund);
        sale.payments.push({ amount: -refund, mode: payMode(sale.paymentMode), date: new Date(), notes: `Refund ${retNum}` });
      }
      sale.status = sale.totalAmount <= 0 ? 'returned' : statusFor(sale.totalAmount, sale.paidAmount);
      await sale.save();

      await moveStockAll(retItems.map((r) => ({ inventoryId: r.inventory, change: r.quantity, reason: `Return ${retNum}`, branchId: req.branchId, user: req.user?.username })));
      await refreshCustomer(sale.customer);
      if (payMode(sale.paymentMode) === 'cash') {
        await postCash({ type: 'adjustment', description: `Refund for return ${retNum}`, amount: -refund, reference: retNum, referenceModel: 'Sale', referenceId: sale._id, branchId: req.branchId });
      }
      return { success: true, message: `Return ${retNum} recorded.`, sale };
    }, { cash: req.branchId || null, once: req.form });
    res.json(answer);
  } catch (e) { await sendErrorOnce(req, res, e); }
};
