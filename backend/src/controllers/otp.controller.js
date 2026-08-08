import { otpService } from '../services/otp.service.js';

export const otpController = {
  send: async (req, res) => {
    const { phone, ref } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: "Phone number is required" });
    }
    const result = await otpService.sendOtp(phone, ref);
    res.status(202).json(result);
  },

  verify: async (req, res) => {
    const { ref, code } = req.body;
    if (!ref || !code) {
      return res.status(400).json({ success: false, error: "ref and code are required" });
    }
    const result = await otpService.verifyOtp(ref, code);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.status(200).json(result);
  }
};
