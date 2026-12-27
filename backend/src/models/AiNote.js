const mongoose = require('mongoose');

// What AI Help learned from its users. A new word is used only after the owner approves it.
const aiNoteSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['word', 'wrong'], required: true },
    phrase: { type: String, trim: true, lowercase: true, maxlength: 80, default: '' }, // the local word
    problem: { type: String, trim: true, maxlength: 80, default: '' }, // what the user said it means
    question: { type: String, maxlength: 500, default: '' }, // the message it came from
    answer: { type: String, maxlength: 500, default: '' }, // for "wrong": what AI Help had said
    status: { type: String, enum: ['new', 'approved', 'rejected'], default: 'new', index: true },
    count: { type: Number, default: 0 },
    askedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'ai_notes' }
);

aiNoteSchema.index({ kind: 1, phrase: 1, problem: 1 });

module.exports = mongoose.model('AiNote', aiNoteSchema);
