import { processPaymentCallback } from "../services/payment-callback.service.js";

/**
 * POST /api/payments/callback
 *
 * The gateway posts the final payment result here asynchronously. We must
 * always reply 200: the gateway treats anything else as a delivery failure
 * and will retry, which combined with our `payment_events.event_id` unique
 * index gives us safe at-least-once delivery semantics.
 *
 * Behaviour:
 *   - Missing required fields          -> 200 { received: true } (ignore)
 *   - Unknown `status`                 -> 200 { received: true } (ignore)
 *   - Duplicate event_id               -> 200 { received: true, duplicate: true }
 *   - Amount mismatch                  -> 200 { received: true }
 *                                        (logged; never aborts the txn again)
 *   - SUCCEEDED / FAILED transition    -> 200 { received: true, processed: true }
 */
export async function paymentCallback(req, res) {
  try {
    const { event_id, payment_id, booking_ref, status, amount } = req.body;

    if (
      !event_id ||
      !payment_id ||
      !booking_ref ||
      !status ||
      amount === undefined
    ) {
      return res.status(200).json({ received: true });
    }

    if (!["SUCCEEDED", "FAILED"].includes(status)) {
      return res.status(200).json({ received: true });
    }

    const result = await processPaymentCallback({
      eventId: event_id,
      paymentId: payment_id,
      bookingRef: booking_ref,
      status,
      amount: Number(amount),
    });

    return res.status(200).json({ received: true, ...result });
  } catch (error) {
    console.error("Payment callback error:", error);
    // Gateway expects 200 regardless. Log and acknowledge.
    return res.status(200).json({ received: true });
  }
}