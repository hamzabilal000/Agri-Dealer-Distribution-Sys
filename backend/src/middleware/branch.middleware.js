/**
 * Branch middleware — reads x-branch-id header and attaches to req.branchId
 * Used to isolate all data queries by branch.
 */
const extractBranchId = (req, res, next) => {
  const branchId = req.headers['x-branch-id'];
  if (branchId) {
    req.branchId = branchId;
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
  req.branchId = branchId;
  next();
};

module.exports = { extractBranchId, requireBranchId };
