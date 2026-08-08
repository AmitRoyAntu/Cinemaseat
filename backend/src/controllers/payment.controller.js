import { paymentService } from '../services/payment.service.js';
import { initiatePayment } from '../services/payment.service.js';

/**
 * Phase 7 — POST /api/payments
 *
 * Initiates the gateway charge for an existing PENDING booking.
 * Returns 202 Accepted the moment the gateway acknowledges receipt.
 * The real verdict (SUCCEEDED / FAILED) arrives asynchronously via
 * POST /api/payments/callback (Phase 8).
 */
export async function createPaymentController(req, res) {
  try {
    const bookingId = Number(req.body.booking_id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        error: "INVALID_BOOKING_ID",
        message: "booking_id must be a positive integer.",
      });
    }

    const payment = await initiatePayment({ bookingId });
    return res.status(202).json(payment);
  } catch (error) {
    if (error.code === "BOOKING_NOT_FOUND") {
      return res.status(404).json({
        error: "BOOKING_NOT_FOUND",
        message: "Booking not found.",
      });
    }
    if (error.code === "INVALID_BOOKING_STATUS") {
      return res.status(409).json({
        error: "INVALID_BOOKING_STATUS",
        message: "Booking is not available for payment.",
      });
    }
    console.error("Payment initiation failed:", error);
    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "Failed to initiate payment.",
    });
  }
}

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
