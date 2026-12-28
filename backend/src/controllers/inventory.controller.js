const Inventory = require('../models/Inventory');
const StockLog = require('../models/StockLog');
const Payable = require('../models/Payable');
const Notification = require('../models/Notification');
const Company = require('../models/Company');
const { moveStock, withStockFlags } = require('../services/stock.service');
const { httpError, sendError } = require('../utils/httpError');
const { escapeRegex } = require('../utils/text');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');
const register = require('../scripts/load-register');

// @desc    Get all inventory items
// @route   GET /api/inventory
exports.getInventory = async (req, res) => {
  try {
    const {
      search,
      company,
      chemicalType,
      lowStock,
      expired,
      expiringSoon,
      unfinished,
      page = 1,
      limit = 2000,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const query = { isActive: true };
    if (req.branchId) query.branchId = req.branchId;

    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [
        { productName: rx },
        { chemicalType: rx },
        { companyName: rx },
        { batchNumber: rx },
      ];
    }

    if (company) query.company = company;
    if (chemicalType) query.chemicalType = { $regex: escapeRegex(chemicalType), $options: 'i' };

    if (unfinished === 'true') query.salePricePerUnit = { $not: { $gt: 0 } };

    let items = await Inventory.find(query)
      .populate('company', 'name')
      .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
      .lean();
    items = items.map(withStockFlags);

    if (lowStock === 'true') {
      items = items.filter((item) => item.isLowStock);
    }
    if (expired === 'true') {
      items = items.filter((item) => item.isExpired);
    }
    if (expiringSoon === 'true') {
      items = items.filter((item) => item.isExpiringSoon);
    }

    const total = items.length;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const paginated = items.slice(skip, skip + parseInt(limit));

    res.status(200).json({
      success: true,
      count: paginated.length,
      total,
      totalPages: Math.ceil(total / parseInt(limit)),
      currentPage: parseInt(page),
      inventory: paginated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single inventory item
// @route   GET /api/inventory/:id
exports.getInventoryItem = async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id).populate('company', 'name');
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }
    res.status(200).json({ success: true, item });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add inventory item
// @route   POST /api/inventory
exports.addInventory = async (req, res) => {
  try {
    const answer = await saveAll(async () => {
      // Get company name from company ID
      const companyDoc = await Company.findById(req.body.company);
      if (!companyDoc) {
        throw httpError(404, 'Company not found.');
      }

      const inventoryData = {
        ...req.body,
        companyName: companyDoc.name,
      };
      if (req.branchId) inventoryData.branchId = req.branchId;

      const item = await Inventory.create(inventoryData);

      // Create stock log for initial stock IN
      await StockLog.create({
        inventory: item._id,
        company: item.company,
        productName: item.productName,
        companyName: companyDoc.name,
        type: 'IN',
        quantity: item.quantity,
        previousQuantity: 0,
        newQuantity: item.quantity,
        reason: 'Initial stock entry',
        branchId: req.branchId || null,
      });

      // If purchase mode is credit, create payable
      if (req.body.purchaseMode === 'credit' || req.body.purchaseMode === 'both') {
        const unitPrice = item.purchasePricePerUnit || item.purchasePrice || 0;
        const totalAmount = unitPrice * item.quantity;
        await Payable.create({
          company: item.company,
          companyName: companyDoc.name,
          inventory: item._id,
          amount: totalAmount,
          description: `Credit purchase: ${item.productName} - ${item.quantity} ${item.unit}`,
          branchId: req.branchId || null,
        });
      }

      // Check for low stock notification
      if (Inventory.isLowStock(item)) {
        await Notification.create({
          type: 'low_stock',
          title: 'Low Stock Alert',
          message: `${item.productName} is below threshold (${item.quantity} ${item.unit} remaining).`,
          reference: item._id,
          referenceModel: 'Inventory',
          branchId: req.branchId || null,
        });
      }

      return { success: true, message: 'Inventory item added successfully.', item };
    }, { once: req.form, status: 201 });
    res.status(201).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Update inventory item
// @route   PUT /api/inventory/:id
exports.updateInventory = async (req, res) => {
  try {
    const answer = await saveAll(async () => {
      const existing = await Inventory.findById(req.params.id);
      if (!existing) {
        throw httpError(404, 'Inventory item not found.');
      }

      const { branchId, isActive, _id, registerKey, hiddenByRegister, hiddenByUndo, ...changes } = req.body; // these are never changed from the edit form

      // If company changed, update companyName
      let newCompanyName = existing.companyName;
      if (changes.company && changes.company !== existing.company.toString()) {
        const companyDoc = await Company.findById(changes.company);
        if (companyDoc) {
          changes.companyName = companyDoc.name;
          newCompanyName = companyDoc.name;
        }
      }

      const oldPrice = existing.purchasePricePerUnit || 0;
      const oldQty = existing.quantity;

      if (changes.productName) changes.checkName = false; // a person has looked at the name and saved it
      const item = await Inventory.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true });

      if (item.quantity !== oldQty) {
        await StockLog.create({
          inventory: item._id, company: item.company, productName: item.productName, companyName: item.companyName, type: 'ADJUSTMENT',
          quantity: Math.abs(item.quantity - oldQty), previousQuantity: oldQty, newQuantity: item.quantity, reason: 'Edited in Inventory',
          performedBy: req.user?.username || 'admin', branchId: item.branchId || null,
        });
      }

      // ── Keep the linked company bill in step ──
      // What we owe depends on what was BOUGHT, not on what is left on the shelf. So start from
      // the quantity already billed and only add what this edit itself changed.
      const linkedPayable = await Payable.findOne({ inventory: item._id });
      const onCredit = ['credit', 'both'].includes(item.purchaseMode);
      if (onCredit && linkedPayable) {
        const billedQty = oldPrice > 0 ? linkedPayable.amount / oldPrice : oldQty;
        const paidSoFar = linkedPayable.paidAmount || 0;
        linkedPayable.amount = Math.max(paidSoFar, Math.round((billedQty + item.quantity - oldQty) * item.purchasePricePerUnit * 100) / 100);
        linkedPayable.companyName = newCompanyName;
        linkedPayable.company = item.company;
        linkedPayable.status = paidSoFar >= linkedPayable.amount ? 'paid' : paidSoFar > 0 ? 'partial' : 'pending';
        await linkedPayable.save();
      } else if (onCredit) {
        await Payable.create({
          company: item.company, companyName: newCompanyName, inventory: item._id, amount: item.purchasePricePerUnit * item.quantity,
          description: `Credit purchase: ${item.productName} - ${item.quantity} ${item.unit}`, branchId: item.branchId || null,
        });
      } else if (linkedPayable && linkedPayable.paidAmount === 0) {
        await Payable.findByIdAndDelete(linkedPayable._id);
      }

      return { success: true, message: 'Inventory item updated successfully.', item };
    }, { once: req.form });
    res.status(200).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Delete inventory item
// @route   DELETE /api/inventory/:id
exports.deleteInventory = async (req, res) => {
  try {
    // Hidden, not erased: old bills and stock history still point to it
    const item = await Inventory.findOneAndUpdate({ _id: req.params.id, isActive: true }, { isActive: false });
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }
    res.status(200).json({
      success: true,
      message: 'Inventory item deleted successfully.',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Stock IN
// @route   POST /api/inventory/:id/stock-in
exports.stockIn = async (req, res) => {
  try {
    const quantity = Number(req.body.quantity);
    if (!(quantity > 0)) return res.status(400).json({ success: false, message: 'Valid quantity is required.' });
    const answer = await saveAll(async () => {
      const item = await moveStock({ inventoryId: req.params.id, change: quantity, reason: req.body.reason, branchId: req.branchId, user: req.user?.username, alert: false });
      return { success: true, message: `Stock IN: +${quantity} ${item.unit}. New quantity: ${item.quantity}`, item };
    }, { once: req.form });
    res.status(200).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Stock OUT
// @route   POST /api/inventory/:id/stock-out
exports.stockOut = async (req, res) => {
  try {
    const quantity = Number(req.body.quantity);
    if (!(quantity > 0)) return res.status(400).json({ success: false, message: 'Valid quantity is required.' });
    const answer = await saveAll(async () => {
      const item = await moveStock({ inventoryId: req.params.id, change: -quantity, reason: req.body.reason, branchId: req.branchId, user: req.user?.username, alert: true });
      return { success: true, message: `Stock OUT: -${quantity} ${item.unit}. New quantity: ${item.quantity}`, item };
    }, { once: req.form });
    res.status(200).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Manual stock adjustment
// @route   POST /api/inventory/:id/adjust
exports.adjustStock = async (req, res) => {
  try {
    const newQuantity = Number(req.body.newQuantity);
    if (req.body.newQuantity === undefined || req.body.newQuantity === '' || !(newQuantity >= 0)) {
      return res.status(400).json({ success: false, message: 'Valid new quantity is required.' });
    }
    const answer = await saveAll(async () => {
      const before = await Inventory.findById(req.params.id).lean();
      if (!before) throw httpError(404, 'Inventory item not found.');
      const item = await moveStock({
        inventoryId: before._id, change: newQuantity - before.quantity, type: 'ADJUSTMENT', reason: req.body.reason || 'Manual adjustment',
        branchId: req.branchId, user: req.user?.username, alert: true,
      });
      return { success: true, message: `Stock adjusted from ${before.quantity} to ${item.quantity} ${item.unit}.`, item };
    }, { once: req.form });
    res.status(200).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Get stock summary
// @route   GET /api/inventory/summary
exports.getStockSummary = async (req, res) => {
  try {
    const bFilter = { isActive: true };
    if (req.branchId) bFilter.branchId = req.branchId;
    const totalItems = await Inventory.countDocuments(bFilter);

    const lowStockItems = await Inventory.find(bFilter).lean();
    const lowStockCount = lowStockItems.filter((i) => Inventory.isLowStock(i)).length;

    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const expiredCount = await Inventory.countDocuments({
      ...bFilter,
      expiryDate: { $lt: now },
    });
    const expiringSoonCount = await Inventory.countDocuments({
      ...bFilter,
      expiryDate: { $gte: now, $lte: thirtyDays },
    });

    const totalValue = await Inventory.aggregate([
      { $match: bFilter },
      {
        $group: {
          _id: null,
          totalPurchaseValue: { $sum: { $multiply: [{ $ifNull: ['$purchasePricePerUnit', '$purchasePrice'] }, '$quantity'] } },
          totalSaleValue: { $sum: { $multiply: [{ $ifNull: ['$salePricePerUnit', '$salePrice'] }, '$quantity'] } },
        },
      },
    ]);

    const companyWise = await Inventory.aggregate([
      { $match: bFilter },
      {
        $group: {
          _id: '$companyName',
          itemCount: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalValue: { $sum: { $multiply: [{ $ifNull: ['$purchasePricePerUnit', '$purchasePrice'] }, '$quantity'] } },
        },
      },
      { $sort: { totalValue: -1 } },
    ]);

    res.status(200).json({
      success: true,
      summary: {
        totalItems,
        lowStockCount,
        expiredCount,
        expiringSoonCount,
        totalPurchaseValue: totalValue[0]?.totalPurchaseValue || 0,
        totalSaleValue: totalValue[0]?.totalSaleValue || 0,
        companyWise,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get expiry alerts
// @route   GET /api/inventory/expiry-alerts
exports.getExpiryAlerts = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const expQ = { isActive: true };
    if (req.branchId) expQ.branchId = req.branchId;

    const expired = await Inventory.find({
      ...expQ,
      expiryDate: { $lt: now },
    })
      .populate('company', 'name')
      .sort({ expiryDate: 1 });

    const expiringSoon = await Inventory.find({
      ...expQ,
      expiryDate: { $gte: now, $lte: thirtyDays },
    })
      .populate('company', 'name')
      .sort({ expiryDate: 1 });

    res.status(200).json({
      success: true,
      expired,
      expiringSoon,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get low stock alerts
// @route   GET /api/inventory/low-stock
exports.getLowStockAlerts = async (req, res) => {
  try {
    const lsQ = { isActive: true };
    if (req.branchId) lsQ.branchId = req.branchId;
    const items = await Inventory.find(lsQ)
      .populate('company', 'name')
      .lean();

    const lowStock = items.map(withStockFlags).filter((item) => item.isLowStock);

    res.status(200).json({
      success: true,
      count: lowStock.length,
      items: lowStock,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    What "Load register products" would change
// @route   GET /api/inventory/register
exports.getRegisterPlan = async (req, res) => {
  try {
    const { old, loaded } = await register.plan();
    res.json({ success: true, loaded: Boolean(loaded), total: register.total, old: old.map((o) => ({ name: o.productName, quantity: o.quantity })) });
  } catch (error) { sendError(res, error); }
};

// @desc    Show the register products in place of the old ones (hidden, not erased)
// @route   POST /api/inventory/register   { remove: how many old products the user saw and agreed to }
exports.loadRegister = async (req, res) => {
  try {
    if (req.user.role !== 'admin') throw httpError(403, 'Only the admin can do this.');
    const done = await saveAll(async () => {
      const { old, loaded } = await register.plan();
      if (loaded) throw httpError(400, 'The register products are already loaded.');
      if (Number(req.body.remove) !== old.length) throw httpError(409, 'The stock changed in the meantime. Please check the list again.');
      return register.load();
    });
    res.json({ success: true, message: `${done.added} products added, ${done.hidden} old products removed.`, ...done });
  } catch (error) { sendError(res, error); }
};
