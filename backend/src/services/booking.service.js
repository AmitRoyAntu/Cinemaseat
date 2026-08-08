import { bookingRepository } from '../repositories/booking.repository.js';

export const bookingService = {
  createBooking: async ({ showtimeId, seatId, holdToken, userPhone, userName }) => {
    return bookingRepository.createBooking({
      showtimeId,
      seatId,
      holdToken,
      userPhone,
      userName
    });
  },
  getBookingByRef: (bookingRef) => {
    return bookingRepository.getBookingByRef(bookingRef);
  }
};
