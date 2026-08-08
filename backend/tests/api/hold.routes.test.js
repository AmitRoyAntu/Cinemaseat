import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// The hold route goes: hold.controller -> hold.service -> hold.repository
// Mock at the repository boundary so the real service + controller run.
vi.mock('../../src/repositories/hold.repository.js', () => ({
  createSeatHold: vi.fn(),
}));

import app from '../../src/app.js';
import { createSeatHold } from '../../src/repositories/hold.repository.js';

describe('POST /api/holds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when showtime_id is missing', async () => {
    const res = await request(app)
      .post('/api/holds')
      .send({ seat_id: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SHOWTIME_ID');
  });

  it('returns 400 when seat_id is missing', async () => {
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SEAT_ID');
  });

  it('returns 400 for non-integer showtime_id', async () => {
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 'abc', seat_id: 5 });
    expect(res.status).toBe(400);
  });

  it('returns 409 when the seat is unavailable', async () => {
    createSeatHold.mockResolvedValue(null); // repo returns null when no row matches
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('SEAT_UNAVAILABLE');
  });

  it('returns 201 with hold payload on success', async () => {
    createSeatHold.mockResolvedValue({
      hold_token: 'uuid-1',
      showtime_id: 1,
      seat_id: 5,
      status: 'HELD',
      hold_expires_at: new Date('2026-08-08T13:30:00.000Z'),
    });
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: 1, seat_id: 5 });
    expect(res.status).toBe(201);
    expect(res.body.hold_id).toBe('uuid-1');
    expect(res.body.status).toBe('HELD');
    expect(res.body.showtime_id).toBe(1);
    expect(res.body.seat_id).toBe(5);
  });
});