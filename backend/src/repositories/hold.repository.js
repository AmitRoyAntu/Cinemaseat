import pool from "../config/database.js";

/**
 * Atomically transition a show_seat row from AVAILABLE (or expired HELD) to HELD.
 *
 * This is the heart of the booking system. The availability check and the
 * state change happen inside ONE UPDATE statement, so 100 concurrent
 * requests targeting the same (showtime_id, seat_id) can never oversell:
 *
 *   request 1  -> 1 row returned -> SUCCESS (seat now HELD)
 *   request 2  -> 0 rows         -> SEAT_UNAVAILABLE
 *   ...
 *   request 100 -> 0 rows         -> SEAT_UNAVAILABLE
 *
 * There is no SELECT-then-UPDATE window for a race condition to slip into.
 *
 * The WHERE clause also lets a stale HELD be reclaimed once its
 * hold_expires_at has passed, so we don't need a separate sweeper for
 * correctness — only for tidiness.
 */
export async function createSeatHold({
  showtimeId,
  seatId,
  holdToken,
  holdTtlSeconds,
}) {
  const query = `
    UPDATE show_seats
    SET
      status = 'HELD',
      hold_token = $1,
      hold_expires_at = NOW() + ($2 * INTERVAL '1 second'),
      updated_at = NOW()
    WHERE
      showtime_id = $3
      AND (
        seat_id = CASE
          WHEN $4 ~ '^[0-9]+$' THEN $4::integer
          ELSE (SELECT id FROM seats WHERE (row_label || seat_number::text) = $4 LIMIT 1)
        END
      )
      AND (
        status = 'AVAILABLE'
        OR (
          status = 'HELD'
          AND hold_expires_at <= NOW()
        )
      )
    RETURNING
      id,
      showtime_id,
      seat_id,
      status,
      hold_token,
      hold_expires_at;
  `;
  const result = await pool.query(query, [
    holdToken,
    holdTtlSeconds,
    showtimeId,
    String(seatId),
  ]);
  return result.rows[0] ?? null;
}