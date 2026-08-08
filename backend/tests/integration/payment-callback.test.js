/**
 * Phase 12 — integration: payment-callback
 *
 * Verifies the gateway-callback side-effects against a real DB:
 *
 *   SUCCEEDED  -> booking.status = CONFIRMED, seats.status = BOOKED,
 *                 payment.status = SUCCEEDED
 *   FAILED     -> booking.status = CANCELLED, seats.status = AVAILABLE,
 *                 payment.status = FAILED
 *   Duplicate  -> second delivery with same event_id is a no-op,
 *                 no extra state transitions
 *   Mismatch   -> amount mismatch throws PAYMENT_AMOUNT_MISMATCH and does
 *                 NOT advance booking or seats; the controller swallows
 *                 the error and replies 200 {received:true}, so we must
 *                 verify the DB stayed in PENDING rather than the response.
 *
 * Each test seeds a clean booking by calling the real /holds + /bookings
 * + /charge endpoints first, so the test exercises the full path.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';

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

async function seedPendingBooking(seatLabel, name, phone) {
  await resetSeat(pool, DEFAULT_SHOWTIME, seatLabel);

  const holdRes = await request(app)
    .post('/api/holds')
    .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: seatLabel });
  if (holdRes.status !== 201) {
    throw new Error(
      `hold failed for ${seatLabel}: status=${holdRes.status} body=${JSON.stringify(holdRes.body)}`
    );
  }

  const bookRes = await request(app)
    .post('/api/bookings')
    .send({
      name,
      phone,
      showtime_id: DEFAULT_SHOWTIME,
      hold_ids: [holdRes.body.hold_id],
    });
  if (bookRes.status !== 201) {
    throw new Error(
      `booking failed: status=${bookRes.status} body=${JSON.stringify(bookRes.body)}`
    );
  }

  // /charge returns 202 Accepted — payment row is PENDING.
  const charge = await request(app)
    .post('/api/payments/charge')
    .send({ booking_ref: bookRes.body.bookingRef });
  if (charge.status !== 202) {
    throw new Error(
      `charge failed: status=${charge.status} body=${JSON.stringify(charge.body)}`
    );
  }

  return {
    bookingRef: bookRes.body.bookingRef,
    totalAmount: bookRes.body.total_amount,
    paymentId: charge.body.payment_id,
  };
}

function sendCallback({ event_id, payment_id, booking_ref, status, amount }) {
  return request(app)
    .post('/api/payments/callback')
    .send({ event_id, payment_id, booking_ref, status, amount });
}

describe('Phase 12 — integration: payment-callback (real DB)', () => {
  beforeAll(() => {
    skipIfNoDb();
  });

  afterAll(async () => {
    if (pool) await pool.end().catch(() => {});
  });

  // --- 5a. SUCCESS -------------------------------------------------------

  itDb(
    'SUCCEEDED callback -> booking CONFIRMED + seats BOOKED + payment SUCCEEDED',
    async () => {
      const { bookingRef, totalAmount, paymentId } = await seedPendingBooking(
        SEAT.A1,
        'PaySuccess',
        '01755555555'
      );

      const eventId = crypto.randomUUID();
      const cb = await sendCallback({
        event_id: eventId,
        payment_id: paymentId,
        booking_ref: bookingRef,
        status: 'SUCCEEDED',
        amount: totalAmount,
      });
      expect(cb.status).toBe(200);
      expect(cb.body.received).toBe(true);
      expect(cb.body.processed).toBe(true);
      expect(cb.body.duplicate).toBeUndefined();

      // booking.status = CONFIRMED
      const b = await pool.query(
        `SELECT status FROM bookings WHERE booking_ref = $1`,
        [bookingRef]
      );
      expect(b.rows[0].status).toBe('CONFIRMED');

      // seats.status = BOOKED for our seat
      const s = await pool.query(
        `SELECT ss.status
         FROM show_seats ss
         JOIN booking_seats bs ON bs.show_seat_id = ss.id
         JOIN bookings b ON b.id = bs.booking_id
         WHERE b.booking_ref = $1`,
        [bookingRef]
      );
      expect(s.rows.length).toBeGreaterThan(0);
      for (const row of s.rows) {
        expect(row.status).toBe('BOOKED');
      }

      // payments.status = SUCCEEDED
      const p = await pool.query(
        `SELECT status FROM payments WHERE payment_id = $1`,
        [paymentId]
      );
      expect(p.rows[0].status).toBe('SUCCEEDED');
    }
  );

  // --- 5b. FAILED --------------------------------------------------------

  itDb(
    'FAILED callback -> booking CANCELLED + seats AVAILABLE + payment FAILED',
    async () => {
      const { bookingRef, totalAmount, paymentId } = await seedPendingBooking(
        SEAT.A2,
        'PayFailed',
        '01766666666'
      );

      const eventId = crypto.randomUUID();
      const cb = await sendCallback({
        event_id: eventId,
        payment_id: paymentId,
        booking_ref: bookingRef,
        status: 'FAILED',
        amount: totalAmount,
      });
      expect(cb.status).toBe(200);
      expect(cb.body.received).toBe(true);
      expect(cb.body.processed).toBe(true);

      // booking.status = CANCELLED
      const b = await pool.query(
        `SELECT status FROM bookings WHERE booking_ref = $1`,
        [bookingRef]
      );
      expect(b.rows[0].status).toBe('CANCELLED');

      // seats.status = AVAILABLE again
      const s = await pool.query(
        `SELECT ss.status
         FROM show_seats ss
         JOIN booking_seats bs ON bs.show_seat_id = ss.id
         JOIN bookings b ON b.id = bs.booking_id
         WHERE b.booking_ref = $1`,
        [bookingRef]
      );
      expect(s.rows.length).toBeGreaterThan(0);
      for (const row of s.rows) {
        expect(row.status).toBe('AVAILABLE');
      }

      // payments.status = FAILED
      const p = await pool.query(
        `SELECT status FROM payments WHERE payment_id = $1`,
        [paymentId]
      );
      expect(p.rows[0].status).toBe('FAILED');
    }
  );

  // --- 5c. Duplicate -----------------------------------------------------

  itDb(
    'Duplicate callback (same event_id) is a no-op, no extra state transitions',
    async () => {
      const { bookingRef, totalAmount, paymentId } = await seedPendingBooking(
        SEAT.A3,
        'PayDup',
        '01777777777'
      );

      const eventId = crypto.randomUUID();

      // First delivery: succeeds.
      const first = await sendCallback({
        event_id: eventId,
        payment_id: paymentId,
        booking_ref: bookingRef,
        status: 'SUCCEEDED',
        amount: totalAmount,
      });
      expect(first.status).toBe(200);
      expect(first.body.processed).toBe(true);

      const after1 = await pool.query(
        `SELECT status, updated_at FROM bookings WHERE booking_ref = $1`,
        [bookingRef]
      );

      // Wait so any spurious update would produce a different timestamp.
      await new Promise((r) => setTimeout(r, 100));

      // Replay the SAME event_id.
      const second = await sendCallback({
        event_id: eventId,
        payment_id: paymentId,
        booking_ref: bookingRef,
        status: 'SUCCEEDED',
        amount: totalAmount,
      });
      expect(second.status).toBe(200);
      expect(second.body.duplicate).toBe(true);

      const after2 = await pool.query(
        `SELECT status, updated_at FROM bookings WHERE booking_ref = $1`,
        [bookingRef]
      );

      // Status unchanged AND updated_at unchanged.
      expect(after2.rows[0].status).toBe(after1.rows[0].status);
      expect(after2.rows[0].updated_at.toString()).toBe(
        after1.rows[0].updated_at.toString()
      );
    }
  );

  // --- 6. Amount Mismatch -----------------------------------------------

  itDb(
    'Amount mismatch -> booking stays PENDING, seats stay HELD, payment stays PENDING',
    async () => {
      const { bookingRef, totalAmount, paymentId } = await seedPendingBooking(
        SEAT.A4,
        'PayMismatch',
        '01788888888'
      );

      // Controller swallows PAYMENT_AMOUNT_MISMATCH and returns 200
      // {received:true} so we MUST verify by reading the DB.
      const cb = await sendCallback({
        event_id: crypto.randomUUID(),
        payment_id: paymentId,
        booking_ref: bookingRef,
        status: 'SUCCEEDED',
        amount: Number(totalAmount) + 9999, // wrong
      });
      expect(cb.status).toBe(200);
      expect(cb.body.received).toBe(true);

      // booking must remain PENDING.
      const b = await pool.query(
        `SELECT status FROM bookings WHERE booking_ref = $1`,
        [bookingRef]
      );
      expect(b.rows[0].status).toBe('PENDING');

      // seats must remain HELD.
      const s = await pool.query(
        `SELECT ss.status
         FROM show_seats ss
         JOIN booking_seats bs ON bs.show_seat_id = ss.id
         JOIN bookings b ON b.id = bs.booking_id
         WHERE b.booking_ref = $1`,
        [bookingRef]
      );
      for (const row of s.rows) {
        expect(row.status).toBe('HELD');
      }

      // No SUCCEEDED row in payments.
      const p = await pool.query(
        `SELECT status FROM payments WHERE payment_id = $1`,
        [paymentId]
      );
      expect(p.rows[0].status).not.toBe('SUCCEEDED');
    }
  );
});