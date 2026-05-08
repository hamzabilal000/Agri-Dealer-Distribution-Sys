const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Payable = require('../models/Payable');
const Notification = require('../models/Notification');

const CUSTOMER_OVERDUE_DAYS = 30;
const COMPANY_OVERDUE_DAYS = 45;

async function runAlertChecks() {
  try {
    const now = new Date();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;

    // 1. Low stock alerts
    const allItems = await Inventory.find({ isActive: true }).lean();
    for (const item of allItems) {
      if (item.quantity <= item.lowStockThreshold) {
        const exists = await Notification.findOne({ type: 'low_stock', reference: item._id, isRead: false, isDismissed: false });
        if (!exists) {
          await Notification.create({ type: 'low_stock', category: 'stock_alert', title: 'Low Stock Alert', message: `${item.productName} is at ${item.quantity} ${item.unit} (threshold: ${item.lowStockThreshold})`, reference: item._id, referenceModel: 'Inventory', priority: item.quantity === 0 ? 'critical' : 'high', branchId: item.branchId || null });
        }
      }
    }

    // 2. Expiry alerts
    const expiryThreshold = new Date(now.getTime() + thirtyDays);
    const expiringItems = await Inventory.find({ isActive: true, expiryDate: { $ne: null, $lte: expiryThreshold } }).lean();
    for (const item of expiringItems) {
      const isExpired = new Date(item.expiryDate) < now;
      const exists = await Notification.findOne({ type: 'expiry', reference: item._id, isRead: false, isDismissed: false });
      if (!exists) {
        await Notification.create({ type: 'expiry', category: 'expiry_alert', title: isExpired ? 'Product Expired' : 'Expiry Warning', message: `${item.productName} ${isExpired ? 'has expired' : `expires on ${new Date(item.expiryDate).toLocaleDateString()}`}`, reference: item._id, referenceModel: 'Inventory', priority: isExpired ? 'critical' : 'high', dueDate: item.expiryDate, branchId: item.branchId || null });
      }
    }

    // 3. Customer payment due alerts
    const overdueCutoff = new Date(now.getTime() - CUSTOMER_OVERDUE_DAYS * 24 * 60 * 60 * 1000);
    const creditCustomers = await Customer.find({ outstandingBalance: { $gt: 0 }, isActive: true }).lean();
    for (const cust of creditCustomers) {
      // Check if they have sales older than the cutoff that are unpaid
      const Sale = require('../models/Sale');
      const oldUnpaid = await Sale.findOne({ customer: cust._id, status: { $in: ['credit', 'partial'] }, saleDate: { $lte: overdueCutoff } });
      if (oldUnpaid) {
        const exists = await Notification.findOne({ type: 'payment_due', reference: cust._id, isRead: false, isDismissed: false });
        if (!exists) {
          await Notification.create({ type: 'payment_due', category: 'payment_alert', title: 'Customer Payment Overdue', message: `${cust.name} has ₨${cust.outstandingBalance.toLocaleString()} outstanding for over ${CUSTOMER_OVERDUE_DAYS} days`, reference: cust._id, referenceModel: 'Customer', priority: 'high', metadata: { amount: cust.outstandingBalance, phone: cust.phone }, branchId: cust.branchId || null });
        }
      }
    }

    // 4. Company payment due alerts
    const companyOverdueCutoff = new Date(now.getTime() - COMPANY_OVERDUE_DAYS * 24 * 60 * 60 * 1000);
    const pendingPayables = await Payable.find({ status: { $in: ['pending', 'partial'] }, createdAt: { $lte: companyOverdueCutoff } }).lean();
    for (const p of pendingPayables) {
      const remaining = p.amount - (p.paidAmount || 0);
      if (remaining > 0) {
        const exists = await Notification.findOne({ type: 'company_payment_due', reference: p._id, isRead: false, isDismissed: false });
        if (!exists) {
          await Notification.create({ type: 'company_payment_due', category: 'payment_alert', title: 'Company Payment Overdue', message: `₨${remaining.toLocaleString()} owed to ${p.companyName} for over ${COMPANY_OVERDUE_DAYS} days`, reference: p._id, referenceModel: 'Payable', priority: 'medium', metadata: { amount: remaining, company: p.companyName }, branchId: p.branchId || null });
        }
      }
    }

    console.log(`✅ Alert check completed at ${now.toISOString()}`);
  } catch (err) {
    console.error('❌ Alert check error:', err.message);
  }
}

// Run every 6 hours
function startAlertScheduler() {
  runAlertChecks(); // Run once immediately
  setInterval(runAlertChecks, 6 * 60 * 60 * 1000);
  console.log('📢 Alert scheduler started (every 6 hours)');
}

module.exports = { runAlertChecks, startAlertScheduler };
