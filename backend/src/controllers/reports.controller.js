const Sale = require('../models/Sale');
const Inventory = require('../models/Inventory');
const Purchase = require('../models/Purchase');
const Customer = require('../models/Customer');

// ── SALES REPORTS ──
exports.getSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, period, product, customer, company } = req.query;
    const match = {};
    if (req.branchId) match.branchId = req.branchId;
    if (startDate || endDate) { match.saleDate = {}; if (startDate) match.saleDate.$gte = new Date(startDate); if (endDate) match.saleDate.$lte = new Date(endDate); }
    if (customer) match.customer = require('mongoose').Types.ObjectId(customer);

    const sales = await Sale.find(match).sort({ saleDate: -1 }).lean({ virtuals: true });
    const totalSales = sales.reduce((s, sale) => s + sale.totalAmount, 0);
    const totalPaid = sales.reduce((s, sale) => s + sale.paidAmount, 0);
    const totalDiscount = sales.reduce((s, sale) => s + (sale.discountAmount || 0), 0);

    // Daily summary
    const dailyMap = {};
    for (const s of sales) {
      const day = new Date(s.saleDate).toISOString().split('T')[0];
      if (!dailyMap[day]) dailyMap[day] = { date: day, count: 0, total: 0, paid: 0 };
      dailyMap[day].count++; dailyMap[day].total += s.totalAmount; dailyMap[day].paid += s.paidAmount;
    }
    const dailySummary = Object.values(dailyMap).sort((a, b) => b.date.localeCompare(a.date));

    // Top products
    const productMap = {};
    for (const s of sales) {
      for (const it of s.items) {
        const k = it.productName;
        if (!productMap[k]) productMap[k] = { name: k, qtySold: 0, revenue: 0 };
        productMap[k].qtySold += it.quantity - (it.returnedQuantity || 0);
        productMap[k].revenue += it.lineTotal;
      }
    }
    const topProducts = Object.values(productMap).sort((a, b) => b.revenue - a.revenue).slice(0, 20);

    // Top customers
    const custMap = {};
    for (const s of sales) {
      const k = s.customerName;
      if (!custMap[k]) custMap[k] = { name: k, count: 0, total: 0 };
      custMap[k].count++; custMap[k].total += s.totalAmount;
    }
    const topCustomers = Object.values(custMap).sort((a, b) => b.total - a.total).slice(0, 20);

    res.json({ success: true, summary: { totalSales, totalPaid, totalDiscount, saleCount: sales.length }, dailySummary, topProducts, topCustomers });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── INVENTORY REPORT ──
exports.getInventoryReport = async (req, res) => {
  try {
    const invQ = { isActive: true };
    if (req.branchId) invQ.branchId = req.branchId;
    const items = await Inventory.find(invQ).lean({ virtuals: true });
    const now = new Date();
    const lowStock = items.filter(i => i.quantity <= i.lowStockThreshold);
    const expired = items.filter(i => i.expiryDate && new Date(i.expiryDate) < now);
    const expiringSoon = items.filter(i => { if (!i.expiryDate) return false; const d = new Date(i.expiryDate); return d > now && d - now < 30*24*60*60*1000; });

    // Best sellers from sales
    const saleQ = {};
    if (req.branchId) saleQ.branchId = req.branchId;
    const sales = await Sale.find(saleQ).lean();
    const prodSales = {};
    for (const s of sales) for (const it of s.items) {
      const k = it.inventory.toString();
      if (!prodSales[k]) prodSales[k] = { id: k, name: it.productName, qtySold: 0, revenue: 0 };
      prodSales[k].qtySold += it.quantity; prodSales[k].revenue += it.lineTotal;
    }
    const bestSellers = Object.values(prodSales).sort((a, b) => b.revenue - a.revenue).slice(0, 15);

    // Slow moving: items with no sales
    const soldIds = new Set(Object.keys(prodSales));
    const slowMoving = items.filter(i => !soldIds.has(i._id.toString())).slice(0, 15);

    const totalStockValue = items.reduce((s, i) => s + ((i.salePricePerUnit || i.salePrice || 0) * i.quantity), 0);
    const totalCostValue = items.reduce((s, i) => s + ((i.purchasePricePerUnit || i.purchasePrice || 0) * i.quantity), 0);

    res.json({ success: true, totalItems: items.length, totalStockValue, totalCostValue, lowStock, expired, expiringSoon, bestSellers, slowMoving });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ── FINANCIAL REPORT ──
exports.getFinancialReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const saleMatch = {}; const purchaseMatch = {};
    if (req.branchId) { saleMatch.branchId = req.branchId; purchaseMatch.branchId = req.branchId; }
    if (startDate || endDate) {
      saleMatch.saleDate = {}; purchaseMatch.purchaseDate = {};
      if (startDate) { saleMatch.saleDate.$gte = new Date(startDate); purchaseMatch.purchaseDate.$gte = new Date(startDate); }
      if (endDate) { saleMatch.saleDate.$lte = new Date(endDate); purchaseMatch.purchaseDate.$lte = new Date(endDate); }
    }

    const sales = await Sale.find(saleMatch).lean();
    const purchases = await Purchase.find(purchaseMatch).lean();

    const totalRevenue = sales.reduce((s, sale) => s + sale.totalAmount, 0);
    const totalCOGS = sales.reduce((s, sale) => { for (const it of sale.items) { const inv = it; s += (it.quantity - (it.returnedQuantity || 0)) * (it.salePricePerUnit * 0.7); } return s; }, 0);
    const totalPurchases = purchases.reduce((s, p) => s + (p.totalAmount - (p.discountAmount || 0)), 0);
    const grossProfit = totalRevenue - totalCOGS;

    // Company wise purchases
    const compMap = {};
    for (const p of purchases) { if (!compMap[p.companyName]) compMap[p.companyName] = { name: p.companyName, total: 0, count: 0 }; compMap[p.companyName].total += p.totalAmount; compMap[p.companyName].count++; }
    const companyWise = Object.values(compMap).sort((a, b) => b.total - a.total);

    // Customer wise
    const custMap = {};
    for (const s of sales) { if (!custMap[s.customerName]) custMap[s.customerName] = { name: s.customerName, total: 0, count: 0 }; custMap[s.customerName].total += s.totalAmount; custMap[s.customerName].count++; }
    const customerWise = Object.values(custMap).sort((a, b) => b.total - a.total);

    // Total receivable from ALL unpaid sales (linked + walk-in customers)
    const receivableAgg = await Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...(req.branchId ? { branchId: req.branchId } : {}) } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } } } },
    ]);
    const totalReceivable = Math.max(0, receivableAgg[0]?.total || 0);

    res.json({ success: true, totalRevenue, totalPurchases, grossProfit, totalReceivable, companyWise, customerWise, salesCount: sales.length, purchasesCount: purchases.length });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
