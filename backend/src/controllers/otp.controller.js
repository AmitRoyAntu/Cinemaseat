import { sendOtp, verifyOtp } from "../services/gateway.service.js";

export async function sendOtpController(req, res) {
  try {
    const { phone, ref } = req.body;
    if (!phone || !ref) {
      return res.status(400).json({
        error: "INVALID_REQUEST",
        message: "phone and ref are required.",
      });
    }
    await sendOtp({ phone, ref });
    return res.status(202).json({
      status: "PENDING",
    });
  } catch (error) {
    console.error("OTP send failed:", error);
    return res.status(502).json({
      error: "OTP_SERVICE_UNAVAILABLE",
      message: "Unable to send OTP.",
    });
  }
}

export async function verifyOtpController(req, res) {
  try {
    const { ref, code } = req.body;
    if (!ref || !code) {
      return res.status(400).json({
        error: "INVALID_REQUEST",
        message: "ref and code are required.",
      });
    }
    const result = await verifyOtp({ ref, code });
    if (!result.verified) {
      return res.status(400).json({
        verified: false,
        message: "Invalid OTP.",
      });
    }
    return res.status(200).json({
      verified: true,
    });
  } catch (error) {
    console.error("OTP verification failed:", error);
    return res.status(502).json({
      error: "OTP_SERVICE_UNAVAILABLE",
      message: "OTP service unavailable.",
    });
  }
}
