import express from 'express';
import { paymentController } from '../controllers/payment.controller.js';
import { createPaymentController } from '../controllers/payment.controller.js';

const router = express.Router();

// Phase 7 — initiate payment against the gateway.
// Mounted at /api/payments in app.js, so this resolves to POST /api/payments.
router.post('/', createPaymentController);

// Legacy endpoints retained for backwards compatibility
// Note: /callback was moved to payment-callback.routes.js (Phase 8)
// so the gateway-callback flow owns its own controller/service path.
router.post('/charge', paymentController.charge);

export default router;
