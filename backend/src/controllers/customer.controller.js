const Customer = require('../models/Customer');

exports.getCustomers = async (req, res) => {
  try {
    const { search, type, hasBalance } = req.query;
    const q = { isActive: true };
    if (req.branchId) q.branchId = req.branchId;
    if (search) q.$or = [{ name: { $regex: search, $options: 'i' } }, { phone: { $regex: search, $options: 'i' } }];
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
    const c = await Customer.create(req.body);
    res.status(201).json({ success: true, message: 'Customer added.', customer: c });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateCustomer = async (req, res) => {
  try {
    const c = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, message: 'Updated.', customer: c });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteCustomer = async (req, res) => {
  try {
    await Customer.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Deleted.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
