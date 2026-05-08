const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const r = require('../controllers/reports.controller');
router.use(protect);
router.get('/sales', r.getSalesReport);
router.get('/inventory', r.getInventoryReport);
router.get('/financial', r.getFinancialReport);
module.exports = router;
