const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { getDashboardStats } = require('../controllers/dashboard.controller');

router.get('/stats', protect, getDashboardStats);

module.exports = router;
