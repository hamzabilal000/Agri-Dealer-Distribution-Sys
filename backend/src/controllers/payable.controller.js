const Payable = require('../models/Payable');

exports.getPayables = async (req, res) => {
  try {
    const { company, status, page = 1, limit = 50 } = req.query;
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
      .lean({ virtuals: true });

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
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPayable = async (req, res) => {
  try {
    if (req.branchId) req.body.branchId = req.branchId;
    const payable = await Payable.create(req.body);
    res.status(201).json({ success: true, message: 'Payable created.', payable });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updatePayable = async (req, res) => {
  try {
    const payable = await Payable.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!payable) return res.status(404).json({ success: false, message: 'Payable not found.' });
    res.status(200).json({ success: true, message: 'Payable updated.', payable });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePayable = async (req, res) => {
  try {
    const payable = await Payable.findByIdAndDelete(req.params.id);
    if (!payable) return res.status(404).json({ success: false, message: 'Payable not found.' });
    res.status(200).json({ success: true, message: 'Payable deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.markPaid = async (req, res) => {
  try {
    const { paidAmount } = req.body;
    const payable = await Payable.findById(req.params.id);
    if (!payable) return res.status(404).json({ success: false, message: 'Payable not found.' });

    payable.paidAmount = (payable.paidAmount || 0) + (paidAmount || payable.amount);
    payable.status = payable.paidAmount >= payable.amount ? 'paid' : 'partial';
    await payable.save();

    res.status(200).json({ success: true, message: 'Payment recorded.', payable });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
