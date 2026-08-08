import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

/**
 * Scenario B (happy path) - single user, full booking flow:
 *   seat map -> hold -> booking -> charge -> callback SUCCEEDED -> seat BOOKED.
 *
 * Runs in-process via supertest with mocked repositories.
 */

vi.mock('../../src/config/database.js', () => ({
  default: { query: vi.fn() },
  db: {
    saveOtp: vi.fn(),
    verifyOtp: vi.fn(),
  },
}));
vi.mock('../../src/repositories/showtime.repository.js', () => ({
  findShowtimeById: vi.fn(),
}));
vi.mock('../../src/repositories/seat.repository.js', () => ({
  default: {
    findSeatsByShowtime: vi.fn(),
  },
  findSeatsByShowtime: vi.fn(),
}));
vi.mock('../../src/repositories/hold.repository.js', () => ({
  createSeatHold: vi.fn(),
}));
vi.mock('../../src/repositories/booking.repository.js', () => ({
  bookingRepository: { createBooking: vi.fn(), getBookingByRef: vi.fn() },
}));
vi.mock('../../src/repositories/payment.repository.js', () => ({
  paymentRepository: { recordPaymentAttempt: vi.fn(), processGatewayCallback: vi.fn() },
}));

import app from '../../src/app.js';
import pool from '../../src/config/database.js';
import * as showtimeRepo from '../../src/repositories/showtime.repository.js';
import * as seatRepo from '../../src/repositories/seat.repository.js';
import { createSeatHold } from '../../src/repositories/hold.repository.js';
import { bookingRepository } from '../../src/repositories/booking.repository.js';
import { paymentRepository } from '../../src/repositories/payment.repository.js';

describe('Scenario B - happy path single user', () => {
  let fetchMock;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'OK' }) });
    globalThis.fetch = fetchMock;
  });
  afterEach(() => {
    delete globalThis.fetch;
  });

  it('completes the full booking flow: AVAILABLE -> HELD -> BOOKED', async () => {
    // 1. Seat map returns the seat as AVAILABLE
    showtimeRepo.findShowtimeById.mockResolvedValue({ id: 1 });
    seatRepo.findSeatsByShowtime.mockResolvedValue([
      {
        show_seat_id: 100,
        seat_id: 5,
        row_label: 'A',
        seat_number: 1,
        seat_type: 'REGULAR',
        status: 'AVAILABLE',
        hold_expires_at: null,
      },
    ]);
    const seatsRes = await request(app).get('/api/showtimes/1/seats');
    expect(seatsRes.status).toBe(200);
    expect(seatsRes.body.seats[0].status).toBe('AVAILABLE');

    // 2. Hold succeeds
    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-e2e-1',
      showtime_id: 1,
      seat_id: 5,
      status: 'HELD',
      hold_expires_at: new Date(Date.now() + 120_000),
    });
    const holdRes = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.hold_id;

    // 3. Booking is created
    bookingRepository.createBooking.mockResolvedValue({
      bookingRef: 'BK_e2e_1',
      status: 'PENDING',
      amount: 500,
    });
    const bookRes = await request(app)
      .post('/api/bookings')
      .send({ showtime_id: 1, seat_id: 5, hold_token: holdId });
    expect(bookRes.status).toBe(201);
    const bookingRef = bookRes.body.data.bookingRef;

    // 4. Charge returns 202 PENDING
    bookingRepository.getBookingByRef.mockReturnValue({ bookingRef, amount: 500 });
    paymentRepository.recordPaymentAttempt.mockResolvedValue();
    const chargeRes = await request(app)
      .post('/api/payments/charge')
      .send({ booking_ref: bookingRef, amount: 500 });
    expect(chargeRes.status).toBe(202);

    // 5. Callback SUCCEEDED flips booking to CONFIRMED
    paymentRepository.processGatewayCallback.mockResolvedValue({
      duplicate: false,
      status: 'CONFIRMED',
    });
    const cbRes = await request(app)
      .post('/api/payments/callback')
      .send({
        event_id: 'evt_e2e_1',
        payment_id: 'pay_e2e_1',
        booking_ref: bookingRef,
        status: 'SUCCEEDED',
      });
    expect(cbRes.status).toBe(200);
    expect(cbRes.body.booking_status).toBe('CONFIRMED');

    // Reference pool.query so the mock import isn't unused
    expect(pool).toBeDefined();
  });
});
