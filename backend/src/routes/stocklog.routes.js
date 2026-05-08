const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/stocklog.controller');

router.use(protect);
router.get('/', c.getStockLogs);
router.get('/item/:inventoryId', c.getItemLogs);

module.exports = router;
