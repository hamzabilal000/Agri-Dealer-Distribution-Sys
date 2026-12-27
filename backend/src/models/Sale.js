const mongoose = require('mongoose');
const { nextNumber } = require('../utils/numbering');

const saleItemSchema = new mongoose.Schema({
  inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
  productName: { type: String, required: true },
  packagingSize: { type: String, default: '' },
  quantity: { type: Number, required: true, min: 0.01 },
  unit: { type: String, default: 'pcs' },
  salePricePerUnit: { type: Number, required: true, min: 0 },
  discountPerUnit: { type: Number, default: 0, min: 0 },
  costPricePerUnit: { type: Number, default: null }, // cost on the day of sale, for real profit
  lineTotal: { type: Number, required: true, min: 0 },
  returnedQuantity: { type: Number, default: 0, min: 0 },
}, { _id: true });

const saleSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    invoiceNumber: { type: String, unique: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, default: 'Walk-in Customer' },
    customerPhone: { type: String, default: '' },
    items: [saleItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    paymentMode: { type: String, enum: ['cash', 'credit', 'partial', 'bank_transfer'], default: 'cash' },
    bankReference: { type: String, default: '' },
    status: { type: String, enum: ['paid', 'partial', 'credit', 'returned'], default: 'paid' },
    payments: [{
      amount: Number,
      mode: { type: String, enum: ['cash', 'bank_transfer'] },
      reference: String,
      date: { type: Date, default: Date.now },
      notes: String,
    }],
    returns: [{
      returnNumber: String,
      items: [{ inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' }, productName: String, quantity: Number, salePricePerUnit: Number, lineTotal: Number }],
      totalReturnAmount: Number,
      reason: String,
      returnedAt: { type: Date, default: Date.now },
    }],
    notes: { type: String, default: '' },
    saleDate: { type: Date, default: Date.now, index: true },
    saveCustomerRecord: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'sales' }
);

saleSchema.virtual('remainingAmount').get(function () {
  return Math.max(0, this.totalAmount - this.paidAmount);
});
saleSchema.set('toJSON', { virtuals: true });
saleSchema.set('toObject', { virtuals: true });

saleSchema.pre('save', async function () {
  if (!this.invoiceNumber) {
    this.invoiceNumber = await nextNumber({ model: 'Sale', field: 'invoiceNumber', prefix: 'INV' });
  }
});

module.exports = mongoose.model('Sale', saleSchema);
