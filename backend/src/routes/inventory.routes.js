const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/inventory.controller');

router.use(protect);
router.get('/summary', c.getStockSummary);
router.get('/expiry-alerts', c.getExpiryAlerts);
router.get('/low-stock', c.getLowStockAlerts);
router.route('/register').get(c.getRegisterPlan).post(c.loadRegister);
router.route('/').get(c.getInventory).post(c.addInventory);
router.route('/:id').get(c.getInventoryItem).put(c.updateInventory).delete(c.deleteInventory);
router.post('/:id/stock-in', c.stockIn);
router.post('/:id/stock-out', c.stockOut);
router.post('/:id/adjust', c.adjustStock);

module.exports = router;
