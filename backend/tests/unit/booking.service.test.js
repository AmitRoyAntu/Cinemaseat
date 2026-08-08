import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/repositories/booking.repository.js', () => ({
  bookingRepository: {
    createBooking: vi.fn(),
    getBookingByRef: vi.fn(),
  },
}));

import { bookingService } from '../../src/services/booking.service.js';
import { bookingRepository } from '../../src/repositories/booking.repository.js';

describe('booking.service.createBooking', () => {
  it('forwards all required fields to the repository', async () => {
    bookingRepository.createBooking.mockResolvedValue({
      bookingRef: 'BK_123',
      status: 'PENDING',
    });

    const result = await bookingService.createBooking({
      showtimeId: 1,
      seatId: 5,
      holdToken: 'ht_abc',
      userPhone: '01700000000',
      userName: 'Test',
    });

    expect(result.bookingRef).toBe('BK_123');
    expect(bookingRepository.createBooking).toHaveBeenCalledWith({
      showtimeId: 1,
      seatId: 5,
      holdToken: 'ht_abc',
      userPhone: '01700000000',
      userName: 'Test',
    });
  });

  it('propagates repository errors', async () => {
    bookingRepository.createBooking.mockRejectedValue(new Error('DB down'));
    await expect(
      bookingService.createBooking({ showtimeId: 1, seatId: 5, holdToken: 'x' })
    ).rejects.toThrow('DB down');
  });
});

describe('booking.service.getBookingByRef', () => {
  it('returns the booking when found', () => {
    bookingRepository.getBookingByRef.mockReturnValue({ bookingRef: 'BK_1', status: 'CONFIRMED' });
    expect(bookingService.getBookingByRef('BK_1').status).toBe('CONFIRMED');
  });

  it('returns null when booking is missing', () => {
    bookingRepository.getBookingByRef.mockReturnValue(null);
    expect(bookingService.getBookingByRef('missing')).toBeNull();
  });
});
