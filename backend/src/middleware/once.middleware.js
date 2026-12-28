const { firstAnswer } = require('../utils/savedRequest');
const { httpError, sendError } = require('../utils/httpError');

// For forms that must never save twice. The form sends a random `requestId` and sends the same one again
// on a retry. A request without an id works as before.
const onlyOnce = async (req, res, next) => {
  try {
    const { requestId } = req.body || {};
    if (requestId === undefined) return next();
    if (typeof requestId !== 'string' || !/^[\w-]{16,64}$/.test(requestId)) throw httpError(400, 'Invalid request id.');
    req.form = { id: requestId, action: `${req.method} ${req.baseUrl}${req.path}` };
    const first = await firstAnswer(req.form);
    if (first) return res.status(first.status).json(first.answer);
    next();
  } catch (error) { sendError(res, error); }
};

module.exports = { onlyOnce };
