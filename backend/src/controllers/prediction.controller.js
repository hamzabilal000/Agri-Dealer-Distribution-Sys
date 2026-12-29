const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const { requestInfo, requestAgentChat } = require('../services/ml.service');
const { csv, listQuery, markGuess, markWrong, saveTurn } = require('../services/aichat.service');
const { dayStart, dayEnd } = require('../utils/dates');
const { httpError, sendError } = require('../utils/httpError');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const Payable = require('../models/Payable');
const Branch = require('../models/Branch');
const AiNote = require('../models/AiNote');
const AiChat = require('../models/AiChat');

// Only what the assistant needs. Cost prices, CNIC numbers and addresses never leave the backend.
const INVENTORY_FIELDS = 'productName companyName packagingSize activeIngredient chemicalType targetCrops targetIssues dosePerAcreValue dosePerAcreUnit safetyNotes expiryDate salePricePerUnit quantity unit lowStockThreshold isActive';

async function loadShop(req) {
  const bf = req.branchId ? { branchId: req.branchId } : {};
  const [inventory, customers, branch, unpaid, today, payable] = await Promise.all([
    Inventory.find({ isActive: true, ...bf }).select(INVENTORY_FIELDS).sort({ productName: 1 }).lean(),
    Customer.find({ isActive: true, ...bf }).select('name phone').sort({ name: 1 }).lean(),
    req.branchId ? Branch.findById(req.branchId).select('name').lean() : null,
    Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...bf } },
      {
        $group: {
          _id: { customer: '$customer', walkin: { $cond: [{ $ifNull: ['$customer', false] }, null, '$customerName'] } },
          name: { $last: '$customerName' }, phone: { $last: '$customerPhone' },
          outstandingBalance: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } },
        },
      },
      { $match: { outstandingBalance: { $gt: 0 } } },
      { $sort: { outstandingBalance: -1 } },
    ]),
    Sale.aggregate([
      { $match: { saleDate: { $gte: dayStart(), $lte: dayEnd() }, ...bf } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
    ]),
    Payable.aggregate([
      { $match: { status: { $ne: 'paid' }, ...bf } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$amount', '$paidAmount'] } } } },
    ]),
  ]);

  const names = new Map(customers.map((c) => [c._id.toString(), c]));
  const owing = unpaid.map((u) => {
    const customer = u._id.customer && names.get(u._id.customer.toString());
    return { customerId: u._id.customer || null, name: customer?.name || u.name, phone: customer?.phone || u.phone || '', outstandingBalance: u.outstandingBalance };
  });
  const totalReceivable = owing.reduce((sum, c) => sum + c.outstandingBalance, 0);

  return {
    shop_name: branch?.name ? `Vehari Zarai Corporation (${branch.name})` : 'Vehari Zarai Corporation',
    inventory,
    customers,
    receivables: { totalReceivable, customers: owing },
    stats: {
      todaySales: today[0]?.total || 0,
      todaySalesCount: today[0]?.count || 0,
      totalReceivable,
      pendingPayables: payable[0]?.total || 0,
      totalStockValue: inventory.reduce((sum, i) => sum + (i.salePricePerUnit || 0) * (i.quantity || 0), 0),
    },
  };
}

exports.getInfo = async (req, res) => {
  try {
    const [info, newNotes] = await Promise.all([requestInfo(), AiNote.countDocuments({ status: 'new' })]);
    res.json({ success: true, smart: info.smart, newNotes });
  } catch (error) { sendError(res, error); }
};

exports.agentChat = async (req, res) => {
  const started = Date.now();
  // The row for the list of questions. It gets a number now, so "Ghalat hai" and Confirm can find it later.
  const turn = { id: new mongoose.Types.ObjectId(), branchId: req.branchId, chatId: req.body.chatId };
  const save = (result) => turn.question !== undefined && saveTurn({ ...turn, ...result, seconds: (Date.now() - started) / 1000 });
  try {
    const { message = '', imageBase64 = null, history = [], state = {}, bill = null, quick = false } = req.body;
    const text = String(message).trim().slice(0, 2000);
    if (!text && !imageBase64 && !bill) throw httpError(400, 'Write a message or add a photo.');
    Object.assign(turn, { question: text, photo: Boolean(imageBase64) });

    const turns = (Array.isArray(history) ? history : []).slice(-8)
      .map((t) => ({ role: t?.role === 'assistant' ? 'assistant' : 'user', content: String(t?.content || '').slice(0, 1500) }));
    const [shop, words] = await Promise.all([
      loadShop(req),
      AiNote.find({ kind: 'word', status: 'approved' }).select('phrase problem -_id').limit(1000).lean(),
    ]);
    if (bill && !text) turn.question = `${Number(bill.quantity) || ''} ${shop.inventory.find((i) => String(i._id) === String(bill.product))?.productName || ''}: bill`.trim();
    const answer = await requestAgentChat({
      ...shop, words, message: text, history: turns, image_base64: imageBase64, bill: bill ? { product: String(bill.product), quantity: Number(bill.quantity) || 0 } : null, quick: Boolean(quick), state: state && typeof state === 'object' ? state : {},
    });
    const { learned, log, ...reply } = answer;
    if (learned?.phrase && learned?.problem) {
      // Saved for the owner to look at. It changes nothing until he approves it.
      const asked = turns.filter((t) => t.role === 'user').map((t) => t.content).reverse().find((c) => c.toLowerCase().includes(learned.phrase.toLowerCase()));
      await AiNote.updateOne(
        { kind: 'word', phrase: learned.phrase.toLowerCase(), problem: learned.problem },
        { $inc: { count: 1 }, $set: { question: (asked || text).slice(0, 500), askedBy: req.user.username }, $setOnInsert: { status: 'new' } },
        { upsert: true }
      );
    }
    // The next message may be "Haan" or "Nahi". The screen sends the state back, so it can carry the number of this row.
    if (log?.result === 'guessed') reply.state = { ...reply.state, guess: turn.id };
    res.json({ ...reply, turnId: turn.id });
    await save({ answer }); // after the answer, so the owner never waits for it
    if (log?.settled && state?.guess) await markGuess(state.guess, log.settled === 'yes');
  } catch (error) {
    sendError(res, error);
    await save({ error: error.message });
  }
};

// "Ghalat hai" under an answer
exports.reportWrong = async (req, res) => {
  try {
    const { question = '', answer = '', turnId } = req.body;
    if (!String(answer).trim()) throw httpError(400, 'Nothing to report.');
    await AiNote.create({ kind: 'wrong', question: String(question).slice(0, 500), answer: String(answer).slice(0, 500), askedBy: req.user.username, count: 1 });
    await markWrong(turnId);
    res.status(201).json({ success: true, message: 'Reported.' });
  } catch (error) { sendError(res, error); }
};

// The list behind the "Questions" button
const PAGE = 30;
exports.getChats = async (req, res) => {
  try {
    const query = listQuery(req.query, req.branchId);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [total, chats] = await Promise.all([AiChat.countDocuments(query), AiChat.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean()]);
    res.json({ success: true, total, more: page * PAGE < total, chats });
  } catch (error) { sendError(res, error); }
};

exports.getChatsFile = async (req, res) => {
  try {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ai-questions.csv"' });
    await pipeline(csv(listQuery(req.query, req.branchId)), res);
  } catch (error) {
    if (!res.headersSent) return sendError(res, error);
    console.error('Question file stopped:', error.message); // the connection is closed, so the screen shows an error and no half file
  }
};

exports.getNotes = async (req, res) => {
  try {
    const [fresh, approved] = await Promise.all([
      AiNote.find({ status: 'new' }).sort({ updatedAt: -1 }).limit(200).lean(),
      AiNote.find({ kind: 'word', status: 'approved' }).sort({ phrase: 1 }).limit(1000).lean(),
    ]);
    res.json({ success: true, fresh, approved });
  } catch (error) { sendError(res, error); }
};

exports.updateNote = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) throw httpError(400, 'Invalid status.');
    const note = await AiNote.findById(req.params.id);
    if (!note) throw httpError(404, 'Not found.');
    if (status === 'approved' && note.kind !== 'word') throw httpError(400, 'Only a word can be approved.');
    // One word has one meaning: approving a new meaning replaces the old one
    if (status === 'approved') await AiNote.updateMany({ kind: 'word', phrase: note.phrase, _id: { $ne: note._id } }, { status: 'rejected' });
    note.status = status;
    await note.save();
    res.json({ success: true, message: status === 'approved' ? 'Word approved.' : 'Removed.' });
  } catch (error) { sendError(res, error); }
};
