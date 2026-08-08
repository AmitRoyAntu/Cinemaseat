import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

// The otp service imports `db` (named export) from database.js.
// Mock both `default` and `db` to match the import shape.
vi.mock('../../src/config/database.js', () => ({
  default: { query: vi.fn() },
  db: {
    saveOtp: vi.fn(),
    verifyOtp: vi.fn(),
  },
}));

import app from '../../src/app.js';
import { db } from '../../src/config/database.js';

describe('POST /api/otp/send', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('gateway offline'));
  });
  afterEach(() => {
    delete globalThis.fetch;
  });

  it('returns 400 when phone is missing', async () => {
    const res = await request(app).post('/api/otp/send').send({});
    expect(res.status).toBe(400);
  });

  it('returns 202 with a ref on success', async () => {
    db.saveOtp.mockReturnValue();
    const res = await request(app).post('/api/otp/send').send({ phone: '01700000000' });
    expect(res.status).toBe(202);
    expect(res.body.ref).toMatch(/^otp_/);
  });
});

describe('POST /api/otp/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false });
  });
  afterEach(() => {
    delete globalThis.fetch;
  });

  it('returns 400 when ref or code is missing', async () => {
    const res = await request(app).post('/api/otp/verify').send({ ref: 'otp_1' });
    expect(res.status).toBe(400);
  });

  it('returns 200 on successful verify', async () => {
    db.verifyOtp.mockReturnValue(true);
    const res = await request(app)
      .post('/api/otp/verify')
      .send({ ref: 'otp_1', code: '111111' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('returns 400 on invalid code', async () => {
    db.verifyOtp.mockReturnValue(false);
    const res = await request(app)
      .post('/api/otp/verify')
      .send({ ref: 'otp_1', code: '999999' });
    expect(res.status).toBe(400);
  });
});