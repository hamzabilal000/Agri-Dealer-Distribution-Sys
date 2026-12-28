const mongoose = require('mongoose');

// One row for every form that was saved, with the answer it got. The _id is the random id of the form,
// so the database itself refuses the same form twice.
const savedRequestSchema = new mongoose.Schema(
  {
    _id: { type: String },
    action: { type: String, required: true },
    status: { type: Number, default: null },
    answer: { type: mongoose.Schema.Types.Mixed, default: null }, // empty while it is still being saved
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }, // a retry comes in minutes, not months
  },
  { collection: 'savedrequests', versionKey: false, minimize: false }
);

module.exports = mongoose.model('SavedRequest', savedRequestSchema);
