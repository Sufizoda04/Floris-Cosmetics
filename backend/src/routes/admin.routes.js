'use strict';

/**
 * Admin panel REST API: /api/admin/*
 * Login: bcrypt + qisqa muddatli JWT + urinishlar cheklovi. Qolgan barcha marshrutlar JWT talab qiladi.
 * Owner va staff: dashboard (tushumsiz), buyurtmalar, to'lov tasdig'i, yetkazish, mahsulotlar,
 * kategoriyalar, avto-tarjima, reyslar. Faqat owner: sozlamalar va dashboard'dagi tushum.
 */

const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { adminAuth, requireRole } = require('../middlewares/adminAuth.middleware');
const { AppError } = require('../middlewares/error.middleware');
const upload = require('../services/upload.service');
const auth = require('../controllers/adminAuthController');
const order = require('../controllers/orderController');
const product = require('../controllers/productController');
const batch = require('../controllers/batchController');
const dashboard = require('../controllers/dashboardController');
const settings = require('../controllers/settingsController');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;

// Faqat muvaffaqiyatsiz urinishlar sanaladi: 15 daqiqada 10 ta xato -> vaqtincha bloklanadi
const loginLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  limit: LOGIN_MAX_FAILURES,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({ error: { code: 'TOO_MANY_ATTEMPTS', message: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring" } }),
});

// Mahsulot rasmlari: xotirada, to'g'ridan-to'g'ri Cloudinary'ga (diskka yozilmaydi)
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: upload.MAX_UPLOAD_BYTES, files: 8 },
  fileFilter: (req, file, callback) => {
    if (upload.IMAGE_MIME_TYPES.includes(file.mimetype)) callback(null, true);
    else callback(new AppError('INVALID_FILE_TYPE', 'Faqat JPG, PNG yoki WEBP rasm yuklash mumkin', 400));
  },
}).array('images', 8);

const router = express.Router();

router.post('/auth/login', loginLimiter, auth.login);

router.use(adminAuth()); // owner va staff
router.get('/auth/me', auth.me);
router.get('/dashboard', dashboard.get);

router.get('/orders', order.adminList);
router.get('/orders/:id', order.adminGet);
router.post('/orders/:id/payment/approve', order.adminApprove);
router.post('/orders/:id/payment/reject', order.adminReject);
router.patch('/orders/:id/delivery', order.adminUpdateDelivery);
router.get('/payments/:id/receipt', order.adminReceiptUrl);

router.get('/products', product.adminList);
router.post('/products', product.adminCreate);
router.get('/products/:id', product.adminGet);
router.patch('/products/:id', product.adminUpdate);
router.post('/products/:id/images', imageUpload, product.adminAddImages);
router.post('/products/:id/images/:imageId/main', product.adminMakeMainImage);
router.delete('/products/:id/images/:imageId', product.adminDeleteImage);

router.get('/categories', product.adminListCategories);
router.post('/categories', product.adminCreateCategory);
router.patch('/categories/:id', product.adminUpdateCategory);

router.post('/translate', product.adminTranslate);

router.get('/batches', batch.list);
router.post('/batches', batch.create);
router.get('/batches/available-orders', batch.availableOrders);
router.get('/batches/:id', batch.get);
router.patch('/batches/:id', batch.update);
router.delete('/batches/:id', batch.remove);
router.post('/batches/:id/orders', batch.addOrders);
router.delete('/batches/:id/orders/:orderId', batch.removeOrder);
router.post('/batches/:id/status', batch.advance);
router.get('/batches/:id/export', batch.exportExcel);

router.get('/settings', requireRole('owner'), settings.get);
router.put('/settings', requireRole('owner'), settings.update);

module.exports = router;
