import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

// Mock the DB pool before importing the app so /health/db can be tested.
vi.mock('../../src/config/database.js', () => ({
  default: { query: vi.fn() },
}));

import app from '../../src/app.js';
import pool from '../../src/config/database.js';

describe('GET /health', () => {
  it('returns 200 ok without touching the database', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('returns 503 when the database is unavailable', async () => {
    pool.query.mockRejectedValueOnce(new Error('connection refused'));
    const res = await request(app).get('/health/db');
    expect(res.status).toBe(503);
    expect(res.body.database).toBe('unavailable');
  });
});