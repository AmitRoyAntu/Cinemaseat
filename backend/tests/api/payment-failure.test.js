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

describe('Payment failure path', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'gateway_ref', status: 'FAILED' }),
    });
  });
  afterEach(() => {
    delete globalThis.fetch;
  });

  it('initiates charge and returns PENDING even when the gateway force=fail', async () => {
    bookingRepository.getBookingByRef.mockReturnValue({ bookingRef: 'BK_1', amount: 500 });
    paymentRepository.recordPaymentAttempt.mockResolvedValue();

    const res = await request(app)
      .post('/api/payments/charge')
      .set('x-mock-force', 'fail')
      .send({ booking_ref: 'BK_1', amount: 500 });

    expect(res.status).toBe(202);
    expect(res.body.status).toBe('PENDING');
  });

  it('callback with status=FAILED does not flip booking to CONFIRMED', async () => {
    paymentRepository.processGatewayCallback.mockResolvedValue({
      duplicate: false,
      status: 'CANCELLED',
    });

    const res = await request(app)
      .post('/api/payments/callback')
      .send({
        event_id: 'evt_fail_1',
        payment_id: 'pay_1',
        booking_ref: 'BK_1',
        status: 'FAILED',
      });

    expect(res.status).toBe(200);
    expect(res.body.booking_status).toBe('CANCELLED');
  });
});
