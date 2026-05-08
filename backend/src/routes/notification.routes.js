const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/notification.controller');

router.use(protect);
router.get('/', c.getNotifications);
router.put('/read-all', c.markAllRead);
router.put('/:id/read', c.markRead);
router.put('/:id/dismiss', c.dismissNotification);
router.delete('/clear', c.clearAll);
router.delete('/:id', c.deleteNotification);
router.post('/trigger-alerts', c.triggerAlerts);

module.exports = router;
