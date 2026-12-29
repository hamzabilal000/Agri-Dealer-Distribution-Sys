const Inventory = require('../models/Inventory');
const Company = require('../models/Company');
const Payable = require('../models/Payable');
const Notification = require('../models/Notification');
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const StockLog = require('../models/StockLog');

exports.getDashboardStats = async (req, res) => {
  try {
    // Branch filter helper
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;

    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // Today's date range in PKT (UTC+5)
    const pktOffset = 5 * 60 * 60 * 1000;
    const nowPKT = new Date(now.getTime() + pktOffset);
    const todayStart = new Date(Date.UTC(nowPKT.getUTCFullYear(), nowPKT.getUTCMonth(), nowPKT.getUTCDate()) - pktOffset);
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

    const unpaid = { status: { $in: ['credit', 'partial'] }, ...bf };
    const owed = { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } };
    const top5 = [{ $match: { totalOwed: { $gt: 0 } } }, { $sort: { totalOwed: -1 } }, { $limit: 5 }];

    // On the live website each question to the database takes about 0.3 s,
    // so ask everything together and not one after another.
    const [
      totalCompanies, totalProducts, unreadNotifications, totalCustomers,
      allItems, totalValue, pendingPayables,
      receivableAgg, receivableNamesAgg, topOwingLinked, topOwingWalkin,
      todaySalesAgg, allTimeSalesAgg, recentSales, recentLogs,
    ] = await Promise.all([
      Company.countDocuments({ isActive: true, ...bf }),
      Inventory.countDocuments({ isActive: true, ...bf }),
      Notification.countDocuments({ isRead: false, ...bf }),
      Customer.countDocuments({ isActive: true, ...bf }),
      Inventory.find({ isActive: true, ...bf }).lean(),
      Inventory.aggregate([
        { $match: { isActive: true, ...bf } },
        { $group: { _id: null, value: { $sum: { $multiply: [{ $ifNull: ['$salePricePerUnit', '$salePrice'] }, '$quantity'] } } } },
      ]),
      Payable.aggregate([
        { $match: { status: { $ne: 'paid' }, ...bf } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$amount', '$paidAmount'] } } } },
      ]),
      // Money to receive: all unpaid sales, saved customers and walk-in names
      Sale.aggregate([
        { $match: unpaid },
        { $group: { _id: null, total: owed } },
      ]),
      Sale.aggregate([
        { $match: unpaid },
        { $group: { _id: { $ifNull: ['$customer', '$customerName'] } } },
        { $count: 'count' },
      ]),
      // Who owes the most: saved customers, with their name and phone
      Sale.aggregate([
        { $match: { ...unpaid, customer: { $ne: null } } },
        { $group: { _id: '$customer', totalOwed: owed } },
        ...top5,
        { $lookup: { from: Customer.collection.name, localField: '_id', foreignField: '_id', as: 'who' } },
        { $unwind: '$who' },
        { $project: { name: '$who.name', phone: '$who.phone', outstandingBalance: '$totalOwed' } },
      ]),
      // and walk-in names
      Sale.aggregate([
        { $match: { ...unpaid, customer: null } },
        { $group: { _id: '$customerName', totalOwed: owed, phone: { $first: '$customerPhone' } } },
        ...top5,
      ]),
      Sale.aggregate([
        { $match: { saleDate: { $gte: todayStart, $lte: todayEnd }, ...bf } },
        { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 }, cashCollected: { $sum: '$paidAmount' } } },
      ]),
      Sale.aggregate([
        { $match: { ...bf } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Sale.find(bf)
        .sort({ createdAt: -1 })
        .limit(5)
        .select('invoiceNumber customerName totalAmount paidAmount status saleDate paymentMode')
        .lean({ virtuals: true }),
      StockLog.find(bf).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    const lowStockCount = allItems.filter((i) => Inventory.isLowStock(i)).length;
    const expiredCount = allItems.filter((i) => i.expiryDate && new Date(i.expiryDate) < now).length;
    const expiringSoonCount = allItems.filter((i) => {
      if (!i.expiryDate) return false;
      const d = new Date(i.expiryDate);
      return d > now && d <= thirtyDays;
    }).length;

    const topOwingCustomers = [
      ...topOwingLinked,
      ...topOwingWalkin.map((entry) => ({
        _id: `walkin_${entry._id}`,
        name: entry._id || 'Walk-in Customer',
        phone: entry.phone || '',
        outstandingBalance: entry.totalOwed,
      })),
    ].sort((x, y) => y.outstandingBalance - x.outstandingBalance).slice(0, 5);

    res.status(200).json({
      success: true,
      stats: {
        totalCompanies, totalProducts, totalCustomers, lowStockCount,
        expiredCount, expiringSoonCount, unreadNotifications,
        totalStockValue: totalValue[0]?.value || 0,
        pendingPayables: pendingPayables[0]?.total || 0,
        totalReceivable: Math.max(0, receivableAgg[0]?.total || 0),
        receivableCustomerCount: receivableNamesAgg[0]?.count || 0,
        todaySales: todaySalesAgg[0]?.total || 0,
        todaySalesCount: todaySalesAgg[0]?.count || 0,
        todayCashCollected: todaySalesAgg[0]?.cashCollected || 0,
        totalSalesAllTime: allTimeSalesAgg[0]?.total || 0,
        recentSales,
        topOwingCustomers,
        recentActivity: recentLogs,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
