import { findSeatsByShowtime } from "../repositories/seat.repository.js";
import { findShowtimeById } from "../repositories/showtime.repository.js";
import crypto from 'crypto';

/**
 * Build the seat-map response for a showtime.
 *
 * Flow:
 *   1. Validate the showtime exists (throws SHOWTIME_NOT_FOUND otherwise).
 *   2. Pull every show_seat joined to its physical seat from the repository.
 *   3. Map DB rows -> API shape so the persistence layer stays decoupled
 *      from what we return to the client.
 */
export async function getSeatMap(showtimeId) {
  const showtime = await findShowtimeById(showtimeId);
  if (!showtime) {
    const error = new Error("SHOWTIME_NOT_FOUND");
    error.code = "SHOWTIME_NOT_FOUND";
    throw error;
  }

  const seats = await findSeatsByShowtime(showtimeId);
  return seats.map((seat) => ({
    id: Number(seat.seat_id),
    show_seat_id: Number(seat.show_seat_id),
    label: `${seat.row_label}${seat.seat_number}`,
    seatId: `${seat.row_label}${seat.seat_number}`,
    row: seat.row_label,
    seatNumber: Number(seat.seat_number),
    type: seat.seat_type,
    status: seat.status,
    hold_expires_at: seat.status === "HELD" ? seat.hold_expires_at : null,
  }));
}

export const seatService = {
  holdSeat: async (showtimeId, seatId) => {
    const holdToken = `ht_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const result = await seatRepository.atomicHoldSeat(showtimeId, seatId, holdToken);
    return result;
  }
};
