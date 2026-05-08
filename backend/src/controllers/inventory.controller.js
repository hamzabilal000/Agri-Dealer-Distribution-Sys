const Inventory = require('../models/Inventory');
const StockLog = require('../models/StockLog');
const Payable = require('../models/Payable');
const Notification = require('../models/Notification');
const Company = require('../models/Company');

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
      page = 1,
      limit = 50,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const query = { isActive: true };
    if (req.branchId) query.branchId = req.branchId;

    if (search) {
      query.$or = [
        { productName: { $regex: search, $options: 'i' } },
        { chemicalType: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { batchNumber: { $regex: search, $options: 'i' } },
      ];
    }

    if (company) query.company = company;
    if (chemicalType) query.chemicalType = { $regex: chemicalType, $options: 'i' };

    let items = await Inventory.find(query)
      .populate('company', 'name')
      .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
      .lean({ virtuals: true });

    // Post-query filters for virtuals
    if (lowStock === 'true') {
      items = items.filter((item) => item.quantity <= item.lowStockThreshold);
    }
    if (expired === 'true') {
      items = items.filter((item) => item.expiryDate && new Date() > new Date(item.expiryDate));
    }
    if (expiringSoon === 'true') {
      const thirtyDays = 30 * 24 * 60 * 60 * 1000;
      items = items.filter((item) => {
        if (!item.expiryDate) return false;
        const expDate = new Date(item.expiryDate);
        return expDate > new Date() && expDate - new Date() < thirtyDays;
      });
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
    // Get company name from company ID
    const companyDoc = await Company.findById(req.body.company);
    if (!companyDoc) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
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
    if (item.quantity <= item.lowStockThreshold) {
      await Notification.create({
        type: 'low_stock',
        title: 'Low Stock Alert',
        message: `${item.productName} is below threshold (${item.quantity} ${item.unit} remaining).`,
        reference: item._id,
        referenceModel: 'Inventory',
        branchId: req.branchId || null,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Inventory item added successfully.',
      item,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update inventory item
// @route   PUT /api/inventory/:id
exports.updateInventory = async (req, res) => {
  try {
    const existing = await Inventory.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }

    // If company changed, update companyName
    let newCompanyName = existing.companyName;
    if (req.body.company && req.body.company !== existing.company.toString()) {
      const companyDoc = await Company.findById(req.body.company);
      if (companyDoc) {
        req.body.companyName = companyDoc.name;
        newCompanyName = companyDoc.name;
      }
    }

    // Capture old values for comparison
    const oldPurchaseMode = existing.purchaseMode;
    const oldPricePerUnit = existing.purchasePricePerUnit || existing.purchasePrice || 0;
    const oldQty = existing.quantity;
    const oldTotalCost = oldPricePerUnit * oldQty;

    const item = await Inventory.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    // Calculate new total cost
    const newPricePerUnit = item.purchasePricePerUnit || item.purchasePrice || 0;
    const newQty = item.quantity;
    const newTotalCost = newPricePerUnit * newQty;
    const newPurchaseMode = item.purchaseMode;

    // ── Sync linked payable ──────────────────────────────────────
    const linkedPayable = await Payable.findOne({ inventory: item._id });

    if (newPurchaseMode === 'credit' || newPurchaseMode === 'both') {
      if (linkedPayable) {
        // Update existing payable with new amount
        const paidSoFar = linkedPayable.paidAmount || 0;
        linkedPayable.amount = newTotalCost;
        linkedPayable.companyName = newCompanyName;
        linkedPayable.company = item.company;
        linkedPayable.description = `Credit purchase: ${item.productName} - ${item.quantity} ${item.unit}`;
        // Recalculate status
        if (paidSoFar >= newTotalCost) linkedPayable.status = 'paid';
        else if (paidSoFar > 0) linkedPayable.status = 'partial';
        else linkedPayable.status = 'pending';
        await linkedPayable.save();
      } else {
        // Create new payable (mode changed to credit)
        await Payable.create({
          company: item.company,
          companyName: newCompanyName,
          inventory: item._id,
          amount: newTotalCost,
          description: `Credit purchase: ${item.productName} - ${item.quantity} ${item.unit}`,
        });
      }
    } else {
      // Purchase mode is now debit — remove linked payable if exists and unpaid
      if (linkedPayable && linkedPayable.paidAmount === 0) {
        await Payable.findByIdAndDelete(linkedPayable._id);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Inventory item updated successfully.',
      item,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete inventory item
// @route   DELETE /api/inventory/:id
exports.deleteInventory = async (req, res) => {
  try {
    const item = await Inventory.findByIdAndDelete(req.params.id);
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
    const { quantity, reason = '' } = req.body;
    if (!quantity || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Valid quantity is required.' });
    }

    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }

    const previousQty = item.quantity;
    item.quantity += quantity;
    await item.save();

    await StockLog.create({
      inventory: item._id,
      company: item.company,
      productName: item.productName,
      companyName: item.companyName,
      type: 'IN',
      quantity,
      previousQuantity: previousQty,
      newQuantity: item.quantity,
      reason,
      branchId: req.branchId || null,
    });

    res.status(200).json({
      success: true,
      message: `Stock IN: +${quantity} ${item.unit}. New quantity: ${item.quantity}`,
      item,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Stock OUT
// @route   POST /api/inventory/:id/stock-out
exports.stockOut = async (req, res) => {
  try {
    const { quantity, reason = '' } = req.body;
    if (!quantity || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Valid quantity is required.' });
    }

    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }

    if (quantity > item.quantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available: ${item.quantity} ${item.unit}`,
      });
    }

    const previousQty = item.quantity;
    item.quantity -= quantity;
    await item.save();

    await StockLog.create({
      inventory: item._id,
      company: item.company,
      productName: item.productName,
      companyName: item.companyName,
      type: 'OUT',
      quantity,
      previousQuantity: previousQty,
      newQuantity: item.quantity,
      reason,
      branchId: req.branchId || null,
    });

    // Check low stock
    if (item.quantity <= item.lowStockThreshold) {
      await Notification.create({
        type: 'low_stock',
        title: 'Low Stock Alert',
        message: `${item.productName} is now at ${item.quantity} ${item.unit} (threshold: ${item.lowStockThreshold}).`,
        reference: item._id,
        referenceModel: 'Inventory',
        branchId: req.branchId || null,
      });
    }

    res.status(200).json({
      success: true,
      message: `Stock OUT: -${quantity} ${item.unit}. New quantity: ${item.quantity}`,
      item,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Manual stock adjustment
// @route   POST /api/inventory/:id/adjust
exports.adjustStock = async (req, res) => {
  try {
    const { newQuantity, reason = 'Manual adjustment' } = req.body;
    if (newQuantity === undefined || newQuantity < 0) {
      return res.status(400).json({ success: false, message: 'Valid new quantity is required.' });
    }

    const item = await Inventory.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found.' });
    }

    const previousQty = item.quantity;
    const difference = newQuantity - previousQty;
    item.quantity = newQuantity;
    await item.save();

    await StockLog.create({
      inventory: item._id,
      company: item.company,
      productName: item.productName,
      companyName: item.companyName,
      type: 'ADJUSTMENT',
      quantity: Math.abs(difference),
      previousQuantity: previousQty,
      newQuantity: item.quantity,
      reason,
      branchId: req.branchId || null,
    });

    res.status(200).json({
      success: true,
      message: `Stock adjusted from ${previousQty} to ${newQuantity} ${item.unit}.`,
      item,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
    const lowStockCount = lowStockItems.filter((i) => i.quantity <= i.lowStockThreshold).length;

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
      .lean({ virtuals: true });

    const lowStock = items.filter((item) => item.quantity <= item.lowStockThreshold);

    res.status(200).json({
      success: true,
      count: lowStock.length,
      items: lowStock,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
