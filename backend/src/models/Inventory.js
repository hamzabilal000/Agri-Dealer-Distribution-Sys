const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company is required'],
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      index: true,
    },
    productType: {
      type: String,
      trim: true,
      default: '',
    },
    // ── Variant / Packaging ──────────────────────────
    packagingSize: {
      type: String,
      trim: true,
      default: '',
      // e.g. "500ml", "1L", "250g", "1kg"
    },
    packagingForm: {
      type: String,
      enum: ['liquid', 'powder', 'granules', 'tablet', 'emulsion', 'other', ''],
      default: '',
    },
    // ─────────────────────────────────────────────────
    chemicalType: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    activeIngredient: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    targetCrops: {
      type: [String],
      default: [],
    },
    targetIssues: {
      type: [String],
      default: [],
    },
    dosePerAcreValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    dosePerAcreUnit: {
      type: String,
      enum: ['ml', 'grams', 'ltr', 'kg', 'bags', 'packets', ''],
      default: '',
    },
    applicationMethod: {
      type: String,
      trim: true,
      default: '',
    },
    safetyNotes: {
      type: String,
      trim: true,
      default: '',
    },
    batchNumber: {
      type: String,
      trim: true,
      default: '',
    },
    manufactureDate: {
      type: Date,
      default: null,
    },
    expiryDate: {
      type: Date,
      default: null,
      index: true,
    },
    // ── Per-Unit Pricing ─────────────────────────────
    purchasePricePerUnit: {
      type: Number,
      required: [true, 'Purchase price per unit is required'],
      min: [0, 'Price cannot be negative'],
    },
    salePricePerUnit: {
      type: Number,
      required: [true, 'Sale price per unit is required'],
      min: [0, 'Price cannot be negative'],
    },
    // ── Total Batch Pricing (auto-calculated or manual) ──
    purchasePrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    salePrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    // ─────────────────────────────────────────────────
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0, 'Quantity cannot be negative'],
      default: 0,
    },
    unit: {
      type: String,
      enum: ['kg', 'ltr', 'ml', 'bags', 'pcs', 'bottles', 'grams', 'packets'],
      default: 'pcs',
    },
    lowStockThreshold: {
      type: Number,
      default: 10,
      min: 0,
    },
    purchaseMode: {
      type: String,
      enum: ['credit', 'debit', 'both'],
      default: 'debit',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Products loaded from the shop's paper register (scripts/load-register.js)
    registerKey: { type: String, default: '', index: true },
    checkName: { type: Boolean, default: false }, // handwriting was hard to read
    hiddenByRegister: { type: Boolean, default: false },
    hiddenByUndo: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    collection: 'inventories',
  }
);

// A product with no stock and no price was only written down, never stocked. It is not "running low".
const isLowStock = (item) => item.quantity <= item.lowStockThreshold && !(item.quantity === 0 && !item.salePricePerUnit);
inventorySchema.statics.isLowStock = isLowStock;

// Virtual: isLowStock
inventorySchema.virtual('isLowStock').get(function () {
  return isLowStock(this);
});

// Virtual: isExpired
inventorySchema.virtual('isExpired').get(function () {
  if (!this.expiryDate) return false;
  return new Date() > this.expiryDate;
});

// Virtual: isExpiringSoon (within 30 days)
inventorySchema.virtual('isExpiringSoon').get(function () {
  if (!this.expiryDate) return false;
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  return this.expiryDate - new Date() < thirtyDays && this.expiryDate > new Date();
});

inventorySchema.set('toJSON', { virtuals: true });
inventorySchema.set('toObject', { virtuals: true });

// Text index
inventorySchema.index({ productName: 'text', chemicalType: 'text', activeIngredient: 'text', companyName: 'text' });

module.exports = mongoose.model('Inventory', inventorySchema);
