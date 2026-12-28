const { firstAnswer } = require('../utils/savedRequest');
const { markConfirmed } = require('../services/aichat.service');
const { httpError, sendError } = require('../utils/httpError');

// For forms that must never save twice. The form sends a random `requestId` and sends the same one again
// on a retry. A request without an id works as before.
const onlyOnce = async (req, res, next) => {
  try {
    const { requestId, aiTurn } = req.body || {};
    if (requestId === undefined) return next();
    if (typeof requestId !== 'string' || !/^[\w-]{16,64}$/.test(requestId)) throw httpError(400, 'Invalid request id.');
    req.form = { id: requestId, action: `${req.method} ${req.baseUrl}${req.path}` };
    // A card of AI Help: its row in the list of questions shows that the owner confirmed it
    if (aiTurn) {
      const json = res.json.bind(res); // also reached when the phone has already lost the connection
      res.json = (body) => {
        if (res.statusCode < 300) markConfirmed(aiTurn, requestId);
        return json(body);
      };
    }
    const first = await firstAnswer(req.form);
    if (first) return res.status(first.status).json(first.answer);
    next();
  } catch (error) { sendError(res, error); }
};

module.exports = { onlyOnce };
