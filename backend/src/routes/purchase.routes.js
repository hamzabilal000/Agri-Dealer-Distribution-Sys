const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { onlyOnce } = require('../middleware/once.middleware');
const {
  createPurchase,
  getPurchases,
  getPurchase,
  recordPayment,
  createReturn,
  previewReturn,
  getPayableSummary,
} = require('../controllers/purchase.controller');

router.use(protect);

router.get('/payable-summary', getPayableSummary);
router.get('/', getPurchases);
router.get('/:id', getPurchase);
router.post('/', onlyOnce, createPurchase);
router.post('/:id/pay', onlyOnce, recordPayment);
router.post('/:id/return', onlyOnce, createReturn);
router.post('/:id/return/preview', previewReturn);

module.exports = router;
