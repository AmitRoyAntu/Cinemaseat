import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/repositories/payment.repository.js', () => ({
  paymentRepository: {
    recordPaymentAttempt: vi.fn(),
    getPayment: vi.fn(),
    processGatewayCallback: vi.fn(),
  },
}));
vi.mock('../../src/repositories/booking.repository.js', () => ({
  bookingRepository: {
    getBookingByRef: vi.fn(),
  },
}));

import { paymentService } from '../../src/services/payment.service.js';
import { paymentRepository } from '../../src/repositories/payment.repository.js';
import { bookingRepository } from '../../src/repositories/booking.repository.js';

describe('payment.service.initiateCharge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    delete globalThis.fetch;
  });

  it('throws BOOKING_NOT_FOUND if the booking ref is unknown', async () => {
    bookingRepository.getBookingByRef.mockReturnValue(null);
    await expect(
      paymentService.initiateCharge({ bookingRef: 'BK_missing' })
    ).rejects.toThrow('BOOKING_NOT_FOUND');
    expect(paymentRepository.recordPaymentAttempt).not.toHaveBeenCalled();
  });

  it('records a PENDING payment and forwards to the gateway', async () => {
    bookingRepository.getBookingByRef.mockReturnValue({
      bookingRef: 'BK_1',
      amount: 500,
    });
    paymentRepository.recordPaymentAttempt.mockResolvedValue();
    globalThis.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });

    const result = await paymentService.initiateCharge({
      bookingRef: 'BK_1',
      amount: 500,
      currency: 'BDT',
    });

    expect(paymentRepository.recordPaymentAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingRef: 'BK_1',
        amount: 500,
        status: 'PENDING',
      })
    );
    expect(result.status).toBe('PENDING');
    expect(result.bookingRef).toBe('BK_1');
    expect(result.paymentId).toMatch(/^pay_/);
  });

  it('returns immediately with PENDING even when gateway times out (fallback path)', async () => {
    bookingRepository.getBookingByRef.mockReturnValue({ bookingRef: 'BK_1', amount: 500 });
    paymentRepository.recordPaymentAttempt.mockResolvedValue();
    globalThis.fetch.mockRejectedValue(new Error('gateway offline'));

    const result = await paymentService.initiateCharge({ bookingRef: 'BK_1', amount: 500 });

    // Service still returns 202-shaped response synchronously
    expect(result.status).toBe('PENDING');
    // Falls back to local setTimeout-driven callback, which we don't wait on here.
  });
});

describe('payment.service.handleCallback', () => {
  it('delegates to the repository and surfaces duplicate flag', async () => {
    paymentRepository.processGatewayCallback.mockResolvedValue({
      duplicate: true,
      status: 'CONFIRMED',
    });

    const result = await paymentService.handleCallback({
      event_id: 'evt_1',
      payment_id: 'pay_1',
      booking_ref: 'BK_1',
      status: 'SUCCEEDED',
    });

    expect(result.duplicate).toBe(true);
    expect(paymentRepository.processGatewayCallback).toHaveBeenCalledWith({
      eventId: 'evt_1',
      paymentId: 'pay_1',
      bookingRef: 'BK_1',
      status: 'SUCCEEDED',
      amount: undefined,
    });
  });
});
