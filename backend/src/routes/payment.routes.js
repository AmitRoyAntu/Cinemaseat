import express from 'express';
import { paymentController } from '../controllers/payment.controller.js';

const router = express.Router();

router.post('/charge', paymentController.charge);
router.post('/callback', paymentController.callback);

export default router;
