import { db } from '../config/database.js';

export const seatRepository = {
  getSeatMap: (showtimeId) => {
    return db.getSeatMap(showtimeId);
  },
  atomicHoldSeat: async (showtimeId, seatId, holdToken) => {
    return db.atomicHoldSeat(showtimeId, seatId, holdToken);
  },
  cleanupExpired: () => {
    return db.cleanupExpiredHolds();
  }
};
