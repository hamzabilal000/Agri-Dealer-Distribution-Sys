const Customer = require('../models/Customer');
const { refreshCustomer } = require('../services/customer.service');
const { httpError, sendError } = require('../utils/httpError');
const { escapeRegex } = require('../utils/text');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

exports.getCustomers = async (req, res) => {
  try {
    const { search, type, hasBalance } = req.query;
    const q = { isActive: true };
    if (req.branchId) q.branchId = req.branchId;
    if (search) q.$or = [{ name: { $regex: escapeRegex(search), $options: 'i' } }, { phone: { $regex: escapeRegex(search), $options: 'i' } }];
    if (type) q.type = type;
    if (hasBalance === 'true') q.outstandingBalance = { $gt: 0 };
    const customers = await Customer.find(q).sort({ name: 1 }).lean();
    res.json({ success: true, customers });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getCustomerNames = async (req, res) => {
  try {
    const q = { isActive: true };
    if (req.branchId) q.branchId = req.branchId;
    const customers = await Customer.find(q).select('name phone outstandingBalance').sort({ name: 1 }).lean();
    res.json({ success: true, customers });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getCustomer = async (req, res) => {
  try {
    const c = await Customer.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, customer: c });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createCustomer = async (req, res) => {
  try {
    if (req.branchId) req.body.branchId = req.branchId;
    const { outstandingBalance, totalPurchases, ...fields } = req.body; // worked out from bills only
    const answer = await saveAll(async () => ({ success: true, message: 'Customer added.', customer: await Customer.create(fields) }), { once: req.form, status: 201 });
    res.status(201).json(answer);
  } catch (e) { await sendErrorOnce(req, res, e); }
};

exports.updateCustomer = async (req, res) => {
  try {
    const { outstandingBalance, totalPurchases, branchId, ...fields } = req.body; // worked out from bills only
    const c = await Customer.findByIdAndUpdate(req.params.id, fields, { new: true, runValidators: true });
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, message: 'Updated.', customer: c });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, isActive: true });
    if (!customer) throw httpError(404, 'Not found');
    const owed = await refreshCustomer(customer._id);
    if (owed > 0) throw httpError(400, `${customer.name} still owes ₨${owed.toLocaleString()}. Collect it before deleting.`);
    await Customer.updateOne({ _id: customer._id }, { isActive: false });
    res.json({ success: true, message: 'Deleted.' });
  } catch (e) { sendError(res, e); }
};
