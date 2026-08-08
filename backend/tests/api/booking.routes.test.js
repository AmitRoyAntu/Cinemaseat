import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

vi.mock('../../src/repositories/booking.repository.js', () => ({
  bookingRepository: {
    createBooking: vi.fn(),
    getBookingByRef: vi.fn(),
  },
}));

import app from '../../src/app.js';
import { bookingRepository } from '../../src/repositories/booking.repository.js';

describe('POST /api/bookings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/bookings').send({ showtime_id: 1 });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 201 on success with the booking ref', async () => {
    bookingRepository.createBooking.mockResolvedValue({
      bookingRef: 'BK_1',
      status: 'PENDING',
      amount: 500,
    });

    const res = await request(app)
      .post('/api/bookings')
      .send({ showtime_id: 1, seat_id: 5, hold_token: 'ht_x' });

    expect(res.status).toBe(201);
    expect(res.body.data.bookingRef).toBe('BK_1');
  });

  it('returns 400 when the service throws', async () => {
    bookingRepository.createBooking.mockRejectedValue(new Error('BAD_HOLD'));
    const res = await request(app)
      .post('/api/bookings')
      .send({ showtime_id: 1, seat_id: 5, hold_token: 'ht_x' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('BAD_HOLD');
  });
});

describe('GET /api/bookings/:bookingRef', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with the booking when found', async () => {
    bookingRepository.getBookingByRef.mockReturnValue({
      bookingRef: 'BK_1',
      status: 'CONFIRMED',
    });
    const res = await request(app).get('/api/bookings/BK_1');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CONFIRMED');
  });

  it('returns 404 when the booking is missing', async () => {
    bookingRepository.getBookingByRef.mockReturnValue(null);
    const res = await request(app).get('/api/bookings/BK_missing');
    expect(res.status).toBe(404);
  });
});
