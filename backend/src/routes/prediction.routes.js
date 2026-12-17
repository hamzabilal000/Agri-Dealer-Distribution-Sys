const router = require('express').Router();
const multer = require('multer');
const { protect } = require('../middleware/auth.middleware');
const {
  getModelInfo,
  predictProduct,
  diagnoseCropImage,
  calculateDosage,
  agentChat,
  seedAgronomyStock,
} = require('../controllers/prediction.controller');

const aiImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WEBP) are allowed for crop diagnosis.'), false);
    }
  },
});

router.use(protect);

router.get('/model-info', getModelInfo);
router.post('/', predictProduct);
router.post('/diagnose', aiImageUpload.single('image'), diagnoseCropImage);
router.post('/dosage', calculateDosage);
router.post('/agent-chat', aiImageUpload.single('image'), agentChat);
router.post('/seed-agronomy-stock', seedAgronomyStock);

module.exports = router;
