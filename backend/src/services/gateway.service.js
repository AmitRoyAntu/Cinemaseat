import axios from "axios";

/**
 * Centralised gateway client.
 *
 * All external HTTP traffic to the payment gateway goes through this
 * module. Keeping it isolated means the rest of the codebase never
 * imports `axios` directly, and we have one place to add retries,
 * tracing, mock-mode headers, etc. when the gateway spec grows
 * (e.g. sendOtp / verifyOtp in later phases).
 */

const gatewayUrl =
  process.env.GATEWAY_URL || "http://gateway:9000";

const gatewayClient = axios.create({
  baseURL: gatewayUrl,
  timeout: 5000,
});

/**
 * Ask the gateway to start a charge for an existing booking.
 *
 * Returns:
 *   { status: <http status code>, data: <gateway response body> }
 *
 * IMPORTANT: This does NOT wait for the final SUCCEEDED / FAILED
 * verdict. The gateway returns 202 PENDING and posts the real
 * outcome asynchronously to `/api/payments/callback` (Phase 8).
 *
 * On transport-level failure (timeout, DNS error, 5xx, …) the error
 * propagates to the caller, which decides how to record the payment
 * row. The booking remains PENDING in that case — we do NOT
 * automatically cancel because we never received a definitive
 * answer from the gateway.
 */
export async function chargePayment({
  paymentId,
  bookingRef,
  callbackUrl,
  amount,
}) {
  const response = await gatewayClient.post("/charge", {
    payment_id: paymentId,
    booking_ref: bookingRef,
    callback_url: callbackUrl,
    amount,
  });
  return {
    status: response.status,
    data: response.data,
  };
}

/**
 * Ask the gateway to send an OTP to the given phone number.
 *
 * Gateway returns 202 PENDING. Delivery is not guaranteed — the
 * gateway may delay or never deliver OTP roughly 10% of the time.
 * Frontend should show a pending/error state rather than assuming
 * delivery succeeded.
 */
export async function sendOtp({ phone, ref }) {
  const response = await gatewayClient.post("/otp/send", {
    phone,
    ref,
  });
  return response.data;
}

/**
 * Ask the gateway to verify an OTP.
 *
 * Returns:
 *   { verified: true,  data: <gateway body> }  when gateway replies 2xx
 *   { verified: false, data: <gateway body> }  when gateway replies 400
 *
 * Other transport / 5xx errors propagate to the caller, which surfaces
 * them as 502 OTP_SERVICE_UNAVAILABLE.
 */
export async function verifyOtp({ ref, code }) {
  try {
    const response = await gatewayClient.post("/otp/verify", {
      ref,
      code,
    });
    return {
      verified: true,
      data: response.data,
    };
  } catch (error) {
    if (error.response?.status === 400) {
      return {
        verified: false,
        data: error.response.data,
      };
    }
    throw error;
  }
}
