const Product = require('../models/Product');
const { escapeRegex } = require('../utils/text');

const PRODUCT_FIELDS = {
  _id: 0, company: 1, product_name: 1, active_ingredient: 1,
  category: 1, target_crop: 1, target_issue: 1, avg_price_pkr: 1, stock_status: 1,
};

async function findRecommendedProduct({ productName, crop, disease }) {
  const pp = new RegExp(escapeRegex(productName), 'i');
  const cp = new RegExp(`^${escapeRegex(crop)}$`, 'i');
  const dp = new RegExp(`^${escapeRegex(disease)}$`, 'i');

  let result = await Product.findOne({ product_name: pp, target_crop: cp, target_issue: dp }, PRODUCT_FIELDS).lean();
  if (result) return result;
  result = await Product.findOne({ product_name: pp }, PRODUCT_FIELDS).lean();
  if (result) return result;
  result = await Product.findOne({ target_crop: cp, target_issue: dp }, PRODUCT_FIELDS).lean();
  return result;
}

async function findProductsForCropDisease({ crop, disease }) {
  const cp = new RegExp(`^${escapeRegex(crop)}$`, 'i');
  const dp = new RegExp(`^${escapeRegex(disease)}$`, 'i');
  return Product.aggregate([
    { $match: { target_crop: cp, target_issue: dp } },
    { $group: {
      _id: { company: '$company', product_name: '$product_name', active_ingredient: '$active_ingredient', category: '$category', target_crop: '$target_crop', target_issue: '$target_issue' },
      avg_price_pkr: { $first: '$avg_price_pkr' }, stock_status: { $first: '$stock_status' },
    }},
    { $project: { _id: 0, company: '$_id.company', product_name: '$_id.product_name', active_ingredient: '$_id.active_ingredient', category: '$_id.category', target_crop: '$_id.target_crop', target_issue: '$_id.target_issue', avg_price_pkr: 1, stock_status: 1 }},
    { $sort: { product_name: 1 } },
  ]);
}

async function findProductContext({ crop, disease }) {
  const cp = new RegExp(`^${escapeRegex(crop)}$`, 'i');
  const dp = new RegExp(`^${escapeRegex(disease)}$`, 'i');
  return Product.findOne({ target_crop: cp, target_issue: dp }, {
    _id: 0, record_id: 1, category: 1, target_crop: 1, target_issue: 1,
    avg_price_pkr: 1, region: 1, season: 1, sales_channel: 1,
    source_confidence: 1, stock_status: 1, margin_percent: 1,
  }).lean();
}

module.exports = { findRecommendedProduct, findProductsForCropDisease, findProductContext };
