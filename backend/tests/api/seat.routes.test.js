import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Stub the DB pool used by seat.repository.js (findSeatsByShowtime -> pool)
vi.mock('../../src/config/database.js', () => ({
  default: { query: vi.fn() },
}));
// Stub the showtime repo that seat.service.js depends on
vi.mock('../../src/repositories/showtime.repository.js', () => ({
  findShowtimeById: vi.fn(),
}));

import app from '../../src/app.js';
import pool from '../../src/config/database.js';
import * as showtimeRepo from '../../src/repositories/showtime.repository.js';

describe('GET /api/showtimes/:showtimeId/seats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 for a non-numeric showtime id', async () => {
    const res = await request(app).get('/api/showtimes/abc/seats');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SHOWTIME_ID');
  });

  it('returns 400 for showtime id <= 0', async () => {
    const res = await request(app).get('/api/showtimes/0/seats');
    expect(res.status).toBe(400);
  });

  it('returns 404 when the showtime does not exist', async () => {
    showtimeRepo.findShowtimeById.mockResolvedValue(null);
    const res = await request(app).get('/api/showtimes/9999/seats');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('SHOWTIME_NOT_FOUND');
  });

  it('returns the seat map for a valid showtime', async () => {
    showtimeRepo.findShowtimeById.mockResolvedValue({ id: 1 });
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          show_seat_id: 100,
          seat_id: 5,
          row_label: 'A',
          seat_number: 1,
          seat_type: 'REGULAR',
          status: 'AVAILABLE',
          hold_expires_at: null,
        },
      ],
    });

    const res = await request(app).get('/api/showtimes/1/seats');
    expect(res.status).toBe(200);
    expect(res.body.showtime_id).toBe(1);
    expect(res.body.seats).toHaveLength(1);
    expect(res.body.seats[0].label).toBe('A1');
  });
});