const {
  requestHealth,
  requestModelInfo,
  requestCatalogSeedTemplate,
  requestPrediction,
  requestImageDiagnosis,
  requestDosageCalculation,
  requestAgentChat,
} = require('../services/ml.service');
const { findProductContext, findProductsForCropDisease, findRecommendedProduct } = require('../services/product.service');
const { parsePredictionInput } = require('../utils/text');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const Sale = require('../models/Sale');
const Payable = require('../models/Payable');
const Branch = require('../models/Branch');
const StockLog = require('../models/StockLog');

async function loadBranchSnapshot(req) {
  const bf = {};
  if (req.branchId) bf.branchId = req.branchId;

  const [inventoryItems, customers, companies, branchDoc] = await Promise.all([
    Inventory.find({ isActive: true, ...bf }).sort({ quantity: -1 }).lean({ virtuals: true }),
    Customer.find({ isActive: true, ...bf }).sort({ name: 1 }).lean(),
    Company.find({ isActive: true, ...bf }).select('name phone').lean(),
    req.branchId ? Branch.findById(req.branchId).select('name').lean() : Promise.resolve(null),
  ]);

  const now = new Date();
  const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const pktOffset = 5 * 60 * 60 * 1000;
  const nowPKT = new Date(now.getTime() + pktOffset);
  const todayStart = new Date(Date.UTC(nowPKT.getUTCFullYear(), nowPKT.getUTCMonth(), nowPKT.getUTCDate()) - pktOffset);
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

  const lowStockCount = inventoryItems.filter((i) => i.quantity <= i.lowStockThreshold).length;
  const expiredCount = inventoryItems.filter((i) => i.expiryDate && new Date(i.expiryDate) < now).length;
  const expiringSoonCount = inventoryItems.filter((i) => {
    if (!i.expiryDate) return false;
    const d = new Date(i.expiryDate);
    return d > now && d <= thirtyDays;
  }).length;
  const totalStockValue = inventoryItems.reduce(
    (sum, i) => sum + Number(i.salePricePerUnit || i.salePrice || 0) * Number(i.quantity || 0),
    0
  );

  const [todaySalesAgg, unpaidSales, payablesAgg] = await Promise.all([
    Sale.aggregate([
      { $match: { saleDate: { $gte: todayStart, $lte: todayEnd }, ...bf } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 }, cashCollected: { $sum: '$paidAmount' } } },
    ]),
    Sale.find({ status: { $in: ['credit', 'partial'] }, ...bf }).sort({ saleDate: -1 }).lean(),
    Payable.aggregate([
      { $match: { status: { $in: ['pending', 'partial'] }, ...bf } },
      { $group: { _id: '$company', companyName: { $first: '$companyName' }, totalOwed: { $sum: '$amount' }, totalPaid: { $sum: '$paidAmount' } } },
    ]),
  ]);

  const recMap = new Map();
  for (const s of unpaidSales) {
    const owed = Math.max(0, Number(s.totalAmount || 0) - Number(s.paidAmount || 0));
    if (owed <= 0) continue;
    const key = s.customer ? s.customer.toString() : `walkin_${s.customerName || 'Walk-in'}`;
    if (!recMap.has(key)) {
      recMap.set(key, {
        customerId: s.customer || null,
        name: s.customerName || 'Walk-in Customer',
        phone: s.customerPhone || '',
        outstandingBalance: 0,
        saleCount: 0,
      });
    }
    const entry = recMap.get(key);
    entry.outstandingBalance += owed;
    entry.saleCount += 1;
  }

  const owingCustomers = Array.from(recMap.values()).sort((a, b) => b.outstandingBalance - a.outstandingBalance);
  const totalReceivable = owingCustomers.reduce((sum, c) => sum + c.outstandingBalance, 0);
  const payablesSummaryList = payablesAgg.map((p) => ({
    companyName: p.companyName,
    outstanding: Math.max(0, Number(p.totalOwed || 0) - Number(p.totalPaid || 0)),
  }));
  const pendingPayables = payablesSummaryList.reduce((sum, p) => sum + p.outstanding, 0);

  return {
    branchName: branchDoc?.name || 'Vehari Zarai Corp',
    inventoryItems,
    customers,
    companies,
    dashboardStats: {
      totalCompanies: companies.length,
      totalProducts: inventoryItems.length,
      totalCustomers: customers.length,
      lowStockCount,
      expiredCount,
      expiringSoonCount,
      totalStockValue,
      pendingPayables,
      totalReceivable,
      receivableCustomerCount: owingCustomers.length,
      todaySales: todaySalesAgg[0]?.total || 0,
      todaySalesCount: todaySalesAgg[0]?.count || 0,
      todayCashCollected: todaySalesAgg[0]?.cashCollected || 0,
    },
    receivables: {
      totalReceivable,
      customers: owingCustomers,
    },
    payablesSummary: {
      totalPayable: pendingPayables,
      summary: payablesSummaryList,
    },
  };
}

function extractImageBase64(req) {
  if (req.file && req.file.buffer) {
    return `data:${req.file.mimetype || 'image/jpeg'};base64,${req.file.buffer.toString('base64')}`;
  }
  return req.body?.imageBase64 || req.body?.image_base64 || null;
}

exports.getModelInfo = async (req, res, next) => {
  try {
    const bf = req.branchId ? { branchId: req.branchId } : {};
    const [info, health, branchInventoryCount, agronomyReadyCount] = await Promise.all([
      requestModelInfo(),
      requestHealth().catch(() => ({ gemini_configured: false })),
      Inventory.countDocuments({ isActive: true, ...bf }),
      Inventory.countDocuments({
        isActive: true,
        ...bf,
        $or: [
          { 'targetIssues.0': { $exists: true } },
          { activeIngredient: { $ne: '' } },
          { chemicalType: { $ne: '' } },
        ],
      }),
    ]);

    res.json({
      ...info,
      gemini_configured: Boolean(health?.gemini_configured),
      gemini_model: health?.gemini_model || 'gemini-2.5-flash',
      branch_inventory_count: branchInventoryCount,
      agronomy_ready_count: agronomyReadyCount,
    });
  } catch (error) {
    next(error);
  }
};

exports.predictProduct = async (req, res, next) => {
  try {
    const normalized = parsePredictionInput(req.body);
    const areaValue = Number(req.body.areaValue || req.body.area_value || 1);
    const areaUnit = req.body.areaUnit || req.body.area_unit || 'killa';

    const bf = req.branchId ? { branchId: req.branchId } : {};
    const [context, inventoryItems] = await Promise.all([
      findProductContext(normalized).catch(() => null),
      Inventory.find({ isActive: true, ...bf }).lean({ virtuals: true }),
    ]);

    const prediction = await requestPrediction({
      ...normalized,
      area_value: areaValue,
      area_unit: areaUnit,
      inventory_items: inventoryItems,
      context,
    });
    const productName = prediction.product_name || prediction.predicted_product;

    if (!productName) {
      return res.status(502).json({ success: false, message: 'AI service did not return a product name.' });
    }

    const [product, products] = await Promise.all([
      findRecommendedProduct({ productName, crop: normalized.crop, disease: normalized.disease }).catch(() => null),
      findProductsForCropDisease(normalized).catch(() => []),
    ]);

    res.json({
      success: true,
      normalized: { crop: normalized.crop, disease: normalized.disease },
      prediction: { product_name: productName, confidence: prediction.confidence ?? null },
      product: product || null,
      products: products?.length ? products : (product ? [product] : []),
      agronomy: prediction.agronomy || null,
      stock_matches: prediction.stock_matches || null,
    });
  } catch (error) {
    next(error);
  }
};

exports.diagnoseCropImage = async (req, res, next) => {
  try {
    const imageBase64 = extractImageBase64(req);
    if (!imageBase64) {
      return res.status(400).json({ success: false, message: 'Please upload a crop or leaf image.' });
    }

    const areaValue = Number(req.body.areaValue || req.body.area_value || 1);
    const areaUnit = req.body.areaUnit || req.body.area_unit || 'killa';

    const bf = req.branchId ? { branchId: req.branchId } : {};
    const inventoryItems = await Inventory.find({ isActive: true, ...bf }).lean({ virtuals: true });

    const diagnosis = await requestImageDiagnosis({
      image_base64: imageBase64,
      area_value: areaValue,
      area_unit: areaUnit,
      inventory_items: inventoryItems,
    });

    res.json({
      success: true,
      ...diagnosis,
    });
  } catch (error) {
    next(error);
  }
};

exports.calculateDosage = async (req, res, next) => {
  try {
    const {
      inventoryId,
      productName,
      dosePerAcreValue,
      dosePerAcreUnit,
      packagingSize,
      salePricePerUnit,
      availableQuantity,
      inventoryUnit,
      areaValue = 1,
      areaUnit = 'killa',
      waterLitersPerAcre = 100,
    } = req.body;

    let item = null;
    if (inventoryId) {
      item = await Inventory.findById(inventoryId).lean();
    }

    const result = await requestDosageCalculation({
      product_name: item?.productName || productName || 'Agri Product',
      dose_per_acre_value: Number(dosePerAcreValue || item?.dosePerAcreValue || 200),
      dose_per_acre_unit: dosePerAcreUnit || item?.dosePerAcreUnit || 'ml',
      packaging_size: packagingSize || item?.packagingSize || '500ml',
      sale_price_per_unit: Number(salePricePerUnit ?? item?.salePricePerUnit ?? item?.salePrice ?? 0),
      available_quantity: item ? Number(item.quantity) : (availableQuantity !== undefined ? Number(availableQuantity) : null),
      inventory_unit: inventoryUnit || item?.unit || 'bottles',
      area_value: Number(areaValue || 1),
      area_unit: areaUnit || 'killa',
      water_liters_per_acre: Number(waterLitersPerAcre || 100),
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
};

exports.agentChat = async (req, res, next) => {
  try {
    const message = String(req.body.message || '').trim();
    const imageBase64 = extractImageBase64(req);

    if (!message && !imageBase64) {
      return res.status(400).json({ success: false, message: 'Message or crop image is required.' });
    }

    let history = [];
    if (Array.isArray(req.body.history)) {
      history = req.body.history;
    } else if (typeof req.body.history === 'string' && req.body.history.trim()) {
      try {
        history = JSON.parse(req.body.history);
      } catch {
        history = [];
      }
    }

    const areaValue = Number(req.body.areaValue || req.body.area_value || 1);
    const areaUnit = req.body.areaUnit || req.body.area_unit || 'killa';
    const geminiApiKey = req.body.geminiApiKey || req.headers['x-gemini-api-key'] || null;

    const snapshot = await loadBranchSnapshot(req);

    const agentResponse = await requestAgentChat({
      message,
      history,
      image_base64: imageBase64,
      area_value: areaValue,
      area_unit: areaUnit,
      branch_name: snapshot.branchName,
      user_name: req.user?.fullName || req.user?.username || 'Shop Owner',
      inventory_items: snapshot.inventoryItems,
      customers: snapshot.customers,
      companies: snapshot.companies,
      dashboard_stats: snapshot.dashboardStats,
      receivables: snapshot.receivables,
      payables_summary: snapshot.payablesSummary,
      gemini_api_key: geminiApiKey,
    });

    res.json(agentResponse);
  } catch (error) {
    next(error);
  }
};

exports.seedAgronomyStock = async (req, res, next) => {
  try {
    const { products = [] } = await requestCatalogSeedTemplate();
    const bf = req.branchId ? { branchId: req.branchId } : {};

    const existingItems = await Inventory.find({ isActive: true, ...bf }).select('productName').lean();
    const existingNames = new Set(existingItems.map((i) => i.productName.trim().toLowerCase()));

    const companyCache = new Map();
    const existingCompanies = await Company.find({ isActive: true, ...bf }).lean();
    for (const c of existingCompanies) {
      companyCache.set(c.name.trim().toLowerCase(), c);
    }

    let createdCount = 0;
    const createdProducts = [];

    for (const prod of products) {
      const pnameLower = prod.productName.trim().toLowerCase();
      if (existingNames.has(pnameLower)) continue;

      const cnameKey = prod.companyName.trim().toLowerCase();
      let companyDoc = companyCache.get(cnameKey);
      if (!companyDoc) {
        companyDoc = await Company.create({
          name: prod.companyName,
          dealershipDetails: 'Authorized Agro-Chemical Supplier',
          branchId: req.branchId || null,
        });
        companyCache.set(cnameKey, companyDoc);
      }

      const qty = Number(prod.quantity || 25);
      const ppUnit = Number(prod.purchasePricePerUnit || 0);
      const spUnit = Number(prod.salePricePerUnit || 0);

      const inv = await Inventory.create({
        branchId: req.branchId || null,
        company: companyDoc._id,
        companyName: companyDoc.name,
        productName: prod.productName,
        productType: prod.productType || '',
        packagingSize: prod.packagingSize || '',
        packagingForm: prod.packagingForm || 'liquid',
        chemicalType: prod.chemicalType || prod.activeIngredient || '',
        activeIngredient: prod.activeIngredient || prod.chemicalType || '',
        targetCrops: prod.targetCrops || [],
        targetIssues: prod.targetIssues || [],
        dosePerAcreValue: Number(prod.dosePerAcreValue || 0),
        dosePerAcreUnit: prod.dosePerAcreUnit || '',
        applicationMethod: prod.applicationMethod || '',
        safetyNotes: prod.safetyNotes || '',
        purchasePricePerUnit: ppUnit,
        salePricePerUnit: spUnit,
        purchasePrice: ppUnit * qty,
        salePrice: spUnit * qty,
        quantity: qty,
        unit: prod.unit || 'bottles',
        lowStockThreshold: Number(prod.lowStockThreshold || 8),
        purchaseMode: 'debit',
        notes: 'Seeded Pakistani Agronomy Catalog',
      });

      await StockLog.create({
        inventory: inv._id,
        company: companyDoc._id,
        productName: inv.productName,
        companyName: companyDoc.name,
        type: 'IN',
        quantity: qty,
        previousQuantity: 0,
        newQuantity: qty,
        reason: 'Agronomy catalog seed',
        performedBy: req.user?.username || 'admin',
        branchId: req.branchId || null,
      });

      createdCount += 1;
      createdProducts.push(inv.productName);
    }

    res.status(201).json({
      success: true,
      createdCount,
      createdProducts,
      message:
        createdCount > 0
          ? `Added ${createdCount} Pakistani pesticide & micronutrient products to active branch stock.`
          : 'All sample agronomy products are already present in this branch.',
    });
  } catch (error) {
    next(error);
  }
};
