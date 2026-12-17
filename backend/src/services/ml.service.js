const axios = require('axios');

const getBaseUrl = () => (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

function handleMlError(error, fallbackMessage) {
  const status = error.response?.status || 502;
  const message =
    error.response?.data?.detail ||
    error.response?.data?.message ||
    fallbackMessage ||
    'Python AI service is not available.';
  const serviceError = new Error(message);
  serviceError.statusCode = status;
  throw serviceError;
}

async function requestHealth() {
  try {
    const { data } = await axios.get(`${getBaseUrl()}/health`, { timeout: 10000 });
    return data;
  } catch (error) {
    handleMlError(error, 'AI service health check failed.');
  }
}

async function requestModelInfo() {
  try {
    const { data } = await axios.get(`${getBaseUrl()}/model-info`, { timeout: 15000 });
    return data;
  } catch (error) {
    handleMlError(error, 'Could not fetch vision model info from AI service.');
  }
}

async function requestCatalogSeedTemplate() {
  try {
    const { data } = await axios.get(`${getBaseUrl()}/catalog-seed-template`, { timeout: 15000 });
    return data;
  } catch (error) {
    handleMlError(error, 'Could not fetch agronomy seed template from AI service.');
  }
}

async function requestPrediction({ crop, disease, area_value = 1, area_unit = 'killa', inventory_items = [], context = null }) {
  try {
    const { data } = await axios.post(
      `${getBaseUrl()}/predict`,
      { crop, disease, area_value, area_unit, inventory_items, context },
      { timeout: 30000 }
    );
    return data;
  } catch (error) {
    handleMlError(error, 'Python AI service is not available or could not make a prediction.');
  }
}

async function requestImageDiagnosis({ image_base64, area_value = 1, area_unit = 'killa', inventory_items = [] }) {
  try {
    const { data } = await axios.post(
      `${getBaseUrl()}/diagnose-base64`,
      { image_base64, area_value, area_unit, inventory_items },
      { timeout: 45000 }
    );
    return data;
  } catch (error) {
    handleMlError(error, 'Image diagnosis failed. Make sure the FastAPI AI service is running on port 8000.');
  }
}

async function requestDosageCalculation(payload) {
  try {
    const { data } = await axios.post(`${getBaseUrl()}/calculate-dosage`, payload, { timeout: 15000 });
    return data;
  } catch (error) {
    handleMlError(error, 'Dosage calculation failed.');
  }
}

async function requestAgentChat(payload) {
  try {
    const { data } = await axios.post(`${getBaseUrl()}/agent/chat`, payload, { timeout: 60000 });
    return data;
  } catch (error) {
    handleMlError(error, 'AI agent request failed. Ensure FastAPI AI service is running.');
  }
}

module.exports = {
  requestHealth,
  requestModelInfo,
  requestCatalogSeedTemplate,
  requestPrediction,
  requestImageDiagnosis,
  requestDosageCalculation,
  requestAgentChat,
};
