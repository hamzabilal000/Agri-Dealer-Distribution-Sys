const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Payable = require('../models/Payable');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const CashBook = require('../models/CashBook');

// ── CUSTOMER LEDGER ──
exports.getCustomerLedger = async (req, res) => {
  try {
    const { customerId } = req.params;
    const cust = await Customer.findById(customerId).lean();
    if (!cust) return res.status(404).json({ success: false, message: 'Customer not found' });
    const sales = await Sale.find({ customer: customerId }).sort({ saleDate: -1 }).lean({ virtuals: true });
    // Build ledger entries
    const entries = [];
    for (const s of sales) {
      // Use original sale total (before returns reduced it) for the debit entry
      const totalReturns = (s.returns || []).reduce((sum, r) => sum + (r.totalReturnAmount || 0), 0);
      const originalTotal = s.totalAmount + totalReturns;
      entries.push({ date: s.saleDate, type: 'sale', description: `Sale ${s.invoiceNumber}`, debit: originalTotal, credit: 0, ref: s.invoiceNumber });
      for (const p of s.payments) entries.push({ date: p.date, type: 'payment', description: `Payment for ${s.invoiceNumber}`, debit: 0, credit: p.amount, ref: s.invoiceNumber });
      for (const r of s.returns) entries.push({ date: r.returnedAt, type: 'return', description: `Return ${r.returnNumber}`, debit: 0, credit: r.totalReturnAmount, ref: r.returnNumber });
    }
    entries.sort((a, b) => new Date(a.date) - new Date(b.date));
    let balance = 0;
    for (const e of entries) { balance += e.debit - e.credit; e.runningBalance = balance; }

    // Compute actual outstanding from unpaid sales
    const unpaidAgg = await Sale.aggregate([
      { $match: { customer: require('mongoose').Types.ObjectId(customerId), status: { $in: ['credit', 'partial'] } } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
    ]);
    const actualOutstanding = Math.max(0, unpaidAgg[0]?.total || 0);

    res.json({ success: true, customer: cust, entries, outstandingBalance: actualOutstanding });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── COMPANY LEDGER ──
exports.getCompanyLedger = async (req, res) => {
  try {
    const { companyId } = req.params;
    const comp = await Company.findById(companyId).lean();
    if (!comp) return res.status(404).json({ success: false, message: 'Company not found' });
    const purchases = await Purchase.find({ company: companyId }).sort({ purchaseDate: -1 }).lean({ virtuals: true });
    const payables = await Payable.find({ company: companyId }).lean({ virtuals: true });
    const entries = [];
    for (const p of purchases) {
      entries.push({ date: p.purchaseDate || p.createdAt, type: 'purchase', description: `Purchase ${p.purchaseNumber}`, debit: p.totalAmount - (p.discountAmount || 0), credit: 0, ref: p.purchaseNumber });
      for (const pay of p.payments) entries.push({ date: pay.date, type: 'payment', description: `Payment for ${p.purchaseNumber}`, debit: 0, credit: pay.amount, ref: p.purchaseNumber });
      for (const r of p.returns) entries.push({ date: r.returnedAt, type: 'return', description: `Return ${r.returnNumber}`, debit: 0, credit: r.totalReturnAmount, ref: r.returnNumber });
    }
    entries.sort((a, b) => new Date(a.date) - new Date(b.date));
    let balance = 0;
    for (const e of entries) { balance += e.debit - e.credit; e.runningBalance = balance; }
    const totalOwed = payables.reduce((s, p) => s + (p.amount - p.paidAmount), 0);
    res.json({ success: true, company: comp, entries, outstandingPayable: Math.max(0, totalOwed) });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── RECEIVABLES SUMMARY (all who owe money) ──
// Includes BOTH linked customers AND walk-in credit sales
exports.getReceivables = async (req, res) => {
  try {
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;

    // ── 1. Get all unpaid sales (with AND without customer IDs) ──
    const allUnpaidSales = await Sale.find({
      status: { $in: ['credit', 'partial'] },
      ...bf,
    }).sort({ saleDate: -1 }).lean({ virtuals: true });

    // ── 2. Group by customer ID (for linked customers) and by name (for walk-ins) ──
    const customerMap = new Map(); // customerId -> { customer info, totalOwed }
    const walkinMap = new Map();   // customerName -> { name, phone, totalOwed, sales }

    for (const sale of allUnpaidSales) {
      const owed = Math.max(0, (sale.totalAmount || 0) - (sale.paidAmount || 0));
      if (owed <= 0) continue;

      if (sale.customer) {
        // Linked customer
        const key = sale.customer.toString();
        if (!customerMap.has(key)) {
          customerMap.set(key, { customerId: sale.customer, totalOwed: 0, saleCount: 0 });
        }
        const entry = customerMap.get(key);
        entry.totalOwed += owed;
        entry.saleCount++;
      } else {
        // Walk-in customer (no linked customer ID)
        const key = `${sale.customerName || 'Walk-in Customer'}||${sale.customerPhone || ''}`;
        if (!walkinMap.has(key)) {
          walkinMap.set(key, { name: sale.customerName || 'Walk-in Customer', phone: sale.customerPhone || '', totalOwed: 0, saleCount: 0, isWalkin: true });
        }
        const entry = walkinMap.get(key);
        entry.totalOwed += owed;
        entry.saleCount++;
      }
    }

    // ── 3. Build results for linked customers ──
    const customers = [];
    for (const [id, entry] of customerMap) {
      const cust = await Customer.findById(id).lean();
      if (!cust) continue;

      // Sync customer record if outstandingBalance is stale
      if (Math.abs((cust.outstandingBalance || 0) - entry.totalOwed) > 0.01) {
        await Customer.findByIdAndUpdate(id, { outstandingBalance: entry.totalOwed });
      }

      customers.push({
        ...cust,
        outstandingBalance: entry.totalOwed,
        saleCount: entry.saleCount,
        isWalkin: false,
      });
    }

    // ── 4. Add walk-in customer entries ──
    for (const [, entry] of walkinMap) {
      customers.push({
        _id: `walkin_${entry.name}_${entry.phone}`, // synthetic ID for frontend key
        name: entry.name,
        phone: entry.phone,
        outstandingBalance: entry.totalOwed,
        saleCount: entry.saleCount,
        isWalkin: true,
      });
    }

    // ── 5. Fix stale customer records (outstandingBalance > 0 but no unpaid sales) ──
    const owingIds = new Set([...customerMap.keys()]);
    const staleCustomers = await Customer.find({ outstandingBalance: { $gt: 0 }, isActive: true, ...bf }).lean();
    for (const c of staleCustomers) {
      if (!owingIds.has(c._id.toString())) {
        await Customer.findByIdAndUpdate(c._id, { outstandingBalance: 0 });
      }
    }

    customers.sort((a, b) => b.outstandingBalance - a.outstandingBalance);
    const total = customers.reduce((s, c) => s + c.outstandingBalance, 0);
    res.json({ success: true, customers, totalReceivable: total });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── PAYABLES SUMMARY (companies we owe) ──
exports.getPayablesSummary = async (req, res) => {
  try {
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;
    const summary = await Payable.aggregate([
      { $match: { status: { $in: ['pending', 'partial'] }, ...bf } },
      { $group: { _id: '$company', companyName: { $first: '$companyName' }, totalOwed: { $sum: '$amount' }, totalPaid: { $sum: '$paidAmount' } } },
      { $project: { companyName: 1, totalOwed: 1, totalPaid: 1, outstanding: { $subtract: ['$totalOwed', '$totalPaid'] } } },
      { $sort: { outstanding: -1 } },
    ]);
    const total = summary.reduce((s, c) => s + c.outstanding, 0);
    res.json({ success: true, summary, totalPayable: total });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── CASH BOOK ──
exports.getCashBook = async (req, res) => {
  try {
    const { date, startDate, endDate } = req.query;
    let f = {};
    if (req.branchId) f.branchId = req.branchId;
    if (date) { const d = new Date(date); d.setHours(0,0,0,0); f.date = d; }
    else if (startDate || endDate) { f.date = {}; if (startDate) f.date.$gte = new Date(startDate); if (endDate) { const ed = new Date(endDate); ed.setHours(23,59,59,999); f.date.$lte = ed; } }
    else { const today = new Date(); today.setHours(0,0,0,0); f.date = today; }
    const books = await CashBook.find(f).sort({ date: -1 }).lean();
    res.json({ success: true, books });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── RECORD CUSTOMER PAYMENT (standalone) ──
exports.recordCustomerPayment = async (req, res) => {
  try {
    const { customerId, amount, mode, reference, notes } = req.body;
    if (!customerId || !amount) return res.status(400).json({ success: false, message: 'Customer and amount required.' });
    const cust = await Customer.findById(customerId);
    if (!cust) return res.status(404).json({ success: false, message: 'Customer not found' });

    const pay = Number(amount);

    // Apply payment to oldest unpaid sales first (FIFO)
    const unpaidSales = await Sale.find({ customer: customerId, status: { $in: ['credit', 'partial'] } }).sort({ saleDate: 1 });
    let remaining = pay;
    for (const sale of unpaidSales) {
      if (remaining <= 0) break;
      const owed = sale.totalAmount - sale.paidAmount;
      const apply = Math.min(remaining, owed);
      sale.paidAmount += apply;
      sale.payments.push({ amount: apply, mode: mode || 'cash', reference: reference || '', date: new Date(), notes: notes || '' });
      sale.status = sale.paidAmount >= sale.totalAmount ? 'paid' : 'partial';
      await sale.save();
      remaining -= apply;
    }

    // Recalculate customer outstanding from actual unpaid sales (authoritative)
    const unpaidAgg = await Sale.aggregate([
      { $match: { customer: cust._id, status: { $in: ['credit', 'partial'] } } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
    ]);
    cust.outstandingBalance = Math.max(0, unpaidAgg[0]?.total || 0);
    await cust.save();

    // Cash book entry
    if (mode === 'cash' || !mode) {
      const today = new Date(); today.setHours(0,0,0,0);
      const cbQ = { date: today };
      if (req.branchId) cbQ.branchId = req.branchId;
      let book = await CashBook.findOne(cbQ);
      if (!book) { const prevQ = { date: { $lt: today } }; if (req.branchId) prevQ.branchId = req.branchId; const prev = await CashBook.findOne(prevQ).sort({ date: -1 }); book = await CashBook.create({ date: today, openingBalance: prev?.closingBalance || 0, branchId: req.branchId || null }); }
      book.entries.push({ type: 'collection', description: `Collection from ${cust.name}`, amount: pay, direction: 'in', time: new Date() });
      book.cashIn += pay; book.closingBalance = book.openingBalance + book.cashIn - book.cashOut;
      await book.save();
    }
    await Notification.create({ type: 'payment_received', title: 'Payment Received', message: `₨${pay.toLocaleString()} received from ${cust.name}. Remaining: ₨${cust.outstandingBalance.toLocaleString()}`, reference: cust._id, referenceModel: 'Customer', branchId: req.branchId || null });
    res.json({ success: true, message: `₨${pay} applied to ${cust.name}'s balance.`, customer: cust });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

const Notification = require('../models/Notification');
