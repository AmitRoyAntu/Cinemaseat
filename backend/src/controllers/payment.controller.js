import { paymentService } from '../services/payment.service.js';

export const paymentController = {
  charge: async (req, res) => {
    const { booking_ref, amount, currency, callback_url, bookingRef } = req.body;
    const targetRef = booking_ref || bookingRef;

    if (!targetRef) {
      return res.status(400).json({ success: false, error: "booking_ref is required" });
    }

    try {
      const result = await paymentService.initiateCharge({
        bookingRef: targetRef,
        amount,
        currency,
        headers: req.headers,
        callbackUrlOverride: callback_url
      });

      // Always return 202 Accepted quickly
      res.status(202).json({
        payment_id: result.paymentId,
        booking_ref: result.bookingRef,
        status: "PENDING",
        message: "Payment initiated and pending callback confirmation"
      });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  },

  callback: async (req, res) => {
    try {
      const result = await paymentService.handleCallback(req.body);
      // ALWAYS return 200 HTTP status code, even for duplicate or invalid payloads
      // A non-200 causes the gateway to retry forever!
      res.status(200).json({
        status: "OK",
        event_id: req.body.event_id,
        duplicate: result.duplicate,
        booking_status: result.status
      });
    } catch (err) {
      // Even on unexpected error, return 200 to satisfy requirement #2
      res.status(200).json({ status: "OK", error_handled: err.message });
    }
  }
};
