const Notification = require('../models/Notification');

exports.getNotifications = async (req, res) => {
  try {
    const { unreadOnly, category, type, priority } = req.query;
    const query = { isDismissed: false };
    if (req.branchId) query.branchId = req.branchId;
    if (unreadOnly === 'true') query.isRead = false;
    if (category) query.category = category;
    if (type) query.type = type;
    if (priority) query.priority = priority;
    const notifications = await Notification.find(query).sort({ createdAt: -1 }).limit(200).lean();
    const bf = req.branchId ? { branchId: req.branchId } : {};
    const unreadCount = await Notification.countDocuments({ isRead: false, isDismissed: false, ...bf });
    const categoryCounts = {
      stock_alert: await Notification.countDocuments({ category: 'stock_alert', isRead: false, isDismissed: false, ...bf }),
      expiry_alert: await Notification.countDocuments({ category: 'expiry_alert', isRead: false, isDismissed: false, ...bf }),
      payment_alert: await Notification.countDocuments({ category: 'payment_alert', isRead: false, isDismissed: false, ...bf }),
      system: await Notification.countDocuments({ category: 'system', isRead: false, isDismissed: false, ...bf }),
    };
    res.json({ success: true, unreadCount, categoryCounts, notifications });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.markRead = async (req, res) => {
  try { await Notification.findByIdAndUpdate(req.params.id, { isRead: true }); res.json({ success: true }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.markAllRead = async (req, res) => {
  try {
    const filter = { isRead: false };
    if (req.branchId) filter.branchId = req.branchId;
    if (req.query.category) filter.category = req.query.category;
    await Notification.updateMany(filter, { isRead: true });
    res.json({ success: true, message: 'Marked as read.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.dismissNotification = async (req, res) => {
  try { await Notification.findByIdAndUpdate(req.params.id, { isDismissed: true, isRead: true }); res.json({ success: true }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.deleteNotification = async (req, res) => {
  try { await Notification.findByIdAndDelete(req.params.id); res.json({ success: true }); }
  catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.clearAll = async (req, res) => {
  try {
    const filter = { isRead: true };
    if (req.branchId) filter.branchId = req.branchId;
    if (req.query.category) filter.category = req.query.category;
    await Notification.deleteMany(filter);
    res.json({ success: true, message: 'Cleared read notifications.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// Manually trigger alert check
exports.triggerAlerts = async (req, res) => {
  try {
    const { runAlertChecks } = require('../utils/alertScheduler');
    await runAlertChecks();
    res.json({ success: true, message: 'Alert check completed.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
