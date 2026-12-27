const mongoose = require('mongoose');

// One row per number series (invoices, purchases, transfers)
const counterSchema = new mongoose.Schema(
  { _id: String, seq: { type: Number, default: 0 } },
  { collection: 'counters', versionKey: false }
);

module.exports = mongoose.model('Counter', counterSchema);
