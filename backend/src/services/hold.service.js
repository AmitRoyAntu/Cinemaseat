import { randomUUID } from "crypto";
import { createSeatHold } from "../repositories/hold.repository.js";

/**
 * Try to hold a single seat for a showtime.
 *
 * Returns the freshly-created hold on success.
 * Throws an error with `code === "SEAT_UNAVAILABLE"` if the atomic
 * UPDATE in the repository matched zero rows — meaning the seat is
 * currently HELD by someone else (or already BOOKED).
 *
 * TTL comes from `HOLD_TTL_SECONDS` env (default 120s).
 */
export async function holdSeat({ showtimeId, seatId }) {
  const holdToken = randomUUID();
  const holdTtlSeconds = Number(process.env.HOLD_TTL_SECONDS || 120);

  const hold = await createSeatHold({
    showtimeId,
    seatId,
    holdToken,
    holdTtlSeconds,
  });

  if (!hold) {
    const error = new Error("SEAT_UNAVAILABLE");
    error.code = "SEAT_UNAVAILABLE";
    throw error;
  }

  return {
    success: true,
    hold_id: hold.hold_token,
    holdToken: hold.hold_token,
    showtime_id: Number(hold.showtime_id),
    showtimeId: Number(hold.showtime_id),
    seat_id: Number(hold.seat_id),
    seatId: seatId,
    status: hold.status,
    expires_at: hold.hold_expires_at,
    expiresAt: hold.hold_expires_at,
    data: {
      holdToken: hold.hold_token,
      expiresAt: hold.hold_expires_at,
      seatId: seatId,
      showtimeId: Number(hold.showtime_id)
    }
  };
}