const { requestPrediction } = require('../services/ml.service');
const { findProductContext, findProductsForCropDisease, findRecommendedProduct } = require('../services/product.service');
const { parsePredictionInput } = require('../utils/text');

exports.predictProduct = async (req, res, next) => {
  try {
    const normalized = parsePredictionInput(req.body);
    const context = await findProductContext(normalized);
    const prediction = await requestPrediction({ ...normalized, context });
    const productName = prediction.product_name || prediction.predicted_product;

    if (!productName) {
      return res.status(502).json({ success: false, message: 'ML service did not return a product name.' });
    }

    const product = await findRecommendedProduct({
      productName, crop: normalized.crop, disease: normalized.disease,
    });
    const products = await findProductsForCropDisease(normalized);

    if (!product) {
      return res.status(404).json({ success: false, message: `No product found for "${productName}".` });
    }

    res.json({
      success: true,
      normalized: { crop: normalized.crop, disease: normalized.disease },
      prediction: { product_name: productName, confidence: prediction.confidence ?? null },
      product,
      products: products.length ? products : [product],
    });
  } catch (error) {
    next(error);
  }
};
