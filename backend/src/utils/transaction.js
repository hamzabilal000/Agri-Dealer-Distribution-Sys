const { AsyncLocalStorage } = require('node:async_hooks');
const mongoose = require('mongoose');
const { httpError } = require('./httpError');
const { forget, isSameForm, saveOnce, waitForFirst } = require('./savedRequest');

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
 * once: from the onlyOnce middleware. The same form a second time changes nothing and gets the first answer.
 * status: the status of the answer, kept for that second time.
 */
async function saveAll(work, { cash, once, status = 200 } = {}) {
  const save = once ? () => saveOnce(once, status, work) : work;
  try {
    return await (supported ? inTransaction(save, cash) : withoutTransaction(save, once));
  } catch (error) {
    if (once && isSameForm(error, once)) return waitForFirst(once);
    throw error;
  }
}

// A normal local MongoDB: same as before transactions, with the manual undo in the services
async function withoutTransaction(save, once) {
  try {
    return await save();
  } catch (error) {
    if (once && !isSameForm(error, once)) await forget(once); // nothing was saved, so the same form may try again
    throw error;
  }
}

async function inTransaction(save, cash) {
  const { openCashDay } = require('../services/cashbook.service');
  const store = { cashDay: cash === undefined ? null : await openCashDay(cash) };
  try {
    return await running.run(store, () => mongoose.connection.transaction(save, {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    }));
  } catch (error) {
    if (!isTemporary(error)) throw error;
    console.error('Transaction did not finish:', error);
    throw httpError(503, 'Could not save right now. Please try again.');
  }
}

module.exports = { checkTransactions, currentTransaction, saveAll };
