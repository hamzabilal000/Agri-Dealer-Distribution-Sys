const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { protect } = require('../middleware/auth.middleware');
const c = require('../controllers/prediction.controller');

// Every message can cost Gemini quota, so one user cannot send more than 20 in a minute
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user._id.toString(),
  message: { success: false, message: 'Too many messages. Please wait one minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(protect);
router.get('/info', c.getInfo);
router.post('/agent-chat', chatLimiter, c.agentChat);
router.post('/wrong', c.reportWrong);
router.get('/chats', c.getChats);
router.get('/chats/file', c.getChatsFile);
router.get('/notes', c.getNotes);
router.put('/notes/:id', c.updateNote);

module.exports = router;
