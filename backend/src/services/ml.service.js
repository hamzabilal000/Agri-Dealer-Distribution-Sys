const axios = require('axios');
const { httpError } = require('../utils/httpError');

const client = axios.create({ maxBodyLength: 30 * 1024 * 1024, maxContentLength: 30 * 1024 * 1024 });
const baseUrl = () => (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

async function call(method, path, { data, timeout }) {
  try {
    const res = await client.request({
      method, url: `${baseUrl()}${path}`, data, timeout,
      headers: { 'x-service-key': process.env.AI_SERVICE_KEY || '' },
    });
    return res.data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    console.error('AI service error:', error.response?.status || error.code, typeof detail === 'string' ? detail : error.message);
    // The real reason is for the log. The shop user gets a sentence he can act on.
    if (error.response?.status === 400 && typeof detail === 'string') throw httpError(400, detail);
    throw httpError(502, 'AI Help is not available right now. Please try again in a minute.');
  }
}

const requestInfo = () => call('get', '/info', { timeout: 15000 });
const requestCatalogSeedTemplate = () => call('get', '/catalog-seed-template', { timeout: 15000 });
const requestAgentChat = (data) => call('post', '/agent/chat', { data, timeout: 60000 });

module.exports = { requestInfo, requestCatalogSeedTemplate, requestAgentChat };
