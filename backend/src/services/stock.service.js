const Inventory = require('../models/Inventory');
const StockLog = require('../models/StockLog');
const Notification = require('../models/Notification');
const { httpError } = require('../utils/httpError');
const { currentTransaction } = require('../utils/transaction');

const isExpired = (item) => Boolean(item.expiryDate) && new Date(item.expiryDate) < new Date();

// .lean() results do not carry the schema virtuals, so add the flags by hand
function withStockFlags(item) {
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const expired = isExpired(item);
  return {
    ...item,
    isLowStock: Inventory.isLowStock(item),
    isExpired: expired,
    isExpiringSoon: Boolean(item.expiryDate) && !expired && new Date(item.expiryDate) - new Date() < thirtyDays,
  };
}

// The only place that changes a quantity. One atomic update, so two bills at the
// same moment can never sell the same bottle or push the stock below zero.
async function moveStock({ inventoryId, change, reason, branchId, type, user, alert = false }) {
  const delta = Number(change);
  if (!Number.isFinite(delta)) throw httpError(400, 'Valid quantity is required.');
  if (delta === 0) return Inventory.findById(inventoryId);

  const filter = { _id: inventoryId };
  if (delta < 0) filter.quantity = { $gte: -delta };
  const item = await Inventory.findOneAndUpdate(filter, { $inc: { quantity: delta } }, { new: true });
  if (!item) {
    const found = await Inventory.findById(inventoryId).lean();
    if (!found) throw httpError(404, 'Product not found.');
    throw httpError(400, `Insufficient stock for ${found.productName}. Available: ${found.quantity}`);
  }

  await StockLog.create({
    inventory: item._id, company: item.company, productName: item.productName, companyName: item.companyName,
    type: type || (delta > 0 ? 'IN' : 'OUT'), quantity: Math.abs(delta),
    previousQuantity: item.quantity - delta, newQuantity: item.quantity, reason: reason || '',
    performedBy: user || 'admin', branchId: branchId || item.branchId || null,
  });

  if (alert && Inventory.isLowStock(item)) {
    const open = await Notification.exists({ type: 'low_stock', reference: item._id, isRead: false, isDismissed: false });
    if (!open) {
      await Notification.create({
        type: 'low_stock', category: 'stock_alert', title: 'Low Stock Alert', priority: item.quantity === 0 ? 'critical' : 'high',
        message: `${item.productName} is at ${item.quantity} ${item.unit} (threshold: ${item.lowStockThreshold}).`,
        reference: item._id, referenceModel: 'Inventory', branchId: item.branchId || null,
      });
    }
  }
  return item;
}

// Several moves that must all work. If one fails, the transaction cancels the others.
// Without a transaction (a normal local MongoDB) the ones already done are put back by hand.
async function moveStockAll(moves) {
  const done = [];
  try {
    for (const move of moves) {
      await moveStock(move);
      done.push(move);
    }
  } catch (error) {
    if (currentTransaction()) throw error;
    for (const move of done.reverse()) {
      await moveStock({ ...move, change: -move.change, type: undefined, alert: false, reason: `Undo: ${move.reason}` });
    }
    throw error;
  }
}

module.exports = { isExpired, withStockFlags, moveStock, moveStockAll };
