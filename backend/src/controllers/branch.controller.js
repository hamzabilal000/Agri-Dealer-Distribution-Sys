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
const { moveStockAll, moveStock } = require('../services/stock.service');
const { httpError, sendError } = require('../utils/httpError');
const { nextNumber } = require('../utils/numbering');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

// ── BRANCH CRUD ──
// Only these can be sent. isMain and isActive are never changed by a direct request.
const FIELDS = ['name', 'code', 'address', 'phone', 'manager', 'baseCurrency'];
const branchFields = (body = {}) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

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
    const branch = await Branch.create({ ...branchFields(req.body), isMain: count === 0 });
    res.status(201).json({ success: true, message: 'Branch created.', branch });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateBranch = async (req, res) => {
  try {
    const b = await Branch.findByIdAndUpdate(req.params.id, branchFields(req.body), { new: true, runValidators: true });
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
    if (b.isMain) return res.status(400).json({ success: false, message: 'The main branch cannot be deleted.' });
    if (!(await Branch.exists({ _id: { $ne: b._id }, isActive: true }))) {
      return res.status(400).json({ success: false, message: 'This is the last active branch, so it cannot be deleted.' });
    }
    if (req.body?.name !== b.name) return res.status(400).json({ success: false, message: 'The branch name does not match. Nothing was deleted.' });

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
    if (!sourceBranch || !destinationBranch || !items?.length) throw httpError(400, 'Source, destination, and items required.');
    if (sourceBranch === destinationBranch) throw httpError(400, 'Source and destination must be different.');

    const check = async () => {
      const srcBranch = await Branch.findById(sourceBranch);
      const dstBranch = await Branch.findById(destinationBranch);
      if (!srcBranch || !dstBranch) throw httpError(404, 'Branch not found.');

      const transferItems = [];
      for (const it of items) {
        const inv = await Inventory.findById(it.inventory);
        if (!inv) throw httpError(404, 'Product not found.');
        if (inv.branchId && inv.branchId.toString() !== String(sourceBranch)) throw httpError(400, `${inv.productName} is not in ${srcBranch.name}.`);
        if (!(Number(it.quantity) > 0)) throw httpError(400, `Enter a valid quantity for ${inv.productName}.`);
        transferItems.push({ inventory: inv._id, productName: inv.productName, quantity: Number(it.quantity), unit: inv.unit });
      }
      return { srcBranch, dstBranch, transferItems };
    };

    await check(); // a refused transfer does not use up a number
    const transferNumber = await nextNumber({ model: 'StockTransfer', field: 'transferNumber', prefix: 'TRF' });

    const answer = await saveAll(async () => {
      const { srcBranch, dstBranch, transferItems } = await check();
      await moveStockAll(transferItems.map((it) => ({ inventoryId: it.inventory, change: -it.quantity, reason: `Transfer to ${dstBranch.name}`, branchId: srcBranch._id, user: req.user?.username, alert: true })));
      const saved = await StockTransfer.create({ transferNumber, sourceBranch, sourceBranchName: srcBranch.name, destinationBranch, destinationBranchName: dstBranch.name, items: transferItems, notes: notes || '', initiatedBy: req.user?._id, status: 'in_transit' });
      await Notification.create({ type: 'transfer', category: 'system', title: 'Stock Transfer Initiated', message: `${transferNumber}: ${transferItems.length} items from ${srcBranch.name} to ${dstBranch.name}`, reference: saved._id, referenceModel: 'StockTransfer', priority: 'medium', branchId: dstBranch._id });
      return { success: true, message: 'Transfer initiated.', transfer: saved };
    }, { once: req.form, status: 201 });

    res.status(201).json(answer);
  } catch (e) { await sendErrorOnce(req, res, e); }
};

// The same product in the other branch, or a new row there when it has never stocked it
async function findOrCreateInBranch(source, branchId) {
  const same = await Inventory.findOne({
    branchId, isActive: true, productName: source.productName, packagingSize: source.packagingSize,
    companyName: source.companyName, batchNumber: source.batchNumber, expiryDate: source.expiryDate,
  });
  if (same) return same;

  let company = await Company.findOne({ branchId, name: source.companyName, isActive: true });
  if (!company) company = await Company.create({ name: source.companyName, branchId });
  const { _id, createdAt, updatedAt, __v, ...copy } = source.toObject({ virtuals: false });
  return Inventory.create({ ...copy, branchId, company: company._id, quantity: 0, purchasePrice: 0, salePrice: 0, purchaseMode: 'debit' });
}

exports.receiveTransfer = async (req, res) => {
  try {
    const transfer = await saveAll(async () => {
      // Changing the status first means a double click cannot add the stock twice
      const found = await StockTransfer.findOneAndUpdate({ _id: req.params.id, status: 'in_transit' }, { status: 'received', receivedAt: new Date() }, { new: true });
      if (!found) throw httpError(400, 'This transfer is not in transit.');
      for (const it of found.items) {
        const source = await Inventory.findById(it.inventory);
        if (!source) continue;
        const target = await findOrCreateInBranch(source, found.destinationBranch);
        await moveStock({ inventoryId: target._id, change: it.quantity, reason: `Transfer ${found.transferNumber} received`, branchId: found.destinationBranch, user: req.user?.username });
      }
      return found;
    });
    res.json({ success: true, message: 'Transfer received.', transfer });
  } catch (e) { sendError(res, e); }
};

exports.cancelTransfer = async (req, res) => {
  try {
    const transfer = await saveAll(async () => {
      const found = await StockTransfer.findOneAndUpdate({ _id: req.params.id, status: 'in_transit' }, { status: 'cancelled' }, { new: true });
      if (!found) throw httpError(400, 'Only a transfer that is in transit can be cancelled.');
      for (const it of found.items) {
        if (!(await Inventory.exists({ _id: it.inventory }))) continue;
        await moveStock({ inventoryId: it.inventory, change: it.quantity, reason: `Transfer ${found.transferNumber} cancelled`, branchId: found.sourceBranch, user: req.user?.username });
      }
      return found;
    });
    res.json({ success: true, message: 'Transfer cancelled.', transfer });
  } catch (e) { sendError(res, e); }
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
