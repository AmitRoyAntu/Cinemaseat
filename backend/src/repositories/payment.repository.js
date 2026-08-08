import pool, { db } from "../config/database.js";

/**
 * Create a new payment record in PENDING status.
 *
 * IMPORTANT: `gatewayPaymentId` is the gateway's payment identifier
 * (e.g. `pay_<uuid>`). We persist it as `payments.payment_id` so the
 * later asynchronous callback can be mapped back to this row.
 *
 * Returns the inserted row including:
 *   - id           (local numeric id)
 *   - payment_id   (gateway identifier)
 *   - booking_id
 *   - amount
 *   - currency
 *   - status
 *   - created_at
 */
export async function createPayment({
  bookingId,
  amount,
  gatewayPaymentId,
}) {
  const result = await pool.query(
    `
    INSERT INTO payments (
      booking_id,
      payment_id,
      amount,
      currency,
      status
    )
    VALUES ($1, $2, $3, 'BDT', 'PENDING')
    RETURNING
      id,
      booking_id,
      payment_id,
      amount,
      currency,
      status,
      created_at;
    `,
    [bookingId, gatewayPaymentId, amount]
  );
  return result.rows[0];
}

/**
 * Look up a payment by its local numeric id.
 */
export async function findPaymentById(paymentId) {
  const result = await pool.query(
    `
    SELECT
      id,
      booking_id,
      payment_id,
      amount,
      currency,
      status,
      created_at,
      updated_at
    FROM payments
    WHERE id = $1;
    `,
    [paymentId]
  );
  return result.rows[0] ?? null;
}

/**
 * Look up a payment by its gateway-side identifier (payments.payment_id).
 * Used by the Phase 8 callback handler to map an incoming gateway event
 * back to the local row.
 */
export async function findPaymentByGatewayId(gatewayPaymentId) {
  const result = await pool.query(
    `
    SELECT
      id,
      booking_id,
      payment_id,
      amount,
      currency,
      status
    FROM payments
    WHERE payment_id = $1;
    `,
    [gatewayPaymentId]
  );
  return result.rows[0] ?? null;
}

/**
 * Legacy object-style export. Kept so the existing payment controller
 * (which calls `paymentRepository.recordPaymentAttempt` /
 * `paymentRepository.getPayment` / `paymentRepository.processGatewayCallback`)
 * keeps working. Delegated to the existing `db.*` helpers in
 * `config/database.js`.
 */
export const paymentRepository = {
  recordPaymentAttempt: (data) => db.recordPaymentAttempt(data),
  getPayment: (paymentId) => db.getPayment(paymentId),
  processGatewayCallback: (callbackData) =>
    db.processGatewayCallback(callbackData),
};

// Side-effect import for the legacy object above. The `db` import is
// already hoisted to the top of the file.
