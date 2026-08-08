/**
 * Phase 12 — integration: bookings
 *
 * Verifies the HELD -> PENDING transition end-to-end against a real DB.
 *
 * The booking endpoint must:
 *   - Accept a HELD hold and produce a PENDING booking with seat still HELD.
 *   - Reject a reused hold_id with 409 INVALID_HOLD.
 *   - Leave the seat in HELD state (booking does NOT advance the seat).
 *
 * Note: confirmation of the seat -> BOOKED transition happens in the
 * payment callback test; this file only covers the booking itself.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';

import {
  skipIfNoDb,
  itDb,
  getPool,
  resetSeat,
  isDbAvailable,
  DEFAULT_SHOWTIME,
  SEAT,
} from './_db.js';
import app from '../../src/app.js';

const pool = isDbAvailable() ? getPool() : null;

async function holdSeat(seatLabel) {
  const res = await request(app)
    .post('/api/holds')
    .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: seatLabel });
  expect(res.status).toBe(201);
  return res.body.hold_id;
}

async function bookHold(holdIds, name, phone) {
  const res = await request(app).post('/api/bookings').send({
    name,
    phone,
    showtime_id: DEFAULT_SHOWTIME,
    hold_ids: holdIds,
  });
  return res;
}

describe('Phase 12 — integration: bookings (real DB)', () => {
  beforeAll(() => {
    skipIfNoDb();
  });

  afterAll(async () => {
    if (pool) await pool.end().catch(() => {});
  });

  // --- 4. Booking creation from HELD -------------------------------------

  itDb(
    'HELD -> POST /bookings -> 201 PENDING (seat still HELD, booking row exists)',
    async () => {
      await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A1);
      const holdId = await holdSeat(SEAT.A1);

      const res = await bookHold([holdId], 'Alice', '01711111111');
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.bookingRef).toBeTruthy();
      expect(res.body.total_amount).toBeGreaterThan(0);
      expect(Array.isArray(res.body.seats)).toBe(true);
      expect(res.body.seats).toHaveLength(1);
      expect(res.body.seats[0].label).toBeTruthy();

      // DB: booking row exists and is PENDING.
      const booking = await pool.query(
        `SELECT status, total_amount FROM bookings WHERE booking_ref = $1`,
        [res.body.bookingRef]
      );
      expect(booking.rows[0].status).toBe('PENDING');
      expect(Number(booking.rows[0].total_amount)).toBeGreaterThan(0);

      // DB: booking_seats links the booking to the held seat.
      const seatsByRef = await pool.query(
        `SELECT bs.show_seat_id, ss.seat_id
         FROM booking_seats bs
         JOIN bookings b ON b.id = bs.booking_id
         JOIN show_seats ss ON ss.id = bs.show_seat_id
         WHERE b.booking_ref = $1`,
        [res.body.bookingRef]
      );
      expect(seatsByRef.rows).toHaveLength(1);

      // DB: seat is still HELD (not yet BOOKED — that happens in payment).
      const seat = await pool.query(
        `SELECT status FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1
           AND (s.row_label || s.seat_number::text) = $2`,
        [DEFAULT_SHOWTIME, SEAT.A1]
      );
      expect(seat.rows[0].status).toBe('HELD');
    }
  );

  itDb(
    'Reusing the same hold_id in a second booking -> 409 INVALID_HOLD',
    async () => {
      await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A2);
      const holdId = await holdSeat(SEAT.A2);

      const first = await bookHold([holdId], 'Bob', '01722222222');
      expect(first.status).toBe(201);

      const second = await bookHold([holdId], 'Carol', '01733333333');
      expect(second.status).toBe(409);
      expect(second.body.error).toBe('INVALID_HOLD');
    }
  );

  itDb(
    'Multi-hold booking: 2 seats -> 1 booking with 2 booking_seats rows',
    async () => {
      await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.B1);
      await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.B2);
      const hold1 = await holdSeat(SEAT.B1);
      const hold2 = await holdSeat(SEAT.B2);

      const res = await bookHold([hold1, hold2], 'Dora', '01744444444');
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('PENDING');
      expect(res.body.seats).toHaveLength(2);

      const rows = await pool.query(
        `SELECT bs.show_seat_id
         FROM booking_seats bs
         JOIN bookings b ON b.id = bs.booking_id
         WHERE b.booking_ref = $1`,
        [res.body.bookingRef]
      );
      expect(rows.rows).toHaveLength(2);
    }
  );
});