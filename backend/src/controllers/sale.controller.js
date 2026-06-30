const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Inventory = require('../models/Inventory');
const StockLog = require('../models/StockLog');
const Notification = require('../models/Notification');
const CashBook = require('../models/CashBook');

// Helper: add cash book entry
async function addCashEntry(type, desc, amount, direction, ref, refModel, refId, branchId) {
  const today = new Date(); today.setHours(0,0,0,0);
  const cbQuery = { date: today };
  if (branchId) cbQuery.branchId = branchId;
  let book = await CashBook.findOne(cbQuery);
  if (!book) {
    const prevQ = { date: { $lt: today } };
    if (branchId) prevQ.branchId = branchId;
    const prev = await CashBook.findOne(prevQ).sort({ date: -1 });
    book = await CashBook.create({ date: today, openingBalance: prev?.closingBalance || 0, branchId: branchId || null });
  }
  book.entries.push({ type, description: desc, amount, direction, reference: ref, referenceModel: refModel, referenceId: refId, time: new Date() });
  if (direction === 'in') book.cashIn += amount;
  else book.cashOut += amount;
  book.closingBalance = book.openingBalance + book.cashIn - book.cashOut;
  await book.save();
}

// ── CREATE SALE ──
exports.createSale = async (req, res) => {
  try {
    const { customer, customerName, customerPhone, items, discountAmount, paymentMode, paidAmount, bankReference, notes, saleDate, saveCustomerRecord } = req.body;
    if (!items?.length) return res.status(400).json({ success: false, message: 'At least one item required.' });

    let custDoc = null, custName = customerName || 'Walk-in Customer';
    if (customer) {
      custDoc = await Customer.findById(customer);
      if (custDoc) custName = custDoc.name;
    }

    // Build items & calculate totals
    const saleItems = []; let subtotal = 0;
    for (const it of items) {
      const inv = await Inventory.findById(it.inventory);
      if (!inv) return res.status(404).json({ success: false, message: `Product not found: ${it.inventory}` });
      if (Number(it.quantity) > inv.quantity) return res.status(400).json({ success: false, message: `Insufficient stock for ${inv.productName}. Available: ${inv.quantity}` });
      const qty = Number(it.quantity);
      const price = Number(it.salePricePerUnit) || inv.salePricePerUnit || inv.salePrice || 0;
      const disc = Number(it.discountPerUnit) || 0;
      const lineTotal = qty * (price - disc);
      subtotal += qty * price;
      saleItems.push({ inventory: inv._id, productName: inv.productName, packagingSize: inv.packagingSize || '', quantity: qty, unit: inv.unit, salePricePerUnit: price, discountPerUnit: disc, lineTotal });
    }

    const discount = Number(discountAmount) || 0;
    const totalAmt = subtotal - discount;
    let paid = 0, status = 'paid';
    if (paymentMode === 'cash' || paymentMode === 'bank_transfer') { paid = totalAmt; status = 'paid'; }
    else if (paymentMode === 'credit') { paid = 0; status = 'credit'; }
    else if (paymentMode === 'partial') { paid = Math.min(Number(paidAmount) || 0, totalAmt); status = paid >= totalAmt ? 'paid' : 'partial'; }

    const sale = await Sale.create({
      customer: custDoc?._id || null, customerName: custName, customerPhone: customerPhone || custDoc?.phone || '',
      items: saleItems, subtotal, discountAmount: discount, totalAmount: totalAmt,
      paidAmount: paid, paymentMode, bankReference: bankReference || '', status,
      payments: paid > 0 ? [{ amount: paid, mode: paymentMode === 'partial' ? 'cash' : paymentMode, reference: bankReference || '', date: new Date() }] : [],
      notes: notes || '', saleDate: saleDate ? new Date(saleDate) : new Date(), saveCustomerRecord: saveCustomerRecord || false,
      branchId: req.branchId || null,
    });

    // Deduct stock
    for (const it of saleItems) {
      const inv = await Inventory.findById(it.inventory);
      const prev = inv.quantity;
      inv.quantity -= it.quantity;
      await inv.save();
      await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'OUT', quantity: it.quantity, previousQuantity: prev, newQuantity: inv.quantity, reason: `Sale ${sale.invoiceNumber}`, branchId: req.branchId || null });
      if (inv.quantity <= inv.lowStockThreshold) {
        await Notification.create({ type: 'low_stock', title: 'Low Stock Alert', message: `${inv.productName} is at ${inv.quantity} ${inv.unit} after sale ${sale.invoiceNumber}`, reference: inv._id, referenceModel: 'Inventory', branchId: req.branchId || null });
      }
    }

    // Update customer outstanding
    const unpaid = totalAmt - paid;
    if (custDoc && unpaid > 0) {
      custDoc.outstandingBalance += unpaid;
      custDoc.totalPurchases += totalAmt;
      await custDoc.save();
      // Schedule alert notification
      await Notification.create({ type: 'payment_due', title: 'Credit Sale Alert', message: `${custName} owes ₨${unpaid.toLocaleString()} from sale ${sale.invoiceNumber}`, reference: sale._id, referenceModel: 'Sale', branchId: req.branchId || null });
    } else if (custDoc) {
      custDoc.totalPurchases += totalAmt;
      await custDoc.save();
    }

    // Cash book
    if (paid > 0 && (paymentMode === 'cash' || paymentMode === 'partial')) {
      await addCashEntry('sale', `Sale ${sale.invoiceNumber} - ${custName}`, paid, 'in', sale.invoiceNumber, 'Sale', sale._id, req.branchId);
    }

    res.status(201).json({ success: true, message: 'Sale created.', sale });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── GET SALES ──
exports.getSales = async (req, res) => {
  try {
    const { customer, status, search, startDate, endDate, page = 1, limit = 30 } = req.query;
    const f = {};
    if (req.branchId) f.branchId = req.branchId;
    if (customer) f.customer = customer;
    if (status) f.status = status;
    if (search) f.$or = [{ invoiceNumber: { $regex: search, $options: 'i' } }, { customerName: { $regex: search, $options: 'i' } }];
    if (startDate || endDate) { f.saleDate = {}; if (startDate) f.saleDate.$gte = new Date(startDate); if (endDate) f.saleDate.$lte = new Date(endDate); }
    const total = await Sale.countDocuments(f);
    const sales = await Sale.find(f).sort({ createdAt: -1 }).skip((page-1)*limit).limit(Number(limit)).lean({ virtuals: true });
    res.json({ success: true, sales, total });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id).lean({ virtuals: true });
    if (!sale) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, sale });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── RECORD PAYMENT ──
exports.recordPayment = async (req, res) => {
  try {
    const { amount, mode, reference, notes } = req.body;
    if (!amount || Number(amount) <= 0) return res.status(400).json({ success: false, message: 'Valid amount required.' });
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, message: 'Not found' });
    const remaining = sale.totalAmount - sale.paidAmount;
    const pay = Math.min(Number(amount), remaining);
    sale.paidAmount += pay;
    sale.payments.push({ amount: pay, mode: mode || 'cash', reference: reference || '', date: new Date(), notes: notes || '' });
    sale.status = sale.paidAmount >= sale.totalAmount ? 'paid' : 'partial';
    await sale.save();

    if (sale.customer) {
      // Recalculate from actual unpaid sales for accuracy
      const unpaidAgg = await Sale.aggregate([
        { $match: { customer: sale.customer, status: { $in: ['credit', 'partial'] } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      ]);
      await Customer.findByIdAndUpdate(sale.customer, { outstandingBalance: Math.max(0, unpaidAgg[0]?.total || 0) });
    }
    if (mode === 'cash' || !mode) await addCashEntry('collection', `Payment for ${sale.invoiceNumber}`, pay, 'in', sale.invoiceNumber, 'Sale', sale._id, req.branchId);
    res.json({ success: true, message: 'Payment recorded.', sale });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── UPDATE SALE ──
exports.updateSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, message: 'Sale not found' });

    const { customerName, customerPhone, items, discountAmount, paymentMode, paidAmount, notes } = req.body;

    // Restore old stock
    for (const oldItem of sale.items) {
      const inv = await Inventory.findById(oldItem.inventory);
      if (inv) {
        const prev = inv.quantity;
        inv.quantity += oldItem.quantity;
        await inv.save();
        await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'IN', quantity: oldItem.quantity, previousQuantity: prev, newQuantity: inv.quantity, reason: `Edit reversal for ${sale.invoiceNumber}`, branchId: req.branchId || null });
      }
    }

    // Build new items & calculate totals
    const saleItems = []; let subtotal = 0;
    for (const it of items) {
      const inv = await Inventory.findById(it.inventory);
      if (!inv) return res.status(404).json({ success: false, message: `Product not found: ${it.inventory}` });
      if (Number(it.quantity) > inv.quantity) return res.status(400).json({ success: false, message: `Insufficient stock for ${inv.productName}. Available: ${inv.quantity}` });
      const qty = Number(it.quantity);
      const price = Number(it.salePricePerUnit) || inv.salePricePerUnit || inv.salePrice || 0;
      const disc = Number(it.discountPerUnit) || 0;
      const lineTotal = qty * (price - disc);
      subtotal += qty * price;
      saleItems.push({ inventory: inv._id, productName: inv.productName, packagingSize: inv.packagingSize || '', quantity: qty, unit: inv.unit, salePricePerUnit: price, discountPerUnit: disc, lineTotal });
    }

    // Deduct new stock
    for (const it of saleItems) {
      const inv = await Inventory.findById(it.inventory);
      const prev = inv.quantity;
      inv.quantity -= it.quantity;
      await inv.save();
      await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'OUT', quantity: it.quantity, previousQuantity: prev, newQuantity: inv.quantity, reason: `Edited sale ${sale.invoiceNumber}`, branchId: req.branchId || null });
    }

    const discount = Number(discountAmount) || 0;
    const totalAmt = subtotal - discount;
    let paid = 0, status = 'paid';
    if (paymentMode === 'cash' || paymentMode === 'bank_transfer') { paid = totalAmt; status = 'paid'; }
    else if (paymentMode === 'credit') { paid = 0; status = 'credit'; }
    else if (paymentMode === 'partial') { paid = Math.min(Number(paidAmount) || 0, totalAmt); status = paid >= totalAmt ? 'paid' : 'partial'; }

    // Update customer outstanding if customer exists
    const oldUnpaid = Math.max(0, sale.totalAmount - sale.paidAmount);
    const newUnpaid = Math.max(0, totalAmt - paid);

    sale.customerName = customerName || sale.customerName;
    sale.customerPhone = customerPhone !== undefined ? customerPhone : sale.customerPhone;
    sale.items = saleItems;
    sale.subtotal = subtotal;
    sale.discountAmount = discount;
    sale.totalAmount = totalAmt;
    sale.paidAmount = paid;
    sale.paymentMode = paymentMode;
    sale.status = status;
    sale.notes = notes !== undefined ? notes : sale.notes;
    sale.payments = paid > 0 ? [{ amount: paid, mode: paymentMode === 'partial' ? 'cash' : paymentMode, reference: '', date: new Date() }] : [];
    await sale.save();

    if (sale.customer) {
      const unpaidAgg = await Sale.aggregate([
        { $match: { customer: sale.customer, status: { $in: ['credit', 'partial'] } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      ]);
      await Customer.findByIdAndUpdate(sale.customer, { outstandingBalance: Math.max(0, unpaidAgg[0]?.total || 0) });
    }

    res.json({ success: true, message: 'Sale updated.', sale });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── DELETE SALE ──
exports.deleteSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, message: 'Sale not found' });

    // Restore stock for all items
    for (const it of sale.items) {
      const inv = await Inventory.findById(it.inventory);
      if (inv) {
        const prev = inv.quantity;
        inv.quantity += (it.quantity - (it.returnedQuantity || 0));
        await inv.save();
        await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'IN', quantity: it.quantity - (it.returnedQuantity || 0), previousQuantity: prev, newQuantity: inv.quantity, reason: `Deleted sale ${sale.invoiceNumber}`, branchId: req.branchId || null });
      }
    }

    // Update customer outstanding
    if (sale.customer) {
      const unpaid = Math.max(0, sale.totalAmount - sale.paidAmount);
      if (unpaid > 0) {
        await Customer.findByIdAndUpdate(sale.customer, { $inc: { outstandingBalance: -unpaid } });
      }
    }

    // Add reversal cash book entry if there was a cash payment
    if (sale.paidAmount > 0) {
      await addCashEntry('sale', `Deleted sale ${sale.invoiceNumber}`, sale.paidAmount, 'out', sale.invoiceNumber, 'Sale', sale._id, req.branchId);
    }

    await Sale.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Sale deleted.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── SALE RETURN ──
exports.createReturn = async (req, res) => {
  try {
    const { items, reason } = req.body;
    if (!items?.length) return res.status(400).json({ success: false, message: 'Return items required.' });
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ success: false, message: 'Not found' });

    const retItems = []; let totalReturn = 0;
    for (const ri of items) {
      const si = sale.items.find(i => i.inventory.toString() === ri.inventory);
      if (!si) return res.status(400).json({ success: false, message: `Item not in sale: ${ri.inventory}` });
      const maxRet = si.quantity - si.returnedQuantity;
      const retQty = Math.min(Number(ri.quantity), maxRet);
      if (retQty <= 0) return res.status(400).json({ success: false, message: `No returnable qty for ${si.productName}` });
      const lineRet = retQty * (si.salePricePerUnit - si.discountPerUnit);
      totalReturn += lineRet;
      si.returnedQuantity += retQty;
      retItems.push({ inventory: si.inventory, productName: si.productName, quantity: retQty, salePricePerUnit: si.salePricePerUnit, lineTotal: lineRet });

      // Restore stock
      const inv = await Inventory.findById(si.inventory);
      if (inv) { const prev = inv.quantity; inv.quantity += retQty; await inv.save(); await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'IN', quantity: retQty, previousQuantity: prev, newQuantity: inv.quantity, reason: `Return against ${sale.invoiceNumber}`, branchId: req.branchId || null }); }
    }

    const retNum = `${sale.invoiceNumber}-R${String(sale.returns.length + 1).padStart(2, '0')}`;
    sale.returns.push({ returnNumber: retNum, items: retItems, totalReturnAmount: totalReturn, reason: reason || '', returnedAt: new Date() });

    // ── Adjust sale financials after return ──
    const oldRemaining = Math.max(0, sale.totalAmount - sale.paidAmount); // what customer still owed before return
    sale.totalAmount = Math.max(0, sale.totalAmount - totalReturn);

    // New remaining amount after the return reduced the total
    const newRemaining = Math.max(0, sale.totalAmount - sale.paidAmount);

    // How much of the customer's outstanding debt was eliminated by this return
    const outstandingReduction = Math.max(0, oldRemaining - newRemaining);

    // If the return exceeds the unpaid portion, the excess is a refund from what was already paid
    const refundAmount = Math.max(0, totalReturn - outstandingReduction);

    // Adjust paidAmount if there's a refund (customer overpaid relative to new total)
    if (refundAmount > 0) {
      sale.paidAmount = Math.max(0, sale.paidAmount - refundAmount);
    }

    // Recalculate sale status
    if (sale.totalAmount <= 0) {
      sale.status = 'returned';
    } else if (sale.paidAmount >= sale.totalAmount) {
      sale.status = 'paid';
    } else if (sale.paidAmount > 0) {
      sale.status = 'partial';
    } else {
      sale.status = 'credit';
    }

    await sale.save();

    // ── Update customer outstanding balance ──
    if (sale.customer) {
      // Recalculate from actual unpaid sales for accuracy
      const unpaidSales = await Sale.aggregate([
        { $match: { customer: sale.customer, status: { $in: ['credit', 'partial'] } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      ]);
      const actualOutstanding = unpaidSales[0]?.total || 0;
      await Customer.findByIdAndUpdate(sale.customer, { outstandingBalance: Math.max(0, actualOutstanding) });
    }

    // ── Cash book refund entry if paid money is being returned ──
    if (refundAmount > 0) {
      await addCashEntry('sale', `Refund for return ${retNum} against ${sale.invoiceNumber}`, refundAmount, 'out', retNum, 'Sale', sale._id, req.branchId);
    }

    res.json({ success: true, message: `Return ${retNum} recorded.`, sale });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
