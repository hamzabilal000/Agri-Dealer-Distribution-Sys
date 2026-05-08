const StockLog = require('../models/StockLog');

// @desc    Get all stock logs
// @route   GET /api/stocklogs
exports.getStockLogs = async (req, res) => {
  try {
    const { inventory, company, type, page = 1, limit = 50 } = req.query;
    const query = {};
    if (req.branchId) query.branchId = req.branchId;
    if (inventory) query.inventory = inventory;
    if (company) query.company = company;
    if (type) query.type = type;

    const total = await StockLog.countDocuments(query);
    const logs = await StockLog.find(query)
      .populate('inventory', 'productName quantity unit')
      .populate('company', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.status(200).json({
      success: true, count: logs.length, total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page), logs,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get stock logs for specific item
exports.getItemLogs = async (req, res) => {
  try {
    const logs = await StockLog.find({ inventory: req.params.inventoryId })
      .sort({ createdAt: -1 }).limit(100);
    res.status(200).json({ success: true, logs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
