const mongoose = require('mongoose');

const exchangeRateSchema = new mongoose.Schema(
  {
    fromCurrency: { type: String, required: true, uppercase: true },
    toCurrency: { type: String, required: true, uppercase: true },
    rate: { type: Number, required: true, min: 0 },
    effectiveDate: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'exchange_rates' }
);

exchangeRateSchema.index({ fromCurrency: 1, toCurrency: 1, isActive: 1 });
module.exports = mongoose.model('ExchangeRate', exchangeRateSchema);
