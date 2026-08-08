import pool from "../config/database.js";

/**
 * Create a booking + its booking_seats rows in one transaction.
 *
 * Flow:
 *   BEGIN
 *     1. Upsert the user (name + phone).
 *     2. SELECT FOR UPDATE the held seats matching the hold tokens,
 *        excluding any seat that already has a booking_seats row
 *        (i.e. the hold has already been consumed by a previous booking).
 *     3. Validate every returned seat is HELD and not expired.
 *     4. INSERT into bookings (PENDING).
 *     5. INSERT into booking_seats for every seat.
 *   COMMIT
 *
 * On any error: ROLLBACK. The client is never released back to the pool
 * with a half-applied state.
 *
 * Important design rule:
 *   The seat status is NOT changed here. hold_token / status stayed HELD
 *   until a successful payment callback (HELD -> BOOKED). That transition
 *   lives in the payment-repository so an unpaid booking never permanently
 *   locks a seat.
 */
export async function createBookingWithSeats({
  name,
  phone,
  showtimeId,
  holdIds,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Create/find the user. (For now: always insert; the phone is the
    //    natural key but we don't enforce UNIQUE on users to keep schema
    //    migration light. The booking row is the source of truth.)
    const userResult = await client.query(
      `
      INSERT INTO users (name, phone)
      VALUES ($1, $2)
      RETURNING id, name, phone;
      `,
      [name, phone]
    );
    const user = userResult.rows[0];

    // 2. Lock the held seats. FOR UPDATE prevents another transaction
    //    from changing these rows while we create the booking. The
    //    NOT EXISTS guard ensures a hold cannot be reused for a second
    //    booking once it has already been attached to a booking_seats row.
    const seatsResult = await client.query(
      `
      SELECT
        ss.id,
        ss.showtime_id,
        ss.seat_id,
        ss.status,
        ss.hold_token,
        ss.hold_expires_at,
        s.row_label,
        s.seat_number
      FROM show_seats ss
      JOIN seats s
        ON s.id = ss.seat_id
      WHERE
        ss.showtime_id = $1
        AND ss.hold_token = ANY($2::uuid[])
        AND NOT EXISTS (
          SELECT 1
          FROM booking_seats bs
          WHERE bs.show_seat_id = ss.id
        )
      FOR UPDATE;
      `,
      [showtimeId, holdIds]
    );

    // Every requested hold must exist.
    if (seatsResult.rows.length !== holdIds.length) {
      const error = new Error("INVALID_HOLD");
      error.code = "INVALID_HOLD";
      throw error;
    }

    // 3. Validate every hold is still alive.
    for (const seat of seatsResult.rows) {
      if (seat.status !== "HELD") {
        const error = new Error("INVALID_HOLD");
        error.code = "INVALID_HOLD";
        throw error;
      }
      if (
        !seat.hold_expires_at ||
        new Date(seat.hold_expires_at) <= new Date()
      ) {
        const error = new Error("HOLD_EXPIRED");
        error.code = "HOLD_EXPIRED";
        throw error;
      }
    }

    // For now every seat costs 450 BDT. Later this can come from a
    // showtime/seat pricing table if needed.
    const pricePerSeat = 450;
    const totalAmount = pricePerSeat * seatsResult.rows.length;

    // 4. Generate booking reference.
    const bookingRef =
      `BK-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)
        .toUpperCase()}`;

    // 5. Create booking.
    const bookingResult = await client.query(
      `
      INSERT INTO bookings (
        booking_ref,
        user_id,
        showtime_id,
        status,
        total_amount
      )
      VALUES ($1, $2, $3, 'PENDING', $4)
      RETURNING
        id,
        booking_ref,
        user_id,
        showtime_id,
        status,
        total_amount,
        created_at;
      `,
      [bookingRef, user.id, showtimeId, totalAmount]
    );
    const booking = bookingResult.rows[0];

    // 6. Attach seats to booking.
    for (const seat of seatsResult.rows) {
      await client.query(
        `
        INSERT INTO booking_seats (
          booking_id,
          show_seat_id,
          price
        )
        VALUES ($1, $2, $3);
        `,
        [booking.id, seat.id, pricePerSeat]
      );
    }

    await client.query("COMMIT");
    return {
      booking,
      seats: seatsResult.rows,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Read-side helper used by the payment service to look up an existing
 * booking by its public reference (e.g. BK-1234567890-ABCDEF).
 */
export async function getBookingByRef(bookingRef) {
  const result = await pool.query(
    `
    SELECT
      id,
      booking_ref,
      user_id,
      showtime_id,
      status,
      total_amount,
      created_at
    FROM bookings
    WHERE booking_ref = $1;
    `,
    [bookingRef]
  );
  return result.rows[0] ?? null;
}

/**
 * Read-side helper used by the payment service to look up an existing
 * booking by its numeric id (Phase 7 — POST /api/payments).
 */
export async function findBookingById(bookingId) {
  const result = await pool.query(
    `
    SELECT
      id,
      booking_ref,
      user_id,
      showtime_id,
      status,
      total_amount,
      created_at,
      updated_at
    FROM bookings
    WHERE id = $1;
    `,
    [bookingId]
  );
  return result.rows[0] ?? null;
}

/**
 * Read-side helper used by the frontend payment page to poll
 * booking status by numeric id (Phase 11).
 *
 * Returns the booking + the labels of every seat attached to it.
 */
export async function findBookingDetailsById(bookingId) {
  const result = await pool.query(
    `
    SELECT
      b.id AS booking_id,
      b.booking_ref,
      b.showtime_id,
      b.status,
      b.total_amount,
      bs.show_seat_id,
      s.id AS seat_id,
      s.row_label,
      s.seat_number
    FROM bookings b
    LEFT JOIN booking_seats bs
      ON bs.booking_id = b.id
    LEFT JOIN show_seats ss
      ON ss.id = bs.show_seat_id
    LEFT JOIN seats s
      ON s.id = ss.seat_id
    WHERE b.id = $1
    ORDER BY s.row_label, s.seat_number;
    `,
    [bookingId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const first = result.rows[0];

  return {
    booking_id: Number(first.booking_id),
    booking_ref: first.booking_ref,
    showtime_id: Number(first.showtime_id),
    status: first.status,
    total_amount: Number(first.total_amount),
    seats: result.rows
      .filter((row) => row.show_seat_id !== null)
      .map((row) => ({
        show_seat_id: Number(row.show_seat_id),
        seat_id: Number(row.seat_id),
        label: `${row.row_label}${row.seat_number}`,
      })),
  };
}

/**
 * Legacy object-style export. Kept so the existing payment service
 * (which imports `bookingRepository.getBookingByRef`) keeps working.
 * New code should call the named function exports directly.
 */
export const bookingRepository = {
  createBooking: createBookingWithSeats,
  getBookingByRef,
};
