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
      entries.push({ date: s.saleDate, type: 'sale', description: `Sale ${s.invoiceNumber}`, debit: s.totalAmount, credit: 0, ref: s.invoiceNumber });
      for (const p of s.payments) entries.push({ date: p.date, type: 'payment', description: `Payment for ${s.invoiceNumber}`, debit: 0, credit: p.amount, ref: s.invoiceNumber });
      for (const r of s.returns) entries.push({ date: r.returnedAt, type: 'return', description: `Return ${r.returnNumber}`, debit: 0, credit: r.totalReturnAmount, ref: r.returnNumber });
    }
    entries.sort((a, b) => new Date(a.date) - new Date(b.date));
    let balance = 0;
    for (const e of entries) { balance += e.debit - e.credit; e.runningBalance = balance; }
    res.json({ success: true, customer: cust, entries, outstandingBalance: cust.outstandingBalance });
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

// ── RECEIVABLES SUMMARY (customers who owe) ──
exports.getReceivables = async (req, res) => {
  try {
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;
    // First get customers with recorded outstanding balance
    const customersWithBalance = await Customer.find({ outstandingBalance: { $gt: 0 }, isActive: true, ...bf }).sort({ outstandingBalance: -1 }).lean();
    
    // Also check sales that are credit/partial to find any missing receivables
    const unpaidSales = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, customer: { $ne: null }, ...bf } },
      { $group: { _id: '$customer', customerName: { $first: '$customerName' }, customerPhone: { $first: '$customerPhone' }, totalOwed: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      { $match: { totalOwed: { $gt: 0 } } },
    ]);
    
    // Merge: use customer record data, but if a customer has unpaid sales but 0 outstandingBalance, include them
    const customerMap = new Map();
    for (const c of customersWithBalance) {
      customerMap.set(c._id.toString(), c);
    }
    for (const s of unpaidSales) {
      const id = s._id.toString();
      if (!customerMap.has(id)) {
        // Customer has unpaid sales but outstandingBalance is 0 - fix it
        const cust = await Customer.findById(s._id).lean();
        if (cust) {
          // Update the actual outstandingBalance in DB
          await Customer.findByIdAndUpdate(s._id, { outstandingBalance: s.totalOwed });
          customerMap.set(id, { ...cust, outstandingBalance: s.totalOwed });
        }
      }
    }
    
    const customers = Array.from(customerMap.values()).sort((a, b) => b.outstandingBalance - a.outstandingBalance);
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
    const pay = Math.min(Number(amount), cust.outstandingBalance);
    cust.outstandingBalance = Math.max(0, cust.outstandingBalance - pay);
    await cust.save();
    // Find oldest unpaid sale and apply payment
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
    if (mode === 'cash' || !mode) {
      const CashBook = require('../models/CashBook');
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
