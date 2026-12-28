const CashBook = require('../models/CashBook');
const { businessDate } = require('../utils/dates');
const { currentTransaction } = require('../utils/transaction');

async function openCashDay(branchId) {
  const date = businessDate();
  const key = { date, branchId: branchId || null };
  if (await CashBook.exists(key)) return key;
  const prev = await CashBook.findOne({ date: { $lt: date }, branchId: branchId || null }).sort({ date: -1 }).lean();
  const opening = prev?.closingBalance || 0;
  try {
    await CashBook.create({ ...key, openingBalance: opening, closingBalance: opening });
  } catch (error) {
    if (error.code !== 11000) throw error; // another request opened the day first
  }
  return key;
}

// The only place that writes to the cash book. amount > 0 is cash in, amount < 0 is cash out.
async function postCash({ type, description, amount, reference = '', referenceModel, referenceId, branchId }) {
  const value = Math.round(Number(amount) * 100) / 100;
  if (!value) return;
  const transaction = currentTransaction();
  // In a transaction the day is already open. Opening it here could cancel everything.
  if (transaction && !transaction.cashDay) throw new Error('saveAll needs { cash: branchId } for an action that uses the cash book');
  const key = transaction ? transaction.cashDay : await openCashDay(branchId);
  await CashBook.updateOne(key, {
    $push: {
      entries: {
        type, description, amount: Math.abs(value), direction: value > 0 ? 'in' : 'out',
        reference, referenceModel, referenceId, time: new Date(),
      },
    },
    $inc: {
      cashIn: value > 0 ? value : 0,
      cashOut: value < 0 ? -value : 0,
      closingBalance: value,
    },
  });
}

module.exports = { openCashDay, postCash };
