const SavedRequest = require('../models/SavedRequest');
const { httpError, sendError } = require('./httpError');

// What the same form was answered the first time, or null when it is new
async function firstAnswer({ id, action }) {
  const row = await SavedRequest.findById(id).lean();
  if (!row) return null;
  if (row.action !== action) throw httpError(409, 'This form was already used. Please open it again.');
  if (!row.answer) throw httpError(409, 'This is still being saved. Check the list before you try again.');
  return { status: row.status, answer: { ...row.answer, alreadySaved: true } };
}

const isSameForm = (error, once) => error.code === 11000 && error.keyValue?._id === once.id;

// Runs `work` and keeps its answer together with everything it saved
async function saveOnce(once, status, work) {
  await SavedRequest.create({ _id: once.id, action: once.action });
  const answer = await work();
  await SavedRequest.updateOne({ _id: once.id }, { status, answer: JSON.parse(JSON.stringify(answer)) });
  return answer;
}

// The other request with the same id was faster. Without transactions it may not be finished yet.
async function waitForFirst(once) {
  for (let i = 0; i < 50; i++) {
    const row = await SavedRequest.findById(once.id).lean();
    if (!row || row.answer) break;
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  }
  const first = await firstAnswer(once);
  if (!first) throw httpError(409, 'This could not be saved. Please try again.');
  return first.answer;
}

// Two taps at the same moment: the second one can be refused ("no stock left") only because the first one
// just took that stock. Then the first answer is the true one.
async function sendErrorOnce(req, res, error) {
  try {
    const first = req.form && (await firstAnswer(req.form));
    if (first) return res.status(first.status).json(first.answer);
    sendError(res, error);
  } catch (other) { sendError(res, other); }
}

const forget = (once) => SavedRequest.deleteOne({ _id: once.id });

module.exports = { firstAnswer, forget, isSameForm, saveOnce, sendErrorOnce, waitForFirst };
