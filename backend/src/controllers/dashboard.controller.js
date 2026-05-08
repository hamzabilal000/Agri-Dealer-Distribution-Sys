const Inventory = require('../models/Inventory');
const Company = require('../models/Company');
const Payable = require('../models/Payable');
const Notification = require('../models/Notification');
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');

exports.getDashboardStats = async (req, res) => {
  try {
    // Branch filter helper
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;

    const totalCompanies = await Company.countDocuments({ isActive: true, ...bf });
    const totalProducts = await Inventory.countDocuments({ isActive: true, ...bf });
    const unreadNotifications = await Notification.countDocuments({ isRead: false, ...bf });
    const totalCustomers = await Customer.countDocuments({ isActive: true, ...bf });

    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // Today's date range
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const allItems = await Inventory.find({ isActive: true, ...bf }).lean();
    const lowStockCount = allItems.filter((i) => i.quantity <= i.lowStockThreshold).length;
    const expiredCount = allItems.filter((i) => i.expiryDate && new Date(i.expiryDate) < now).length;
    const expiringSoonCount = allItems.filter((i) => {
      if (!i.expiryDate) return false;
      const d = new Date(i.expiryDate);
      return d > now && d <= thirtyDays;
    }).length;

    const totalValue = await Inventory.aggregate([
      { $match: { isActive: true, ...bf } },
      {
        $group: {
          _id: null,
          value: {
            $sum: {
              $multiply: [
                { $ifNull: ['$salePricePerUnit', '$salePrice'] },
                '$quantity',
              ],
            },
          },
        },
      },
    ]);

    const pendingPayables = await Payable.aggregate([
      { $match: { status: { $ne: 'paid' }, ...bf } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$amount', '$paidAmount'] } } } },
    ]);

    // ── Total Receivable (from customers who owe) ──
    const receivableAgg = await Customer.aggregate([
      { $match: { outstandingBalance: { $gt: 0 }, ...bf } },
      { $group: { _id: null, total: { $sum: '$outstandingBalance' }, count: { $sum: 1 } } },
    ]);
    const totalReceivable = receivableAgg[0]?.total || 0;
    const receivableCustomerCount = receivableAgg[0]?.count || 0;

    // ── Also check from sales directly (in case customer outstandingBalance is stale) ──
    const salesReceivable = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...bf } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
    ]);
    const totalReceivableFromSales = salesReceivable[0]?.total || 0;
    // Use whichever is higher to ensure we don't show 0 incorrectly
    const actualReceivable = Math.max(totalReceivable, totalReceivableFromSales);

    // ── Today's Sales ──
    const todaySalesAgg = await Sale.aggregate([
      { $match: { saleDate: { $gte: todayStart, $lte: todayEnd }, ...bf } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 }, cashCollected: { $sum: '$paidAmount' } } },
    ]);
    const todaySales = todaySalesAgg[0]?.total || 0;
    const todaySalesCount = todaySalesAgg[0]?.count || 0;
    const todayCashCollected = todaySalesAgg[0]?.cashCollected || 0;

    // ── Total All-time Sales ──
    const allTimeSalesAgg = await Sale.aggregate([
      { $match: { ...bf } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]);
    const totalSalesAllTime = allTimeSalesAgg[0]?.total || 0;

    // ── Recent Sales (last 5) ──
    const recentSales = await Sale.find(bf)
      .sort({ createdAt: -1 })
      .limit(5)
      .select('invoiceNumber customerName totalAmount paidAmount status saleDate paymentMode')
      .lean({ virtuals: true });

    // ── Top Owing Customers ──
    const topOwingCustomers = await Customer.find({ outstandingBalance: { $gt: 0 }, isActive: true, ...bf })
      .sort({ outstandingBalance: -1 })
      .limit(5)
      .select('name phone outstandingBalance')
      .lean();

    const recentLogs = await require('../models/StockLog').find(bf)
      .sort({ createdAt: -1 }).limit(5).lean();

    res.status(200).json({
      success: true,
      stats: {
        totalCompanies, totalProducts, totalCustomers, lowStockCount,
        expiredCount, expiringSoonCount, unreadNotifications,
        totalStockValue: totalValue[0]?.value || 0,
        pendingPayables: pendingPayables[0]?.total || 0,
        totalReceivable: actualReceivable,
        receivableCustomerCount,
        todaySales,
        todaySalesCount,
        todayCashCollected,
        totalSalesAllTime,
        recentSales,
        topOwingCustomers,
        recentActivity: recentLogs,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
