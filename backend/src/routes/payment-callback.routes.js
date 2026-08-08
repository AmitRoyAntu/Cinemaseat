import express from "express";
import { paymentCallback } from "../controllers/payment-callback.controller.js";

const router = express.Router();

router.post("/payments/callback", paymentCallback);

export default router;