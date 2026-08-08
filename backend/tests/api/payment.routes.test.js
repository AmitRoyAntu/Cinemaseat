import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

vi.mock('../../src/repositories/payment.repository.js', () => ({
  paymentRepository: {
    recordPaymentAttempt: vi.fn(),
    processGatewayCallback: vi.fn(),
  },
}));
vi.mock('../../src/repositories/booking.repository.js', () => ({
  bookingRepository: {
    getBookingByRef: vi.fn(),
  },
}));

import app from '../../src/app.js';
import { paymentRepository } from '../../src/repositories/payment.repository.js';
import { bookingRepository } from '../../src/repositories/booking.repository.js';

describe('POST /api/payments/charge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('gateway offline'));
  });
  afterEach(() => {
    delete globalThis.fetch;
  });

  it('returns 400 when booking_ref is missing', async () => {
    const res = await request(app).post('/api/payments/charge').send({ amount: 500 });
    expect(res.status).toBe(400);
  });

  it('returns 202 with PENDING on a valid charge', async () => {
    bookingRepository.getBookingByRef.mockReturnValue({ bookingRef: 'BK_1', amount: 500 });
    paymentRepository.recordPaymentAttempt.mockResolvedValue();

    const res = await request(app)
      .post('/api/payments/charge')
      .send({ booking_ref: 'BK_1', amount: 500 });

    expect(res.status).toBe(202);
    expect(res.body.status).toBe('PENDING');
    expect(res.body.booking_ref).toBe('BK_1');
  });
});

describe('POST /api/payments/callback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ALWAYS returns 200 even on duplicate event_id (no retry-storm)', async () => {
    paymentRepository.processGatewayCallback.mockResolvedValue({
      duplicate: true,
      status: 'CONFIRMED',
    });

    const res = await request(app)
      .post('/api/payments/callback')
      .send({
        event_id: 'evt_dup',
        payment_id: 'pay_1',
        booking_ref: 'BK_1',
        status: 'SUCCEEDED',
      });

    expect(res.status).toBe(200);
    expect(res.body.duplicate).toBe(true);
  });

  it('returns 200 even when the payload is malformed (gateway-retry contract)', async () => {
    paymentRepository.processGatewayCallback.mockResolvedValue({
      duplicate: false,
      status: 'CONFIRMED',
    });
    const res = await request(app).post('/api/payments/callback').send({ random: 'payload' });
    expect(res.status).toBe(200);
  });

  it('returns 200 even when the service throws (Requirement #2)', async () => {
    paymentRepository.processGatewayCallback.mockRejectedValue(new Error('db down'));
    const res = await request(app)
      .post('/api/payments/callback')
      .send({ event_id: 'evt_1', payment_id: 'pay_1', booking_ref: 'BK_1' });
    expect(res.status).toBe(200);
    expect(res.body.error_handled).toBeTruthy();
  });
});