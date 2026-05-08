const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    company: { type: String, index: true },
    product_name: { type: String, index: true },
    active_ingredient: String,
    category: { type: String, index: true },
    target_crop: { type: String, index: true },
    target_issue: { type: String, index: true },
    avg_price_pkr: mongoose.Schema.Types.Mixed,
    stock_status: String,
  },
  {
    collection: 'products',
    strict: false,
    versionKey: false,
  }
);

module.exports = mongoose.model('Product', productSchema);
