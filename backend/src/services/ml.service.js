const axios = require('axios');

async function requestPrediction({ crop, disease, context }) {
  const baseUrl = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
  try {
    const { data } = await axios.post(
      `${baseUrl}/predict`,
      { crop, disease, context },
      { timeout: 30000 }
    );
    return data;
  } catch (error) {
    const status = error.response?.status || 502;
    const message = error.response?.data?.detail || error.response?.data?.message ||
      'Python ML service is not available or could not make a prediction.';
    const serviceError = new Error(message);
    serviceError.statusCode = status;
    throw serviceError;
  }
}

module.exports = { requestPrediction };
