const Sale = require('../models/Sale');
const Customer = require('../models/Customer');

// Khata balance is always worked out from the unpaid bills, never by adding and subtracting
async function refreshCustomer(customerId) {
  if (!customerId) return 0;
  const [agg] = await Sale.aggregate([
    { $match: { customer: customerId } },
    {
      $group: {
        _id: null,
        purchases: { $sum: '$totalAmount' },
        owed: { $sum: { $cond: [{ $in: ['$status', ['credit', 'partial']] }, { $subtract: ['$totalAmount', '$paidAmount'] }, 0] } },
      },
    },
  ]);
  const outstandingBalance = Math.max(0, agg?.owed || 0);
  await Customer.findByIdAndUpdate(customerId, { outstandingBalance, totalPurchases: agg?.purchases || 0 });
  return outstandingBalance;
}

module.exports = { refreshCustomer };
