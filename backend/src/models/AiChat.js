const mongoose = require('mongoose');

// One row for each question in AI Help and its answer, so the owner can see what was asked.
// Never a photo: the database is small. A row deletes itself after 1 year.
const text = (maxlength) => ({ type: String, default: '', maxlength });

const aiChatSchema = new mongoose.Schema(
  {
    createdAt: { type: Date, default: Date.now, expires: 365 * 24 * 60 * 60 },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
    chatId: text(64),
    question: text(2000),
    reply: text(2000),
    lang: text(10), // en, roman or ur
    photo: { type: Boolean, default: false },
    photoSaid: text(500), // what the photo models said
    crop: text(80),
    problem: text(80),
    medicine: text(200), // the medicine on the card
    askedBack: text(500), // what AI Help wanted to know, with its buttons
    // What happened: answered, asked, guessed, refused, no_answer or error. Older rows have only `answered`.
    result: text(20),
    answered: { type: Boolean, default: true }, // false: it did not understand, had no safe answer or refused
    word: text(100), // a word of the user that is not in our list
    guessRight: { type: Boolean, default: null }, // guessed: true after "Haan", false after "Nahi", null when the owner did not say
    version: text(40), // of the AI service
    seconds: { type: Number, default: 0 },
    error: text(500),
    wrong: { type: Boolean, default: false }, // the owner pressed "Ghalat hai"
    cards: [{ _id: false, id: String, title: String, confirmed: { type: Boolean, default: false } }], // what waited for Confirm
  },
  { collection: 'ai_chats', versionKey: false }
);

aiChatSchema.index({ branchId: 1, createdAt: -1 });

module.exports = mongoose.model('AiChat', aiChatSchema);
