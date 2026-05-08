const mongoose = require('mongoose');

const stockLogSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      index: true,
    },
    productName: {
      type: String,
      required: true,
    },
    companyName: {
      type: String,
      default: '',
    },
    type: {
      type: String,
      enum: ['IN', 'OUT', 'ADJUSTMENT'],
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    previousQuantity: {
      type: Number,
      required: true,
    },
    newQuantity: {
      type: Number,
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    performedBy: {
      type: String,
      default: 'admin',
    },
  },
  {
    timestamps: true,
    collection: 'stocklogs',
  }
);

module.exports = mongoose.model('StockLog', stockLogSchema);
