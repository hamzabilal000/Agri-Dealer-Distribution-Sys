const CROP_ALIASES = {
  gandum: 'Wheat', kanak: 'Wheat', wheat: 'Wheat',
  kapas: 'Cotton', cotton: 'Cotton',
  chawal: 'Rice', rice: 'Rice', dhaan: 'Rice',
  makai: 'Maize', corn: 'Maize', maize: 'Maize',
};

const DISEASE_ALIASES = {
  zung: 'Rust', rust: 'Rust',
  'safed makhi': 'Whitefly', whitefly: 'Whitefly', 'white fly': 'Whitefly',
  tela: 'Aphid', aphid: 'Aphid',
  blight: 'Blight', jhulsa: 'Blight',
};

function cleanText(value) {
  return String(value).trim().replace(/\s+/g, ' ');
}

function normalizeLookup(value, aliases) {
  const cleaned = cleanText(value).toLowerCase();
  return aliases[cleaned] || cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePredictionInput(body) {
  const crop = body.crop || body.crop_name || '';
  const disease = body.disease || body.disease_name || '';
  if (!crop || !disease) {
    const error = new Error('Both crop and disease are required.');
    error.statusCode = 400;
    throw error;
  }
  return {
    crop: normalizeLookup(crop, CROP_ALIASES),
    disease: normalizeLookup(disease, DISEASE_ALIASES),
  };
}

module.exports = { cleanText, normalizeLookup, escapeRegex, parsePredictionInput };
