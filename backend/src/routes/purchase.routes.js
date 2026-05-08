const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const {
  createPurchase,
  getPurchases,
  getPurchase,
  recordPayment,
  createReturn,
  getPayableSummary,
} = require('../controllers/purchase.controller');

router.use(protect);

router.get('/payable-summary', getPayableSummary);
router.get('/', getPurchases);
router.get('/:id', getPurchase);
router.post('/', createPurchase);
router.post('/:id/pay', recordPayment);
router.post('/:id/return', createReturn);

module.exports = router;
