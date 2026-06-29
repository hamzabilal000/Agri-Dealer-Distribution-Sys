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

    // Today's date range in PKT (UTC+5)
    const pktOffset = 5 * 60 * 60 * 1000;
    const nowPKT = new Date(now.getTime() + pktOffset);
    const todayStart = new Date(Date.UTC(nowPKT.getUTCFullYear(), nowPKT.getUTCMonth(), nowPKT.getUTCDate()) - pktOffset);
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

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

    // ── Total Receivable (ALL unpaid sales — linked + walk-in customers) ──
    const receivableAgg = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...bf } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } }, count: { $sum: 1 } } },
    ]);
    const actualReceivable = Math.max(0, receivableAgg[0]?.total || 0);
    // Count unique customers/walk-in names
    const receivableNamesAgg = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...bf } },
      { $addFields: { ownerKey: { $ifNull: ['$customer', '$customerName'] } } },
      { $group: { _id: '$ownerKey' } },
      { $count: 'count' },
    ]);
    const receivableCustomerCount = receivableNamesAgg[0]?.count || 0;

    // ── Top Owing (linked customers + walk-in names) ──
    // First get linked customers
    const topOwingLinked = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, customer: { $ne: null }, ...bf } },
      { $group: { _id: '$customer', totalOwed: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
      { $match: { totalOwed: { $gt: 0 } } },
      { $sort: { totalOwed: -1 } },
      { $limit: 5 },
    ]);
    // Then walk-in customers
    const topOwingWalkin = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, customer: null, ...bf } },
      { $group: { _id: '$customerName', totalOwed: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } }, phone: { $first: '$customerPhone' } } },
      { $match: { totalOwed: { $gt: 0 } } },
      { $sort: { totalOwed: -1 } },
      { $limit: 5 },
    ]);

    const topOwingCustomers = [];
    for (const entry of topOwingLinked) {
      const c = await Customer.findById(entry._id).select('name phone').lean();
      if (c) topOwingCustomers.push({ ...c, outstandingBalance: entry.totalOwed });
    }
    for (const entry of topOwingWalkin) {
      topOwingCustomers.push({ _id: `walkin_${entry._id}`, name: entry._id || 'Walk-in Customer', phone: entry.phone || '', outstandingBalance: entry.totalOwed });
    }
    topOwingCustomers.sort((a, b) => b.outstandingBalance - a.outstandingBalance);
    topOwingCustomers.splice(5); // keep top 5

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
