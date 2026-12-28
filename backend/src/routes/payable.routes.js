const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { onlyOnce } = require('../middleware/once.middleware');
const c = require('../controllers/payable.controller');

router.use(protect);
router.route('/').get(c.getPayables).post(c.createPayable);
router.route('/:id').put(c.updatePayable).delete(c.deletePayable);
router.post('/:id/pay', onlyOnce, c.markPaid);

module.exports = router;
