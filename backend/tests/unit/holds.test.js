import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Mock at the repository boundary. Real service + controller run.
vi.mock('../../src/repositories/hold.repository.js', () => ({
  createSeatHold: vi.fn(),
}));

import app from '../../src/app.js';
import { createSeatHold } from '../../src/repositories/hold.repository.js';

describe('Phase 12 — unit: holds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // --- Input validation ---------------------------------------------------

  it('rejects missing showtime_id with 400 INVALID_SHOWTIME_ID', async () => {
    const res = await request(app).post('/api/holds').send({ seat_id: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SHOWTIME_ID');
  });

  it('rejects non-positive showtime_id with 400', async () => {
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 0, seat_id: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SHOWTIME_ID');
  });

  it('rejects missing seat_id with 400 INVALID_SEAT_ID', async () => {
    const res = await request(app).post('/api/holds').send({ showtime_id: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SEAT_ID');
  });

  it('accepts label-form seat_id (e.g. "A1") without 400-ing', async () => {
    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-label',
      showtime_id: 1,
      seat_id: 1,
      status: 'HELD',
      hold_expires_at: new Date(Date.now() + 120_000),
    });
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 'A1' });
    expect(res.status).toBe(201);
    expect(createSeatHold).toHaveBeenCalledWith(
      expect.objectContaining({ showtimeId: 1, seatId: 'A1' })
    );
  });

  // --- Atomic hold contract -----------------------------------------------

  it('returns 201 with hold_id on AVAILABLE -> HELD transition', async () => {
    const futureExpiry = new Date(Date.now() + 120_000);
    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-happy',
      showtime_id: 1,
      seat_id: 5,
      status: 'HELD',
      hold_expires_at: futureExpiry,
    });

    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });

    expect(res.status).toBe(201);
    expect(res.body.hold_id).toBe('uuid-happy');
    expect(res.body.holdToken).toBe('uuid-happy');
    expect(res.body.status).toBe('HELD');
    expect(res.body.seat_id).toBe(5);
    expect(res.body.showtime_id).toBe(1);
    // Expiry is surfaced in both snake and camel form for client convenience.
    expect(res.body.expires_at).toBeTruthy();
    expect(res.body.expiresAt).toBeTruthy();
  });

  it('returns 409 SEAT_UNAVAILABLE when the repo matched 0 rows', async () => {
    // The atomic UPDATE in the repository returns null when no row matched
    // (someone else already holds the seat, or the seat is BOOKED).
    createSeatHold.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('SEAT_UNAVAILABLE');
  });

  it('does not invent a hold token when the seat is taken', async () => {
    createSeatHold.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });
    expect(res.body.hold_id).toBeUndefined();
    expect(res.body.holdToken).toBeUndefined();
  });

  it('passes HOLD_TTL_SECONDS through to the repository (default 120)', async () => {
    const savedTtl = process.env.HOLD_TTL_SECONDS;
    delete process.env.HOLD_TTL_SECONDS;

    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-ttl',
      showtime_id: 1,
      seat_id: 5,
      status: 'HELD',
      hold_expires_at: new Date(Date.now() + 120_000),
    });

    await request(app).post('/api/holds').send({ showtime_id: 1, seat_id: 5 });

    expect(createSeatHold).toHaveBeenCalledTimes(1);
    const [arg] = createSeatHold.mock.calls[0];
    expect(arg.holdTtlSeconds).toBe(120);
    expect(arg.holdToken).toMatch(/^[0-9a-f-]{36}$/i); // UUID v4 shape

    if (savedTtl !== undefined) process.env.HOLD_TTL_SECONDS = savedTtl;
  });

  it('honours HOLD_TTL_SECONDS=2 in the service layer', async () => {
    process.env.HOLD_TTL_SECONDS = '2';
    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-ttl2',
      showtime_id: 1,
      seat_id: 5,
      status: 'HELD',
      hold_expires_at: new Date(Date.now() + 2_000),
    });
    await request(app).post('/api/holds').send({ showtime_id: 1, seat_id: 5 });
    expect(createSeatHold.mock.calls[0][0].holdTtlSeconds).toBe(2);
    delete process.env.HOLD_TTL_SECONDS;
  });

  // --- Unhappy / defensive paths ------------------------------------------

  it('returns 500 INTERNAL_SERVER_ERROR on unexpected repo failure', async () => {
    createSeatHold.mockRejectedValue(new Error('boom'));
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('INTERNAL_SERVER_ERROR');
  });
});
