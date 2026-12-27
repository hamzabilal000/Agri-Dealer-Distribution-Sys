// Error with a status code and a message that is safe to show to the shop user
function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendError(res, error) {
  let status = error.statusCode || 500;
  if (error.name === 'ValidationError' || error.name === 'CastError') status = 400;
  if (error.code === 11000) status = 409;
  if (status === 500) console.error(error);
  res.status(status).json({ success: false, message: error.message });
}

module.exports = { httpError, sendError };
