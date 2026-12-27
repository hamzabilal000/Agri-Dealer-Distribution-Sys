const { requestInfo, requestCatalogSeedTemplate, requestAgentChat } = require('../services/ml.service');
const { dayStart, dayEnd } = require('../utils/dates');
const { httpError, sendError } = require('../utils/httpError');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const Sale = require('../models/Sale');
const Payable = require('../models/Payable');
const Branch = require('../models/Branch');
const StockLog = require('../models/StockLog');
const AiNote = require('../models/AiNote');

// Only what the assistant needs. Cost prices, CNIC numbers and addresses never leave the backend.
const INVENTORY_FIELDS = 'productName companyName packagingSize activeIngredient chemicalType targetCrops targetIssues dosePerAcreValue dosePerAcreUnit safetyNotes expiryDate salePricePerUnit quantity unit lowStockThreshold isActive';

async function loadShop(req) {
  const bf = req.branchId ? { branchId: req.branchId } : {};
  const [inventory, customers, branch, unpaid, today, payable] = await Promise.all([
    Inventory.find({ isActive: true, ...bf }).select(INVENTORY_FIELDS).sort({ productName: 1 }).lean(),
    Customer.find({ isActive: true, ...bf }).select('name phone').sort({ name: 1 }).lean(),
    req.branchId ? Branch.findById(req.branchId).select('name').lean() : null,
    Sale.aggregate([
      { $match: { status: { $in: ['credit', 'partial'] }, ...bf } },
      {
        $group: {
          _id: { customer: '$customer', walkin: { $cond: [{ $ifNull: ['$customer', false] }, null, '$customerName'] } },
          name: { $last: '$customerName' }, phone: { $last: '$customerPhone' },
          outstandingBalance: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } },
        },
      },
      { $match: { outstandingBalance: { $gt: 0 } } },
      { $sort: { outstandingBalance: -1 } },
    ]),
    Sale.aggregate([
      { $match: { saleDate: { $gte: dayStart(), $lte: dayEnd() }, ...bf } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
    ]),
    Payable.aggregate([
      { $match: { status: { $ne: 'paid' }, ...bf } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$amount', '$paidAmount'] } } } },
    ]),
  ]);

  const names = new Map(customers.map((c) => [c._id.toString(), c]));
  const owing = unpaid.map((u) => {
    const customer = u._id.customer && names.get(u._id.customer.toString());
    return { customerId: u._id.customer || null, name: customer?.name || u.name, phone: customer?.phone || u.phone || '', outstandingBalance: u.outstandingBalance };
  });
  const totalReceivable = owing.reduce((sum, c) => sum + c.outstandingBalance, 0);

  return {
    shop_name: branch?.name ? `Vehari Zarai Corporation (${branch.name})` : 'Vehari Zarai Corporation',
    inventory,
    customers,
    receivables: { totalReceivable, customers: owing },
    stats: {
      todaySales: today[0]?.total || 0,
      todaySalesCount: today[0]?.count || 0,
      totalReceivable,
      pendingPayables: payable[0]?.total || 0,
      totalStockValue: inventory.reduce((sum, i) => sum + (i.salePricePerUnit || 0) * (i.quantity || 0), 0),
    },
  };
}

exports.getInfo = async (req, res) => {
  try {
    const bf = req.branchId ? { branchId: req.branchId } : {};
    const [info, stockCount, newNotes] = await Promise.all([requestInfo(), Inventory.countDocuments({ isActive: true, ...bf }), AiNote.countDocuments({ status: 'new' })]);
    res.json({ success: true, smart: info.smart, stockCount, newNotes });
  } catch (error) { sendError(res, error); }
};

exports.agentChat = async (req, res) => {
  try {
    const { message = '', imageBase64 = null, history = [], state = {}, bill = null, quick = false } = req.body;
    const text = String(message).trim().slice(0, 2000);
    if (!text && !imageBase64 && !bill) throw httpError(400, 'Write a message or add a photo.');

    const turns = (Array.isArray(history) ? history : []).slice(-8)
      .map((t) => ({ role: t?.role === 'assistant' ? 'assistant' : 'user', content: String(t?.content || '').slice(0, 1500) }));
    const [shop, words] = await Promise.all([
      loadShop(req),
      AiNote.find({ kind: 'word', status: 'approved' }).select('phrase problem -_id').limit(1000).lean(),
    ]);
    const answer = await requestAgentChat({
      ...shop, words, message: text, history: turns, image_base64: imageBase64, bill: bill ? { product: String(bill.product), quantity: Number(bill.quantity) || 0 } : null, quick: Boolean(quick), state: state && typeof state === 'object' ? state : {},
    });
    const { learned, ...reply } = answer;
    if (learned?.phrase && learned?.problem) {
      // Saved for the owner to look at. It changes nothing until he approves it.
      const asked = turns.filter((t) => t.role === 'user').map((t) => t.content).reverse().find((c) => c.toLowerCase().includes(learned.phrase.toLowerCase()));
      await AiNote.updateOne(
        { kind: 'word', phrase: learned.phrase.toLowerCase(), problem: learned.problem },
        { $inc: { count: 1 }, $set: { question: (asked || text).slice(0, 500), askedBy: req.user.username }, $setOnInsert: { status: 'new' } },
        { upsert: true }
      );
    }
    res.json(reply);
  } catch (error) { sendError(res, error); }
};

// "Ghalat hai" under an answer
exports.reportWrong = async (req, res) => {
  try {
    const { question = '', answer = '' } = req.body;
    if (!String(answer).trim()) throw httpError(400, 'Nothing to report.');
    await AiNote.create({ kind: 'wrong', question: String(question).slice(0, 500), answer: String(answer).slice(0, 500), askedBy: req.user.username, count: 1 });
    res.status(201).json({ success: true, message: 'Reported.' });
  } catch (error) { sendError(res, error); }
};

exports.getNotes = async (req, res) => {
  try {
    const [fresh, approved] = await Promise.all([
      AiNote.find({ status: 'new' }).sort({ updatedAt: -1 }).limit(200).lean(),
      AiNote.find({ kind: 'word', status: 'approved' }).sort({ phrase: 1 }).limit(1000).lean(),
    ]);
    res.json({ success: true, fresh, approved });
  } catch (error) { sendError(res, error); }
};

exports.updateNote = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) throw httpError(400, 'Invalid status.');
    const note = await AiNote.findById(req.params.id);
    if (!note) throw httpError(404, 'Not found.');
    if (status === 'approved' && note.kind !== 'word') throw httpError(400, 'Only a word can be approved.');
    // One word has one meaning: approving a new meaning replaces the old one
    if (status === 'approved') await AiNote.updateMany({ kind: 'word', phrase: note.phrase, _id: { $ne: note._id } }, { status: 'rejected' });
    note.status = status;
    await note.save();
    res.json({ success: true, message: status === 'approved' ? 'Word approved.' : 'Removed.' });
  } catch (error) { sendError(res, error); }
};

exports.seedAgronomyStock = async (req, res) => {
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
    sendError(res, error);
  }
};
