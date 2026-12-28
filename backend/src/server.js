require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');

const { connectDatabase } = require('./config/db');
const { seedAdmin } = require('./utils/seed');
const { errorHandler, notFoundHandler } = require('./middleware/error.middleware');
const { protect } = require('./middleware/auth.middleware');
const { extractBranchId } = require('./middleware/branch.middleware');

// Import Routes
const authRoutes = require('./routes/auth.routes');
const companyRoutes = require('./routes/company.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const stockLogRoutes = require('./routes/stocklog.routes');
const payableRoutes = require('./routes/payable.routes');
const notificationRoutes = require('./routes/notification.routes');
const predictionRoutes = require('./routes/prediction.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const purchaseRoutes = require('./routes/purchase.routes');
const customerRoutes = require('./routes/customer.routes');
const saleRoutes = require('./routes/sale.routes');
const accountsRoutes = require('./routes/accounts.routes');
const reportsRoutes = require('./routes/reports.routes');
const branchRoutes = require('./routes/branch.routes');

const app = express();
const PORT = process.env.PORT || 5005;

// Trust proxy for production (Render/Vercel)
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Security Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 2000, // one shop shares one internet address and the bell checks every 30 seconds
  message: { success: false, message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Slow down password guessing: only failed logins are counted
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  message: { success: false, message: 'Too many wrong passwords. Please wait 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// CORS
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));

// Body Parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(morgan('dev'));

// Static Files for Uploads (company papers, so login is needed)
app.use('/uploads', protect, express.static(path.join(__dirname, 'uploads')));

// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'greenvault-backend', timestamp: new Date().toISOString() });
});

// Extract branch context for all API requests
app.use('/api', extractBranchId);

// API Routes
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/stocklogs', stockLogRoutes);
app.use('/api/payables', payableRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/predict', predictionRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/branches', branchRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

// Start Server
const startServer = async () => {
  await connectDatabase();
  await seedAdmin();

  // Start alert scheduler
  const { startAlertScheduler } = require('./utils/alertScheduler');
  startAlertScheduler();

  app.listen(PORT, () => {
    console.log(`\n🌿 GreenVault Backend is active`);
    console.log(`📊 Port: ${PORT}`);
    console.log(`📊 Mode: ${process.env.NODE_ENV || 'development'}\n`);
  });
};

startServer().catch((error) => {
  console.error('Failed to start GreenVault backend:', error);
  process.exit(1);
});
