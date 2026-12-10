'use strict';

/**
 * Mini App REST API: /api/app/*
 * Har bir so'rov Telegram initData (Authorization: tma <initData>) bilan tekshiriladi.
 */

const express = require('express');
const multer = require('multer');
const { telegramAuth } = require('../middlewares/telegramAuth.middleware');
const { AppError } = require('../middlewares/error.middleware');
const upload = require('../services/upload.service');
const user = require('../controllers/userController');
const product = require('../controllers/productController');
const cart = require('../controllers/cartController');
const order = require('../controllers/orderController');

// Fayl faqat xotirada turadi va to'g'ridan-to'g'ri Cloudinary'ga yuboriladi (diskka yozilmaydi)
const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: upload.MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (req, file, callback) => {
    if (upload.RECEIPT_MIME_TYPES.includes(file.mimetype)) callback(null, true);
    else callback(new AppError('INVALID_FILE_TYPE', 'Faqat rasm (JPG, PNG, WEBP, HEIC) yoki PDF yuklash mumkin', 400));
  },
}).single('receipt');

const router = express.Router();

router.use(telegramAuth());

router.get('/me', user.getMe);
router.patch('/me', user.updateMe);

router.get('/categories', product.listCategories);
router.get('/brands', product.listBrands);
router.get('/products', product.listProducts);
router.get('/products/:id', product.getProduct);

router.post('/cart/quote', cart.quote);

router.get('/checkout/info', order.getCheckoutInfo);
router.post('/orders', order.create);
router.get('/orders', order.list);
router.get('/orders/:id', order.get);
router.post('/orders/:id/receipt', receiptUpload, order.uploadReceipt);

module.exports = router;
