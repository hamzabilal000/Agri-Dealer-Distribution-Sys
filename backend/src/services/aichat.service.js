const mongoose = require('mongoose');
const AiChat = require('../models/AiChat');
const Branch = require('../models/Branch');
const { escapeRegex } = require('../utils/text');

const cut = (value, length) => String(value ?? '').trim().slice(0, length);
const IN_CROP = ['crop', 'problem', 'confirm'];
const RESULTS = ['answered', 'asked', 'guessed', 'refused', 'no_answer'];
// An AI service that is not updated yet sends no result
const resultOf = (log) => (RESULTS.includes(log.result) ? log.result : log.answered === false ? 'no_answer' : 'answered');

// What is worth keeping from one answer of the AI service
function facts(answer, photo) {
  const { state = {}, cards = [], chips = [], actions = [], log = {} } = answer;
  const treatment = cards.find((c) => c.type === 'treatment');
  const check = cards.find((c) => c.type === 'check');
  // `state` also remembers older questions. It counts only when this answer has the card or the buttons for it.
  // With a word it does not know, the crop is right and it asks back, but it still has no answer.
  const waiting = log.answered === false && !log.word ? '' : state.waiting;
  const about = check ? state.pending || {} : treatment || photo || (chips.length && IN_CROP.includes(waiting)) ? state : {};
  const asks = (waiting || log.answered === false) && (chips.length > 0 || /[?؟]\s*$/.test(answer.reply || ''));
  return {
    reply: cut(answer.reply, 2000),
    lang: cut(answer.lang, 10),
    photoSaid: cut(log.photo, 500),
    crop: cut(about.crop, 80),
    problem: cut(about.problem, 80),
    medicine: treatment ? cut(treatment.medicine?.name || 'Not in the shop', 200) : '',
    askedBack: asks ? cut([waiting, chips.map((c) => c.label).join(', ')].filter(Boolean).join(': '), 500) : '',
    result: resultOf(log),
    answered: log.answered !== false,
    word: cut(log.word, 100),
    version: cut(log.version, 40),
    cards: actions.map((a) => ({ id: cut(a.id, 64), title: cut(a.title, 100) })),
  };
}

// The owner always gets the answer. A row that cannot be saved is only written to the server log.
async function quietly(work) {
  try {
    await work();
  } catch (error) {
    console.error('Question list not saved:', error.message);
  }
}

const saveTurn = ({ id, branchId, chatId, question, photo, seconds, answer, error }) => quietly(() => AiChat.create({
  _id: id,
  branchId: mongoose.isValidObjectId(branchId) ? branchId : null,
  chatId: cut(typeof chatId === 'string' ? chatId : '', 64),
  question: cut(question, 2000),
  photo: Boolean(photo),
  seconds: Math.round(seconds * 10) / 10,
  ...(answer ? facts(answer, photo) : { error: cut(error, 500), result: 'error', answered: false }),
}));

const markWrong = (id) => quietly(() => mongoose.isValidObjectId(id) && AiChat.updateOne({ _id: String(id) }, { wrong: true }));
// "Haan" or "Nahi" under a guess. The first answer stays, a second tap on the old card changes nothing.
const markGuess = (id, right) => quietly(() => mongoose.isValidObjectId(id) && AiChat.updateOne({ _id: String(id), result: 'guessed', guessRight: null }, { guessRight: right }));
const markConfirmed = (id, cardId) => quietly(() => mongoose.isValidObjectId(id) && AiChat.updateOne({ _id: String(id), 'cards.id': cardId }, { $set: { 'cards.$.confirmed': true } }));

// `answered` and `error` are also in the rows that were saved before there was a result
const FILTERS = { wrong: { wrong: true }, guessed: { result: 'guessed' }, noanswer: { answered: false, error: '' }, error: { error: { $gt: '' } } };

function listQuery({ search, filter }, branchId) {
  const query = { ...(branchId && { branchId }), ...FILTERS[filter] };
  const words = cut(typeof search === 'string' ? search : '', 100);
  if (words) {
    const rx = { $regex: escapeRegex(words), $options: 'i' };
    query.$or = ['question', 'reply', 'crop', 'problem', 'medicine', 'word'].map((field) => ({ [field]: rx }));
  }
  return query;
}

// ── The file for Excel ──
const COLUMNS = [
  ['Date', (r) => new Date(r.createdAt.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ')], // Pakistan time
  ['Branch', (r, branches) => branches.get(String(r.branchId)) || ''],
  ['Chat', (r) => r.chatId.slice(0, 8)],
  ['Question', (r) => r.question],
  ['Answer', (r) => r.reply],
  ['Language', (r) => r.lang],
  ['Crop', (r) => r.crop],
  ['Problem', (r) => r.problem],
  ['Medicine shown', (r) => r.medicine],
  ['Asked back', (r) => r.askedBack],
  ['Photo', (r) => yes(r.photo)],
  ['Photo model said', (r) => r.photoSaid],
  ['Seconds', (r) => r.seconds],
  ['Error', (r) => r.error],
  ['Marked wrong', (r) => yes(r.wrong)],
  ['No answer', (r) => yes(!r.answered && !r.error)],
  ['Result', (r) => r.result || (r.error ? 'error' : r.answered ? '' : 'no_answer')],
  ['Unknown word', (r) => r.word],
  ['Guess was right', (r) => ({ true: 'yes', false: 'no' })[r.guessRight] || ''],
  ['AI version', (r) => r.version],
  ['Confirmed', (r) => r.cards.filter((c) => c.confirmed).map((c) => c.title).join(', ')],
];
const yes = (value) => (value ? 'yes' : '');

// Excel runs a cell that starts with = + - or @ as a formula. A ' in front makes it plain text.
function cell(value) {
  if (typeof value === 'number') return String(value);
  const plain = String(value ?? '').replace(/[\r\n\t]+/g, ' ');
  const safe = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(plain) ? `'${plain}` : plain;
  return `"${safe.replace(/"/g, '""')}"`;
}
const csvLine = (values) => `${values.map(cell).join(',')}\r\n`;

// Row by row, so a whole year does not have to fit in the memory of the server
async function* csv(query) {
  const branches = new Map((await Branch.find().select('name').lean()).map((b) => [String(b._id), b.name]));
  yield `\uFEFF${csvLine(COLUMNS.map(([name]) => name))}`; // the first mark tells Excel that this is UTF-8, so Urdu is readable
  for await (const row of AiChat.find(query).sort({ createdAt: -1 }).lean().cursor()) yield csvLine(COLUMNS.map(([, get]) => get(row, branches)));
}

module.exports = { csv, listQuery, markConfirmed, markGuess, markWrong, saveTurn };
