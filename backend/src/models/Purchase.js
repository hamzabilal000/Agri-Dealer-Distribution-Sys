const mongoose = require('mongoose');
const { nextNumber } = require('../utils/numbering');

const purchaseItemSchema = new mongoose.Schema(
  {
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
    },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.01 },
    unit: { type: String, default: 'kg' },
    purchasePrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    returnedQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: true }
);

const purchaseSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    purchaseNumber: {
      type: String,
      unique: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    companyName: { type: String, required: true },

    items: [purchaseItemSchema],

    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },

    paymentMode: {
      type: String,
      enum: ['cash', 'bank_transfer', 'credit'],
      default: 'cash',
    },
    bankReference: { type: String, default: '' }, // for bank transfers
    payable: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payable',
      default: null,
    },

    status: {
      type: String,
      enum: ['pending', 'partial', 'paid', 'returned'],
      default: 'paid',
    },

    // payment history entries
    payments: [
      {
        amount: Number,
        mode: { type: String, enum: ['cash', 'bank_transfer'] },
        reference: String,
        date: { type: Date, default: Date.now },
        notes: String,
      },
    ],

    // return records
    returns: [
      {
        returnNumber: String,
        items: [
          {
            inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
            productName: String,
            quantity: Number,
            purchasePrice: Number,
            totalPrice: Number,
          },
        ],
        totalReturnAmount: Number,
        reason: String,
        adjustedFromPayable: { type: Boolean, default: false },
        returnedAt: { type: Date, default: Date.now },
      },
    ],

    notes: { type: String, default: '' },
    purchaseDate: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    collection: 'purchases',
  }
);

// Virtual: remainingAmount
purchaseSchema.virtual('remainingAmount').get(function () {
  const returned = (this.returns || []).reduce((s, r) => s + (r.totalReturnAmount || 0), 0);
  return Math.max(0, Math.round((this.totalAmount - this.discountAmount - returned - this.paidAmount) * 100) / 100);
});

purchaseSchema.set('toJSON', { virtuals: true });
purchaseSchema.set('toObject', { virtuals: true });

// Auto-generate purchase number
purchaseSchema.pre('save', async function () {
  if (!this.purchaseNumber) {
    this.purchaseNumber = await nextNumber({ model: 'Purchase', field: 'purchaseNumber', prefix: 'PO' });
  }
});

module.exports = mongoose.model('Purchase', purchaseSchema);
