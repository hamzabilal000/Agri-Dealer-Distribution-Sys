const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { onlyOnce } = require('../middleware/once.middleware');
const { upload } = require('../middleware/upload.middleware');
const c = require('../controllers/company.controller');

router.use(protect);
router.get('/names', c.getCompanyNames);
router.route('/').get(c.getCompanies).post(onlyOnce, c.createCompany);
router.route('/:id').get(c.getCompany).put(c.updateCompany).delete(c.deleteCompany);
router.post('/:id/upload', upload.array('files', 10), c.uploadFiles);
router.delete('/:id/files/:fileId', c.deleteFile);

module.exports = router;
