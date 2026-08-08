import pool from "../config/database.js";

/**
 * Persist an incoming gateway event.
 *
 * Idempotency is enforced at the database level:
 *
 *   ON CONFLICT (event_id) DO NOTHING
 *
 * `event_id` is unique on `payment_events`, so the same gateway callback
 * cannot be recorded twice. Returns the inserted row, or `null` when the
 * event was a duplicate.
 */
export async function recordPaymentEvent({
  eventId,
  paymentId,
  bookingRef,
  status,
  amount,
}) {
  const result = await pool.query(
    `
    INSERT INTO payment_events (
      event_id,
      payment_id,
      booking_ref,
      status,
      amount
    )
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (event_id)
    DO NOTHING
    RETURNING id;
    `,
    [eventId, paymentId, bookingRef, status, amount],
  );
  return result.rows[0] ?? null;
}