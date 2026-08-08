import { seatRepository } from '../repositories/seat.repository.js';
import crypto from 'crypto';

export const seatService = {
  getSeatMap: (showtimeId) => {
    return seatRepository.getSeatMap(showtimeId);
  },
  holdSeat: async (showtimeId, seatId) => {
    const holdToken = `ht_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const result = await seatRepository.atomicHoldSeat(showtimeId, seatId, holdToken);
    return result;
  }
};
