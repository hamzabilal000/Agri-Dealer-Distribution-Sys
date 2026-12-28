const Payable = require('../models/Payable');
const Purchase = require('../models/Purchase');
const Company = require('../models/Company');
const { postCash } = require('../services/cashbook.service');
const { httpError, sendError } = require('../utils/httpError');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

exports.getPayables = async (req, res) => {
  try {
    const { company, status, page = 1, limit = 500 } = req.query;
    const query = {};
    if (req.branchId) query.branchId = req.branchId;
    if (company) query.company = company;
    if (status) query.status = status;

    const total = await Payable.countDocuments(query);
    const payables = await Payable.find(query)
      .populate('company', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .lean();

    const pendingQ = { status: { $ne: 'paid' } };
    if (req.branchId) pendingQ.branchId = req.branchId;
    const totalPending = await Payable.aggregate([
      { $match: pendingQ },
      { $group: { _id: null, total: { $sum: { $subtract: ['$amount', '$paidAmount'] } } } },
    ]);

    res.status(200).json({
      success: true, count: payables.length, total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      totalPendingAmount: totalPending[0]?.total || 0,
      payables,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createPayable = async (req, res) => {
  try {
    if (req.branchId) req.body.branchId = req.branchId;
    const company = await Company.findById(req.body.company);
    if (!company) throw httpError(404, 'Company not found.');
    const payable = await Payable.create({ ...req.body, companyName: company.name });
    res.status(201).json({ success: true, message: 'Payable created.', payable });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updatePayable = async (req, res) => {
  try {
    const payable = await Payable.findById(req.params.id);
    if (!payable) throw httpError(404, 'Payable not found.');
    if (await Purchase.exists({ payable: payable._id })) throw httpError(400, 'This bill comes from a purchase, so its amount cannot be edited here.');
    const { amount, description, dueDate } = req.body;
    if (amount !== undefined) {
      if (!(Number(amount) >= payable.paidAmount)) throw httpError(400, `Amount cannot be less than the ₨${payable.paidAmount.toLocaleString()} already paid.`);
      payable.amount = Number(amount);
      payable.status = payable.paidAmount >= payable.amount ? 'paid' : payable.paidAmount > 0 ? 'partial' : 'pending';
    }
    if (description !== undefined) payable.description = description;
    if (dueDate !== undefined) payable.dueDate = dueDate || null;
    await payable.save();
    res.status(200).json({ success: true, message: 'Payable updated.', payable });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deletePayable = async (req, res) => {
  try {
    if (await Purchase.exists({ payable: req.params.id })) throw httpError(400, 'This bill comes from a purchase, so it cannot be deleted here.');
    const payable = await Payable.findByIdAndDelete(req.params.id);
    if (!payable) throw httpError(404, 'Payable not found.');
    res.status(200).json({ success: true, message: 'Payable deleted.' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.markPaid = async (req, res) => {
  try {
    const { paidAmount, mode = 'cash' } = req.body;
    if (!['cash', 'bank_transfer'].includes(mode)) throw httpError(400, 'Invalid payment mode.');
    const answer = await saveAll(async () => {
      const payable = await Payable.findById(req.params.id);
      if (!payable) throw httpError(404, 'Payable not found.');

      const remaining = payable.amount - (payable.paidAmount || 0);
      const pay = paidAmount === undefined ? remaining : Number(paidAmount);
      if (!(pay > 0) || pay > remaining) throw httpError(400, `Enter an amount up to ₨${Math.max(0, remaining).toLocaleString()}.`);
      payable.paidAmount = (payable.paidAmount || 0) + pay;
      payable.status = payable.paidAmount >= payable.amount ? 'paid' : 'partial';
      await payable.save();

      // Keep the purchase it came from in step
      const purchase = await Purchase.findOne({ payable: payable._id });
      if (purchase) {
        purchase.paidAmount += pay;
        purchase.payments.push({ amount: pay, mode, date: new Date(), notes: 'Paid from Bills to Pay' });
        purchase.status = purchase.remainingAmount <= 0 ? 'paid' : 'partial';
        await purchase.save();
      }
      if (mode === 'cash') {
        await postCash({ type: 'payment', description: `Payment to ${payable.companyName}`, amount: -pay, reference: purchase?.purchaseNumber || '', referenceModel: 'Payable', referenceId: payable._id, branchId: req.branchId });
      }
      return { success: true, message: 'Payment recorded.', payable };
    }, { cash: req.branchId || null, once: req.form });
    res.status(200).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};
