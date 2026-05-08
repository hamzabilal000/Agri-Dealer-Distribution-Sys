const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { predictProduct } = require('../controllers/prediction.controller');

router.post('/', protect, predictProduct);

module.exports = router;
