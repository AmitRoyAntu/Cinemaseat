import { db } from '../config/database.js';

export const bookingRepository = {
  createBooking: async (data) => {
    return db.createBooking(data);
  },
  getBookingByRef: (bookingRef) => {
    return db.getBooking(bookingRef);
  }
};
