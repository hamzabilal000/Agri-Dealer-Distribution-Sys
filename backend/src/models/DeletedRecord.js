const mongoose = require('mongoose');

// A full copy of a bill, saved just before the bill is deleted.
// It has the same _id as the bill, so two clicks can never make two copies.
const deletedRecordSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    number: { type: String, default: '' },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
    record: { type: mongoose.Schema.Types.Mixed, required: true },
    deletedBy: { type: String, default: '' },
    deletedAt: { type: Date, required: true },
  },
  { collection: 'deletedrecords' }
);

module.exports = mongoose.model('DeletedRecord', deletedRecordSchema);
