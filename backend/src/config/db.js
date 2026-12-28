const mongoose = require('mongoose');
const { checkTransactions } = require('../utils/transaction');

const connectDatabase = async () => {
  try {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/GreenVault_75k';
    mongoose.set('strictQuery', false);
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB Connected: ${conn.connection.name} @ ${conn.connection.host}`);
    await checkTransactions();

    // ── Migration: drop old CashBook date-only unique index ──
    try {
      const db = conn.connection.db;
      const indexes = await db.collection('cashbook').indexes();
      const oldIdx = indexes.find(i => i.key?.date && !i.key?.branchId && i.unique);
      if (oldIdx) {
        await db.collection('cashbook').dropIndex(oldIdx.name);
        console.log('  ↳ Dropped old cashbook date-only unique index');
      }
    } catch { /* index doesn't exist, ignore */ }
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

module.exports = { connectDatabase };
