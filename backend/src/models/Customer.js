const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    name: { type: String, required: [true, 'Customer name is required'], trim: true, index: true },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    cnic: { type: String, trim: true, default: '' },
    type: { type: String, enum: ['walk-in', 'regular', 'dealer'], default: 'regular' },
    outstandingBalance: { type: Number, default: 0, min: 0 },
    totalPurchases: { type: Number, default: 0, min: 0 },
    creditLimit: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'customers' }
);

customerSchema.index({ name: 'text', phone: 'text' });
module.exports = mongoose.model('Customer', customerSchema);
