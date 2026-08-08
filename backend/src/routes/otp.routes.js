import express from "express";
import {
  sendOtpController,
  verifyOtpController,
} from "../controllers/otp.controller.js";

const router = express.Router();

router.post("/otp/send", sendOtpController);
router.post("/otp/verify", verifyOtpController);

export default router;
