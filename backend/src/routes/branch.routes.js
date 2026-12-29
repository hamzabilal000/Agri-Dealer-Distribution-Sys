const router = require('express').Router();
const { protect } = require('../middleware/auth.middleware');
const { onlyOnce } = require('../middleware/once.middleware');
const c = require('../controllers/branch.controller');
router.use(protect);

// Branch CRUD
router.get('/names', c.getBranchNames);
router.get('/', c.getBranches);
router.post('/', onlyOnce, c.createBranch);
router.put('/:id', c.updateBranch);
router.delete('/:id', c.deleteBranch);
router.delete('/:id/hard', c.hardDeleteBranch);

// Stock Transfers
router.get('/transfers', c.getTransfers);
router.post('/transfers', onlyOnce, c.createTransfer);
router.put('/transfers/:id/receive', c.receiveTransfer);
router.put('/transfers/:id/cancel', c.cancelTransfer);

// Exchange Rates
router.get('/exchange-rates', c.getExchangeRates);
router.post('/exchange-rates', c.setExchangeRate);

// Central Dashboard
router.get('/central-dashboard', c.getCentralDashboard);

module.exports = router;
