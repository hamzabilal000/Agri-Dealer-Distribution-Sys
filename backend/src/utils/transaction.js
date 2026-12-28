const { AsyncLocalStorage } = require('node:async_hooks');
const mongoose = require('mongoose');
const { httpError } = require('./httpError');

// Mongoose passes the session to every query inside connection.transaction() by itself
mongoose.set('transactionAsyncLocalStorage', true);

const running = new AsyncLocalStorage();
let supported = false;

// Only a replica set (Atlas always is one) has transactions. Called once, after connecting.
async function checkTransactions() {
  const info = await mongoose.connection.db.admin().command({ hello: 1 });
  supported = Boolean(info.setName) || info.msg === 'isdbgrid';
  if (!supported) {
    console.warn('⚠️  This MongoDB has no transactions (it is not a replica set). The app works, but if the server stops in the middle of saving, stock, bills, khata and cash may not match.');
  }
}

// The transaction this code runs in, or undefined
const currentTransaction = () => running.getStore();

const isTemporary = (error) => Boolean(error.hasErrorLabel?.('TransientTransactionError') || error.hasErrorLabel?.('UnknownTransactionCommitResult'));

/**
 * Saves everything that `work` changes, or nothing at all.
 *
 * MongoDB may run `work` again when two people save at the same moment, so inside it:
 *   - read the records again, never use one that was read outside
 *   - no Promise.all, and no catching of database errors
 *   - do not answer the screen; return the answer and send it after saveAll is done
 *
 * cash: the branch whose cash book may change. Its day is opened first, because opening it can meet
 *       a duplicate key error, and that would cancel the transaction.
 */
async function saveAll(work, { cash } = {}) {
  if (!supported) return work(); // same as before transactions, with the manual undo in the services
  const { openCashDay } = require('../services/cashbook.service');
  const store = { cashDay: cash === undefined ? null : await openCashDay(cash) };
  try {
    return await running.run(store, () => mongoose.connection.transaction(work, {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    }));
  } catch (error) {
    if (!isTemporary(error)) throw error;
    console.error('Transaction did not finish:', error);
    throw httpError(503, 'Could not save right now. Please try again.');
  }
}

module.exports = { checkTransactions, currentTransaction, saveAll };
