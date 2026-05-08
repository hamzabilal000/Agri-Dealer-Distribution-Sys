const Branch = require('../models/Branch');
const StockTransfer = require('../models/StockTransfer');
const Inventory = require('../models/Inventory');
const StockLog = require('../models/StockLog');
const ExchangeRate = require('../models/ExchangeRate');
const Notification = require('../models/Notification');
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const Purchase = require('../models/Purchase');
const Payable = require('../models/Payable');
const CashBook = require('../models/CashBook');

// ── BRANCH CRUD ──
exports.getBranches = async (req, res) => {
  try { const branches = await Branch.find({ isActive: true }).sort({ isMain: -1, name: 1 }).lean(); res.json({ success: true, branches }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getBranchNames = async (req, res) => {
  try { const branches = await Branch.find({ isActive: true }).select('name code isMain').sort({ name: 1 }).lean(); res.json({ success: true, branches }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createBranch = async (req, res) => {
  try {
    const count = await Branch.countDocuments();
    if (count === 0) req.body.isMain = true;
    const branch = await Branch.create(req.body);
    res.status(201).json({ success: true, message: 'Branch created.', branch });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateBranch = async (req, res) => {
  try {
    const b = await Branch.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!b) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, message: 'Updated.', branch: b });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteBranch = async (req, res) => {
  try {
    const b = await Branch.findById(req.params.id);
    if (!b) return res.status(404).json({ success: false, message: 'Branch not found.' });
    if (b.isMain) return res.status(400).json({ success: false, message: 'Cannot delete main branch.' });
    await Branch.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'Branch deactivated.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── HARD DELETE: removes branch and ALL associated data ──
exports.hardDeleteBranch = async (req, res) => {
  try {
    const branchId = req.params.id;
    const b = await Branch.findById(branchId);
    if (!b) return res.status(404).json({ success: false, message: 'Branch not found.' });

    // Delete all branch-scoped data
    await Promise.all([
      Inventory.deleteMany({ branchId }),
      Company.deleteMany({ branchId }),
      Customer.deleteMany({ branchId }),
      Sale.deleteMany({ branchId }),
      Purchase.deleteMany({ branchId }),
      Payable.deleteMany({ branchId }),
      StockLog.deleteMany({ branchId }),
      Notification.deleteMany({ branchId }),
      CashBook.deleteMany({ branchId }),
      StockTransfer.deleteMany({ $or: [{ sourceBranch: branchId }, { destinationBranch: branchId }] }),
    ]);

    await Branch.findByIdAndDelete(branchId);

    // If this was the main branch, promote next one
    const remaining = await Branch.find({ isActive: true }).sort({ createdAt: 1 });
    if (remaining.length > 0 && !remaining.some(r => r.isMain)) {
      remaining[0].isMain = true;
      await remaining[0].save();
    }

    res.json({ success: true, message: `Branch "${b.name}" and all its data deleted permanently.` });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── STOCK TRANSFER ──
exports.getTransfers = async (req, res) => {
  try { const transfers = await StockTransfer.find().sort({ createdAt: -1 }).lean(); res.json({ success: true, transfers }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createTransfer = async (req, res) => {
  try {
    const { sourceBranch, destinationBranch, items, notes } = req.body;
    if (!sourceBranch || !destinationBranch || !items?.length) return res.status(400).json({ success: false, message: 'Source, destination, and items required.' });
    if (sourceBranch === destinationBranch) return res.status(400).json({ success: false, message: 'Source and destination must be different.' });

    const srcBranch = await Branch.findById(sourceBranch);
    const dstBranch = await Branch.findById(destinationBranch);
    if (!srcBranch || !dstBranch) return res.status(404).json({ success: false, message: 'Branch not found.' });

    const transferItems = [];
    for (const it of items) {
      const inv = await Inventory.findById(it.inventory);
      if (!inv) return res.status(404).json({ success: false, message: `Product not found: ${it.inventory}` });
      if (Number(it.quantity) > inv.quantity) return res.status(400).json({ success: false, message: `Insufficient stock for ${inv.productName}. Available: ${inv.quantity}` });
      transferItems.push({ inventory: inv._id, productName: inv.productName, quantity: Number(it.quantity), unit: inv.unit });

      // Decrease source stock
      const prev = inv.quantity;
      inv.quantity -= Number(it.quantity);
      await inv.save();
      await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'OUT', quantity: Number(it.quantity), previousQuantity: prev, newQuantity: inv.quantity, reason: `Transfer to ${dstBranch.name}`, branchId: sourceBranch });
    }

    const transfer = await StockTransfer.create({ sourceBranch, sourceBranchName: srcBranch.name, destinationBranch, destinationBranchName: dstBranch.name, items: transferItems, notes: notes || '', initiatedBy: req.user?._id, status: 'in_transit' });

    await Notification.create({ type: 'transfer', category: 'system', title: 'Stock Transfer Initiated', message: `${transfer.transferNumber}: ${transferItems.length} items from ${srcBranch.name} to ${dstBranch.name}`, reference: transfer._id, referenceModel: 'StockTransfer', priority: 'medium', branchId: req.branchId || null });

    res.status(201).json({ success: true, message: 'Transfer initiated.', transfer });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.receiveTransfer = async (req, res) => {
  try {
    const transfer = await StockTransfer.findById(req.params.id);
    if (!transfer) return res.status(404).json({ success: false, message: 'Not found' });
    if (transfer.status !== 'in_transit') return res.status(400).json({ success: false, message: 'Transfer not in transit.' });

    // Increase destination stock
    for (const it of transfer.items) {
      const inv = await Inventory.findById(it.inventory);
      if (inv) { const prev = inv.quantity; inv.quantity += it.quantity; await inv.save(); await StockLog.create({ inventory: inv._id, company: inv.company, productName: inv.productName, companyName: inv.companyName, type: 'IN', quantity: it.quantity, previousQuantity: prev, newQuantity: inv.quantity, reason: `Transfer ${transfer.transferNumber} received`, branchId: transfer.destinationBranch }); }
    }
    transfer.status = 'received'; transfer.receivedAt = new Date(); await transfer.save();
    res.json({ success: true, message: 'Transfer received.', transfer });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.cancelTransfer = async (req, res) => {
  try {
    const transfer = await StockTransfer.findById(req.params.id);
    if (!transfer || transfer.status === 'received') return res.status(400).json({ success: false, message: 'Cannot cancel.' });
    // Restore source stock
    for (const it of transfer.items) { const inv = await Inventory.findById(it.inventory); if (inv) { inv.quantity += it.quantity; await inv.save(); } }
    transfer.status = 'cancelled'; await transfer.save();
    res.json({ success: true, message: 'Transfer cancelled.', transfer });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── EXCHANGE RATES ──
exports.getExchangeRates = async (req, res) => {
  try { const rates = await ExchangeRate.find({ isActive: true }).sort({ fromCurrency: 1 }).lean(); res.json({ success: true, rates }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.setExchangeRate = async (req, res) => {
  try {
    const { fromCurrency, toCurrency, rate } = req.body;
    await ExchangeRate.updateMany({ fromCurrency, toCurrency }, { isActive: false });
    const r = await ExchangeRate.create({ fromCurrency, toCurrency, rate });
    res.status(201).json({ success: true, rate: r });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

// ── CENTRAL DASHBOARD ──
exports.getCentralDashboard = async (req, res) => {
  try {
    const branches = await Branch.find({ isActive: true }).lean();
    const totalSales = await Sale.aggregate([{ $group: { _id: null, total: { $sum: '$totalAmount' } } }]);
    const totalReceivable = await Customer.aggregate([{ $match: { outstandingBalance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: '$outstandingBalance' } } }]);
    const allItems = await Inventory.find({ isActive: true }).lean();
    const totalStockValue = allItems.reduce((s, i) => s + ((i.salePricePerUnit || i.salePrice || 0) * i.quantity), 0);
    res.json({ success: true, dashboard: { branchCount: branches.length, branches, totalSales: totalSales[0]?.total || 0, totalReceivable: totalReceivable[0]?.total || 0, totalStockValue } });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
