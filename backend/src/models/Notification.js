const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['low_stock', 'expiry', 'payment_due', 'company_payment_due', 'payment_received', 'system', 'transfer', 'info'],
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['stock_alert', 'expiry_alert', 'payment_alert', 'system'],
      default: 'system',
      index: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    reference: { type: mongoose.Schema.Types.ObjectId, refPath: 'referenceModel' },
    referenceModel: { type: String, enum: ['Inventory', 'Company', 'Payable', 'Customer', 'Sale', 'Branch', 'StockTransfer'] },
    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true, default: null },
    isRead: { type: Boolean, default: false },
    isDismissed: { type: Boolean, default: false },
    dueDate: { type: Date, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'notifications' }
);

notificationSchema.index({ isRead: 1, isDismissed: 1, createdAt: -1 });
module.exports = mongoose.model('Notification', notificationSchema);
