const Purchase = require('../models/Purchase');
const Inventory = require('../models/Inventory');
const Payable = require('../models/Payable');
const StockLog = require('../models/StockLog');
const Company = require('../models/Company');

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

    if (!company || !items || !items.length) {
      return res.status(400).json({ success: false, message: 'Company and at least one item are required.' });
    }

    const companyDoc = await Company.findById(company);
    if (!companyDoc) return res.status(404).json({ success: false, message: 'Company not found.' });

    // Validate items and compute totals
    const enrichedItems = [];
    let totalAmount = 0;

    for (const item of items) {
      const inv = await Inventory.findById(item.inventory);
      if (!inv) {
        return res.status(404).json({ success: false, message: `Inventory item not found: ${item.inventory}` });
      }
      const qty = Number(item.quantity);
      const price = Number(item.purchasePrice);
      const lineTotal = qty * price;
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
    const netTotal = totalAmount - discount;
    const paidAmount = paymentMode === 'credit' ? 0 : netTotal;

    // Build purchase record
    const purchase = await Purchase.create({
      company,
      companyName: companyDoc.name,
      items: enrichedItems,
      totalAmount,
      discountAmount: discount,
      paidAmount,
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

    // Update stock (increase quantity for each item)
    for (const item of enrichedItems) {
      const inv = await Inventory.findById(item.inventory);
      const prev = inv.quantity;
      inv.quantity += item.quantity;
      await inv.save();
      await StockLog.create({
        inventory: inv._id,
        productName: inv.productName,
        company: company,
        companyName: companyDoc.name,
        type: 'IN',
        quantity: item.quantity,
        previousQuantity: prev,
        newQuantity: inv.quantity,
        reason: `Purchase ${purchase.purchaseNumber}`,
        branchId: req.branchId || null,
      });
    }

    res.status(201).json({ success: true, message: 'Purchase created successfully.', purchase });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Get all purchases (with filters)
// @route  GET /api/purchases
// ─────────────────────────────────────────────────────────────────────────────
exports.getPurchases = async (req, res) => {
  try {
    const { company, status, search, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (req.branchId) filter.branchId = req.branchId;
    if (company) filter.company = company;
    if (status) filter.status = status;
    if (search) filter.purchaseNumber = { $regex: search, $options: 'i' };

    const total = await Purchase.countDocuments(filter);
    const purchases = await Purchase.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    res.json({ success: true, purchases, total, page: Number(page) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// @desc   Record a payment against a purchase
// @route  POST /api/purchases/:id/pay
// ─────────────────────────────────────────────────────────────────────────────
exports.recordPayment = async (req, res) => {
  try {
    const { amount, mode, reference, notes } = req.body;
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid payment amount is required.' });
    }

    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) return res.status(404).json({ success: false, message: 'Purchase not found.' });

    const remaining = purchase.totalAmount - purchase.discountAmount - purchase.paidAmount;
    const payAmt = Math.min(Number(amount), remaining);

    purchase.paidAmount += payAmt;
    purchase.payments.push({ amount: payAmt, mode: mode || 'cash', reference: reference || '', date: new Date(), notes: notes || '' });

    const newRemaining = purchase.totalAmount - purchase.discountAmount - purchase.paidAmount;
    purchase.status = newRemaining <= 0 ? 'paid' : 'partial';

    // Reduce the linked payable
    if (purchase.payable) {
      const payable = await Payable.findById(purchase.payable);
      if (payable) {
        payable.paidAmount = Math.min(payable.amount, payable.paidAmount + payAmt);
        payable.status = payable.paidAmount >= payable.amount ? 'paid' : 'partial';
        await payable.save();
      }
    }

    await purchase.save();
    res.json({ success: true, message: 'Payment recorded.', purchase });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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

    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) return res.status(404).json({ success: false, message: 'Purchase not found.' });

    const returnItems = [];
    let totalReturnAmount = 0;

    for (const ri of items) {
      const purchaseItem = purchase.items.find(
        (pi) => pi.inventory.toString() === ri.inventory
      );
      if (!purchaseItem) {
        return res.status(400).json({ success: false, message: `Item not found in purchase: ${ri.inventory}` });
      }
      const maxReturnable = purchaseItem.quantity - purchaseItem.returnedQuantity;
      const retQty = Math.min(Number(ri.quantity), maxReturnable);
      if (retQty <= 0) {
        return res.status(400).json({ success: false, message: `No returnable quantity for ${purchaseItem.productName}` });
      }
      const lineReturn = retQty * purchaseItem.purchasePrice;
      totalReturnAmount += lineReturn;

      purchaseItem.returnedQuantity += retQty;
      returnItems.push({
        inventory: purchaseItem.inventory,
        productName: purchaseItem.productName,
        quantity: retQty,
        purchasePrice: purchaseItem.purchasePrice,
        totalPrice: lineReturn,
      });

      // Reduce stock
      const inv = await Inventory.findById(purchaseItem.inventory);
      if (inv) {
        const prev = inv.quantity;
        inv.quantity = Math.max(0, inv.quantity - retQty);
        await inv.save();
        await StockLog.create({
          inventory: inv._id,
          productName: inv.productName,
          company: purchase.company,
          companyName: purchase.companyName,
          type: 'OUT',
          quantity: retQty,
          previousQuantity: prev,
          newQuantity: inv.quantity,
          reason: `Return against ${purchase.purchaseNumber}`,
        });
      }
    }

    const returnCount = purchase.returns.length + 1;
    const returnNumber = `${purchase.purchaseNumber}-R${String(returnCount).padStart(2, '0')}`;

    purchase.returns.push({
      returnNumber,
      items: returnItems,
      totalReturnAmount,
      reason: reason || '',
      adjustedFromPayable: !!purchase.payable,
      returnedAt: new Date(),
    });

    // Adjust linked payable if purchase was credit
    if (purchase.payable) {
      const payable = await Payable.findById(purchase.payable);
      if (payable) {
        payable.amount = Math.max(0, payable.amount - totalReturnAmount);
        payable.status = payable.paidAmount >= payable.amount ? 'paid' : payable.paidAmount > 0 ? 'partial' : 'pending';
        await payable.save();
      }
    }

    await purchase.save();
    res.json({ success: true, message: `Return ${returnNumber} recorded.`, purchase });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
  }
};
