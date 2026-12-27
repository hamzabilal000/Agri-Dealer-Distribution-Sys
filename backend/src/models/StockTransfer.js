const mongoose = require('mongoose');
const { nextNumber } = require('../utils/numbering');

const transferItemSchema = new mongoose.Schema({
  inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, default: 'pcs' },
}, { _id: true });

const stockTransferSchema = new mongoose.Schema(
  {
    transferNumber: { type: String, unique: true, index: true },
    sourceBranch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    sourceBranchName: { type: String, required: true },
    destinationBranch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    destinationBranchName: { type: String, required: true },
    items: [transferItemSchema],
    status: { type: String, enum: ['pending', 'in_transit', 'received', 'cancelled'], default: 'pending' },
    notes: { type: String, default: '' },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    receivedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'stock_transfers' }
);

stockTransferSchema.pre('save', async function () {
  if (!this.transferNumber) {
    this.transferNumber = await nextNumber({ model: 'StockTransfer', field: 'transferNumber', prefix: 'TRF' });
  }
});

module.exports = mongoose.model('StockTransfer', stockTransferSchema);
