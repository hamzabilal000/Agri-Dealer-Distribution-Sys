/**
 * Branch middleware — reads x-branch-id header and attaches to req.branchId
 * Used to isolate all data queries by branch.
 * 
 * IMPORTANT: branchId must be cast to mongoose ObjectId so that it works
 * correctly in both .find() queries AND .aggregate() pipelines.
 * (.find() auto-casts strings, but .aggregate() does NOT)
 */
const mongoose = require('mongoose');

const extractBranchId = (req, res, next) => {
  const branchId = req.headers['x-branch-id'];
  if (branchId) {
    try {
      req.branchId = new mongoose.Types.ObjectId(branchId);
    } catch (e) {
      req.branchId = branchId; // fallback if invalid format
    }
  }
  next();
};

/**
 * Strict version — requires branchId on all requests (except branch CRUD itself)
 */
const requireBranchId = (req, res, next) => {
  const branchId = req.headers['x-branch-id'];
  if (!branchId) {
    return res.status(400).json({ success: false, message: 'Branch not selected. Please select a branch first.' });
  }
  try {
    req.branchId = new mongoose.Types.ObjectId(branchId);
  } catch (e) {
    req.branchId = branchId; // fallback if invalid format
  }
  next();
};

module.exports = { extractBranchId, requireBranchId };

