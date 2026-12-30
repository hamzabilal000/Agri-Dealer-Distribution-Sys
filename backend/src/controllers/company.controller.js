const Company = require('../models/Company');
const path = require('path');
const fs = require('fs');
const { escapeRegex } = require('../utils/text');
const { saveAll } = require('../utils/transaction');
const { sendErrorOnce } = require('../utils/savedRequest');

// @desc    Get all companies
// @route   GET /api/companies
exports.getCompanies = async (req, res) => {
  try {
    const { search, page = 1, limit = 500 } = req.query;
    const query = { isActive: true };
    if (req.branchId) query.branchId = req.branchId;

    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [
        { name: rx },
        { contactPerson: rx },
        { dealershipDetails: rx },
        { email: rx },
        { ntnNumber: rx },
      ];
    }

    const total = await Company.countDocuments(query);
    const companies = await Company.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      count: companies.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      companies,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single company
// @route   GET /api/companies/:id
exports.getCompany = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }
    res.status(200).json({ success: true, company });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create company
// @route   POST /api/companies
exports.createCompany = async (req, res) => {
  try {
    if (req.branchId) req.body.branchId = req.branchId;
    const answer = await saveAll(async () => ({
      success: true,
      message: 'Company created successfully.',
      company: await Company.create(req.body),
    }), { once: req.form, status: 201 });
    res.status(201).json(answer);
  } catch (error) {
    await sendErrorOnce(req, res, error);
  }
};

// @desc    Update company
// @route   PUT /api/companies/:id
exports.updateCompany = async (req, res) => {
  try {
    const company = await Company.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }
    res.status(200).json({
      success: true,
      message: 'Company updated successfully.',
      company,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete company
// @route   DELETE /api/companies/:id
exports.deleteCompany = async (req, res) => {
  try {
    const company = await Company.findOneAndUpdate({ _id: req.params.id, isActive: true }, { isActive: false });
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }
    res.status(200).json({
      success: true,
      message: 'Company deleted successfully.',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Upload files to company
// @route   POST /api/companies/:id/upload
exports.uploadFiles = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded.' });
    }

    const uploadType = req.body.uploadType || 'documents';
    const fileRecords = req.files.map((file) => ({
      filename: file.filename,
      originalName: file.originalname,
      path: `/uploads/${path.basename(file.destination)}/${file.filename}`,
      mimetype: file.mimetype,
      size: file.size,
    }));

    if (uploadType === 'images') {
      company.images.push(...fileRecords);
    } else if (uploadType === 'agreements') {
      company.agreements.push(...fileRecords);
    } else {
      company.documents.push(...fileRecords);
    }

    await company.save();

    res.status(200).json({
      success: true,
      message: `${fileRecords.length} file(s) uploaded successfully.`,
      files: fileRecords,
      company,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a file from company
// @route   DELETE /api/companies/:id/files/:fileId
exports.deleteFile = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    const { fileType } = req.query; // documents, images, agreements
    const fileArray = company[fileType || 'documents'];
    const fileIndex = fileArray.findIndex((f) => f._id.toString() === req.params.fileId);

    if (fileIndex === -1) {
      return res.status(404).json({ success: false, message: 'File not found.' });
    }

    const file = fileArray[fileIndex];
    // Try to delete the physical file
    const filePath = path.join(__dirname, '..', file.path);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    fileArray.splice(fileIndex, 1);
    await company.save();

    res.status(200).json({
      success: true,
      message: 'File deleted successfully.',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all company names (for dropdowns)
// @route   GET /api/companies/names
exports.getCompanyNames = async (req, res) => {
  try {
    const query = { isActive: true };
    if (req.branchId) query.branchId = req.branchId;
    const companies = await Company.find(query).select('name _id').sort({ name: 1 });
    res.status(200).json({ success: true, companies });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
