const Purchase = require('../models/Purchase');
const Inventory = require('../models/Inventory');
const Payable = require('../models/Payable');
const Company = require('../models/Company');
const { postCash } = require('../services/cashbook.service');
const { moveStockAll } = require('../services/stock.service');
const { httpError, sendError } = require('../utils/httpError');
const { escapeRegex } = require('../utils/text');
const { nextNumber } = require('../utils/numbering');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

const round = (n) => Math.round(n * 100) / 100;

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Create a new purchase
// @route  POST /api/purchases
// ─────────────────────────────────────────────────────────────────────────────
exports.createPurchase = async (req, res) => {
  try {
    const {
      company,
      items,          // [{ inventory, quantity, purchasePrice }]
      paymentMode,    // 'cash' | 'bank_transfer' | 'credit'
      bankReference,
      discountAmount,
      notes,
      purchaseDate,
    } = req.body;

    if (!company || !items || !items.length) throw httpError(400, 'Company and at least one item are required.');

    // Validate items and compute totals
    const check = async () => {
      const companyDoc = await Company.findById(company);
      if (!companyDoc) throw httpError(404, 'Company not found.');

      const enrichedItems = [];
      let totalAmount = 0;
      for (const item of items) {
        const inv = await Inventory.findById(item.inventory);
        if (!inv) throw httpError(404, `Inventory item not found: ${item.inventory}`);
        const qty = Number(item.quantity);
        const price = Number(item.purchasePrice);
        if (!(qty > 0) || !(price >= 0)) throw httpError(400, `Enter a valid quantity and price for ${inv.productName}.`);
        const lineTotal = round(qty * price);
        totalAmount += lineTotal;
        enrichedItems.push({
          inventory: inv._id,
          productName: inv.productName,
          quantity: qty,
          unit: inv.unit,
          purchasePrice: price,
          totalPrice: lineTotal,
          returnedQuantity: 0,
        });
      }

      const discount = Number(discountAmount) || 0;
      if (discount < 0 || discount > totalAmount) throw httpError(400, 'Discount cannot be more than the bill.');
      return { companyDoc, enrichedItems, totalAmount, discount, netTotal: round(totalAmount - discount) };
    };

    await check(); // a refused purchase does not use up a number
    const purchaseNumber = await nextNumber({ model: 'Purchase', field: 'purchaseNumber', prefix: 'PO' });

    const answer = await saveAll(async () => {
      const { companyDoc, enrichedItems, totalAmount, discount, netTotal } = await check();
      const purchase = await Purchase.create({
        purchaseNumber,
        company,
        companyName: companyDoc.name,
        items: enrichedItems,
        totalAmount,
        discountAmount: discount,
        paidAmount: paymentMode === 'credit' ? 0 : netTotal,
        paymentMode,
        bankReference: bankReference || '',
        notes: notes || '',
        purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
        status: paymentMode === 'credit' ? 'pending' : 'paid',
        payments:
          paymentMode !== 'credit'
            ? [{ amount: netTotal, mode: paymentMode, reference: bankReference || '', date: new Date() }]
            : [],
        branchId: req.branchId || null,
      });

      // If credit → create / update payable for company
      if (paymentMode === 'credit') {
        const payable = await Payable.create({
          company,
          companyName: companyDoc.name,
          amount: netTotal,
          paidAmount: 0,
          description: `Purchase ${purchase.purchaseNumber}`,
          status: 'pending',
          branchId: req.branchId || null,
        });
        purchase.payable = payable._id;
        await purchase.save();
      }

      await moveStockAll(enrichedItems.map((item) => ({
        inventoryId: item.inventory, change: item.quantity, reason: `Purchase ${purchase.purchaseNumber}`, branchId: req.branchId, user: req.user?.username,
      })));
      if (paymentMode === 'cash') {
        await postCash({ type: 'purchase', description: `Purchase ${purchase.purchaseNumber} - ${companyDoc.name}`, amount: -netTotal, reference: purchase.purchaseNumber, referenceModel: 'Purchase', referenceId: purchase._id, branchId: req.branchId });
      }
      return { success: true, message: 'Purchase created successfully.', purchase };
    }, { cash: req.branchId || null, once: req.form, status: 201 });

    res.status(201).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Get all purchases (with filters)
// @route  GET /api/purchases
// ─────────────────────────────────────────────────────────────────────────────
exports.getPurchases = async (req, res) => {
  try {
    const { company, status, search, page = 1, limit = 500 } = req.query;
    const filter = {};
    if (req.branchId) filter.branchId = req.branchId;
    if (company) filter.company = company;
    if (status) filter.status = status;
    if (search) filter.$or = [{ purchaseNumber: { $regex: escapeRegex(search), $options: 'i' } }, { companyName: { $regex: escapeRegex(search), $options: 'i' } }];

    const total = await Purchase.countDocuments(filter);
    const purchases = await Purchase.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    res.json({ success: true, purchases, total, page: Number(page) });
  } catch (error) {
    sendError(res, error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Get a single purchase
// @route  GET /api/purchases/:id
// ─────────────────────────────────────────────────────────────────────────────
exports.getPurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) return res.status(404).json({ success: false, message: 'Purchase not found.' });
    res.json({ success: true, purchase });
  } catch (error) {
    sendError(res, error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Record a payment against a purchase
// @route  POST /api/purchases/:id/pay
// ─────────────────────────────────────────────────────────────────────────────
exports.recordPayment = async (req, res) => {
  try {
    const { amount, mode = 'cash', reference, notes } = req.body;
    if (!(Number(amount) > 0)) throw httpError(400, 'Valid payment amount is required.');
    const answer = await saveAll(async () => {
      const purchase = await Purchase.findById(req.params.id);
      if (!purchase) throw httpError(404, 'Purchase not found.');

      const remaining = round(purchase.remainingAmount);
      if (remaining <= 0) throw httpError(400, 'This purchase is already paid.');
      if (Number(amount) > remaining) throw httpError(400, `Only ₨${remaining.toLocaleString()} is due on this purchase.`);
      const payAmt = round(Number(amount));

      purchase.paidAmount = round(purchase.paidAmount + payAmt);
      purchase.payments.push({ amount: payAmt, mode, reference: reference || '', date: new Date(), notes: notes || '' });
      purchase.status = purchase.remainingAmount <= 0 ? 'paid' : 'partial';
      await purchase.save();

      if (purchase.payable) {
        const payable = await Payable.findById(purchase.payable);
        if (payable) {
          payable.paidAmount = Math.min(payable.amount, round(payable.paidAmount + payAmt));
          payable.status = payable.paidAmount >= payable.amount ? 'paid' : 'partial';
          await payable.save();
        }
      }
      if (mode === 'cash') {
        await postCash({ type: 'payment', description: `Payment to ${purchase.companyName} for ${purchase.purchaseNumber}`, amount: -payAmt, reference: purchase.purchaseNumber, referenceModel: 'Purchase', referenceId: purchase._id, branchId: req.branchId });
      }
      return { success: true, message: 'Payment recorded.', purchase };
    }, { cash: req.branchId || null, once: req.form });
    res.json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Create a purchase return
// @route  POST /api/purchases/:id/return
// ─────────────────────────────────────────────────────────────────────────────
exports.createReturn = async (req, res) => {
  try {
    const { items, reason } = req.body;
    // items: [{ inventory, quantity }]
    if (!items || !items.length) {
      return res.status(400).json({ success: false, message: 'Return items required.' });
    }

    const answer = await saveAll(async () => {
      const purchase = await Purchase.findById(req.params.id);
      if (!purchase) throw httpError(404, 'Purchase not found.');

      const share = purchase.totalAmount > 0 ? (purchase.totalAmount - purchase.discountAmount) / purchase.totalAmount : 1;
      const returnItems = [];
      let totalReturnAmount = 0;
      for (const ri of items) {
        const purchaseItem = purchase.items.find((pi) => pi.inventory.toString() === String(ri.inventory));
        if (!purchaseItem) throw httpError(400, 'Item is not in this purchase.');
        const qty = Number(ri.quantity);
        const max = purchaseItem.quantity - purchaseItem.returnedQuantity;
        if (!(qty > 0) || qty > max) throw httpError(400, `You can return up to ${max} of ${purchaseItem.productName}.`);
        const totalPrice = round(qty * purchaseItem.purchasePrice * share);
        totalReturnAmount += totalPrice;
        purchaseItem.returnedQuantity += qty;
        returnItems.push({ inventory: purchaseItem.inventory, productName: purchaseItem.productName, quantity: qty, purchasePrice: purchaseItem.purchasePrice, totalPrice });
      }
      totalReturnAmount = round(totalReturnAmount);
      const returnNumber = `${purchase.purchaseNumber}-R${String(purchase.returns.length + 1).padStart(2, '0')}`;

      // Fails here, before anything is saved, when the goods are no longer in stock
      await moveStockAll(returnItems.map((r) => ({ inventoryId: r.inventory, change: -r.quantity, reason: `Return ${returnNumber}`, branchId: req.branchId, user: req.user?.username })));

      purchase.returns.push({ returnNumber, items: returnItems, totalReturnAmount, reason: reason || '', adjustedFromPayable: !!purchase.payable, returnedAt: new Date() });
      const net = round(purchase.totalAmount - purchase.discountAmount - purchase.returns.reduce((s, r) => s + r.totalReturnAmount, 0));
      const refund = round(Math.max(0, purchase.paidAmount - net));
      if (refund > 0) {
        const mode = purchase.paymentMode === 'bank_transfer' ? 'bank_transfer' : 'cash';
        purchase.paidAmount = round(purchase.paidAmount - refund);
        purchase.payments.push({ amount: -refund, mode, date: new Date(), notes: `Refund ${returnNumber}` });
        if (mode === 'cash') {
          await postCash({ type: 'adjustment', description: `Refund from ${purchase.companyName} for ${returnNumber}`, amount: refund, reference: returnNumber, referenceModel: 'Purchase', referenceId: purchase._id, branchId: req.branchId });
        }
      }
      purchase.status = net <= 0 ? 'returned' : purchase.paidAmount >= net ? 'paid' : purchase.paidAmount > 0 ? 'partial' : 'pending';

      if (purchase.payable) {
        const payable = await Payable.findById(purchase.payable);
        if (payable) {
          payable.amount = Math.max(0, net);
          payable.paidAmount = Math.min(payable.paidAmount, payable.amount);
          payable.status = payable.paidAmount >= payable.amount ? 'paid' : payable.paidAmount > 0 ? 'partial' : 'pending';
          await payable.save();
        }
      }
      await purchase.save();
      return { success: true, message: `Return ${returnNumber} recorded.`, purchase };
    }, { cash: req.branchId || null, once: req.form });
    res.json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Get outstanding payable summary per company
// @route  GET /api/purchases/payable-summary
// ─────────────────────────────────────────────────────────────────────────────
exports.getPayableSummary = async (req, res) => {
  try {
    const bf = {};
    if (req.branchId) bf.branchId = req.branchId;
    const summary = await Payable.aggregate([
      { $match: { status: { $in: ['pending', 'partial'] }, ...bf } },
      {
        $group: {
          _id: '$company',
          companyName: { $first: '$companyName' },
          totalOwed: { $sum: '$amount' },
          totalPaid: { $sum: '$paidAmount' },
        },
      },
      {
        $project: {
          companyName: 1,
          totalOwed: 1,
          totalPaid: 1,
          outstanding: { $subtract: ['$totalOwed', '$totalPaid'] },
        },
      },
      { $sort: { outstanding: -1 } },
    ]);
    res.json({ success: true, summary });
  } catch (error) {
    sendError(res, error);
  }
};
