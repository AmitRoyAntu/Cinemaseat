import { createBookingWithSeats } from "../repositories/booking.repository.js";

/**
 * Booking service — input validation + orchestration.
 *
 * The repository owns the SQL transaction; the service owns the contract.
 * Any failure here is signalled by setting `error.code` on the thrown
 * Error object, which the controller maps to an HTTP status.
 */
export async function createBooking({
  name,
  phone,
  showtimeId,
  holdIds,
}) {
  if (!name || !phone) {
    const error = new Error("INVALID_USER");
    error.code = "INVALID_USER";
    throw error;
  }

  if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
    const error = new Error("INVALID_SHOWTIME_ID");
    error.code = "INVALID_SHOWTIME_ID";
    throw error;
  }

  if (!Array.isArray(holdIds) || holdIds.length === 0) {
    const error = new Error("INVALID_HOLDS");
    error.code = "INVALID_HOLDS";
    throw error;
  }

  return createBookingWithSeats({
    name,
    phone,
    showtimeId,
    holdIds,
  });
}
