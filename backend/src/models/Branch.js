const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Branch name is required'], trim: true, unique: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    manager: { type: String, trim: true, default: '' },
    baseCurrency: { type: String, default: 'PKR', enum: ['PKR', 'USD', 'AED', 'GBP', 'EUR'] },
    isActive: { type: Boolean, default: true },
    isMain: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'branches' }
);

module.exports = mongoose.model('Branch', branchSchema);
