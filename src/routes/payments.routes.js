// src/routes/payments.routes.js
import express from 'express';
import { createCheckoutPreference, webhookHandler } from '../controllers/payments/mp.controller.js';
const router = express.Router();

router.post('/mercadopago/checkout', createCheckoutPreference);
router.post('/mercadopago/webhook', express.json({ type: '*/*' }), webhookHandler);

export default router;
