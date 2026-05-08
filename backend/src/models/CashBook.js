const mongoose = require('mongoose');

const cashBookSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    date: { type: Date, required: true, index: true },
    openingBalance: { type: Number, default: 0 },
    cashIn: { type: Number, default: 0 },
    cashOut: { type: Number, default: 0 },
    closingBalance: { type: Number, default: 0 },
    entries: [{
      type: { type: String, enum: ['sale', 'purchase', 'collection', 'payment', 'expense', 'adjustment'] },
      description: String,
      amount: Number,
      direction: { type: String, enum: ['in', 'out'] },
      reference: String,
      referenceModel: String,
      referenceId: { type: mongoose.Schema.Types.ObjectId },
      time: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true, collection: 'cashbook' }
);

cashBookSchema.index({ date: 1, branchId: 1 }, { unique: true });
module.exports = mongoose.model('CashBook', cashBookSchema);
