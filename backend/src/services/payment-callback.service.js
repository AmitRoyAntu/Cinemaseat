import pool from "../config/database.js";
import { recordPaymentEvent } from "../repositories/payment-event.repository.js";

/**
 * Process an asynchronous payment callback from the gateway.
 *
 * The whole flow runs inside a single transaction:
 *
 *   1. Record the event in `payment_events`. The unique index on
 *      `event_id` makes duplicate callbacks no-ops (RETURNING null).
 *   2. `SELECT ... FOR UPDATE` the matching payment row, locking it
 *      so a concurrent callback for the same booking cannot race.
 *   3. Validate the gateway-supplied amount against the local payment.
 *      A mismatch aborts the transaction with PAYMENT_AMOUNT_MISMATCH.
 *   4. Branch on `status`:
 *        - SUCCEEDED -> payment SUCCEEDED, booking CONFIRMED,
 *                       seat HELD -> BOOKED.
 *        - FAILED    -> payment FAILED, booking CANCELLED,
 *                       seat HELD -> AVAILABLE.
 *
 * Returns one of:
 *   { processed: true }   - state transition applied
 *   { duplicate: true }   - event_id already seen, no-op
 *   { ignored:   true }   - no payment matches this event
 */
export async function processPaymentCallback({
  eventId,
  paymentId,
  bookingRef,
  status,
  amount,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Record event.
    const event = await recordPaymentEvent({
      eventId,
      paymentId,
      bookingRef,
      status,
      amount,
    });

    // Duplicate callback.
    if (!event) {
      await client.query("COMMIT");
      return { duplicate: true };
    }

    // 2. Find the matching payment row.
    //    PostgreSQL does not allow `FOR UPDATE` on the nullable side of
    //    an outer join, so we resolve the candidate id first, then take
    //    the row lock on the payments table alone.
    const candidateResult = await client.query(
      `
      SELECT p.id
      FROM payments p
      LEFT JOIN bookings b ON b.id = p.booking_id
      WHERE p.payment_id = $1
         OR b.booking_ref = $2
      ORDER BY p.id DESC
      LIMIT 1;
      `,
      [paymentId, bookingRef],
    );

    if (candidateResult.rowCount === 0) {
      await client.query("COMMIT");
      return { ignored: true };
    }

    const paymentIdLocked = candidateResult.rows[0].id;

    const paymentResult = await client.query(
      `
      SELECT *
      FROM payments
      WHERE id = $1
      FOR UPDATE;
      `,
      [paymentIdLocked],
    );

    const payment = paymentResult.rows[0];

    // 3. Validate amount.
    if (Number(payment.amount) !== Number(amount)) {
      await client.query("ROLLBACK");
      const error = new Error("PAYMENT_AMOUNT_MISMATCH");
      error.code = "PAYMENT_AMOUNT_MISMATCH";
      throw error;
    }

    // 4. SUCCESS
    if (status === "SUCCEEDED") {
      await client.query(
        `
        UPDATE payments
        SET
          payment_id = $1,
          status = 'SUCCEEDED',
          updated_at = NOW()
        WHERE id = $2;
        `,
        [paymentId, payment.id],
      );
      await client.query(
        `
        UPDATE bookings
        SET
          status = 'CONFIRMED',
          updated_at = NOW()
        WHERE id = $1
          AND status = 'PENDING';
        `,
        [payment.booking_id],
      );
      await client.query(
        `
        UPDATE show_seats
        SET
          status = 'BOOKED',
          hold_token = NULL,
          hold_expires_at = NULL,
          updated_at = NOW()
        WHERE id IN (
          SELECT show_seat_id
          FROM booking_seats
          WHERE booking_id = $1
        )
        AND status = 'HELD';
        `,
        [payment.booking_id],
      );
    }
    // 5. FAILED
    else if (status === "FAILED") {
      await client.query(
        `
        UPDATE payments
        SET
          payment_id = $1,
          status = 'FAILED',
          updated_at = NOW()
        WHERE id = $2;
        `,
        [paymentId, payment.id],
      );
      await client.query(
        `
        UPDATE bookings
        SET
          status = 'CANCELLED',
          updated_at = NOW()
        WHERE id = $1
          AND status = 'PENDING';
        `,
        [payment.booking_id],
      );
      await client.query(
        `
        UPDATE show_seats
        SET
          status = 'AVAILABLE',
          hold_token = NULL,
          hold_expires_at = NULL,
          updated_at = NOW()
        WHERE id IN (
          SELECT show_seat_id
          FROM booking_seats
          WHERE booking_id = $1
        )
        AND status = 'HELD';
        `,
        [payment.booking_id],
      );
    }

    await client.query("COMMIT");
    return { processed: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}