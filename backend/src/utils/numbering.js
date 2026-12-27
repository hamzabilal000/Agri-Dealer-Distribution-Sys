const mongoose = require('mongoose');
const Counter = require('../models/Counter');

// Counting documents to make the next number breaks as soon as one is deleted
// (the next number already exists). A counter only ever goes up.
async function nextNumber({ model, field, prefix }) {
  const step = () => Counter.findByIdAndUpdate(prefix, { $inc: { seq: 1 } }, { new: true });

  let counter = await step();
  if (!counter) {
    // First use: continue from the highest number already in the database
    const last = await mongoose.model(model)
      .findOne({ [field]: new RegExp(`^${prefix}-\\d+$`) })
      .sort({ [field]: -1 })
      .collation({ locale: 'en', numericOrdering: true })
      .select(field)
      .lean();
    const seq = last ? Number(last[field].slice(prefix.length + 1)) : 0;
    try {
      await Counter.create({ _id: prefix, seq });
    } catch (error) {
      if (error.code !== 11000) throw error; // another request created it first
    }
    counter = await step();
  }
  return `${prefix}-${String(counter.seq).padStart(5, '0')}`;
}

module.exports = { nextNumber };
