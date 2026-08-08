import { holdSeat } from "../services/hold.service.js";

/**
 * POST /api/holds
 *   body: { showtime_id, seat_id }
 *
 * 201 -> seat successfully transitioned AVAILABLE -> HELD
 * 400 -> bad payload (missing or non-positive integer id)
 * 409 -> seat is already HELD (or BOOKED) — caller lost the race
 * 500 -> unexpected failure
 */
export async function createHold(req, res) {
  try {
    const { showtime_id, seat_id } = req.body || {};
    const showtimeId = Number(showtime_id);
    const seatId = Number(seat_id);

    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return res.status(400).json({
        error: "INVALID_SHOWTIME_ID",
        message: "showtime_id must be a positive integer.",
      });
    }
    if (!Number.isInteger(seatId) || seatId <= 0) {
      return res.status(400).json({
        error: "INVALID_SEAT_ID",
        message: "seat_id must be a positive integer.",
      });
    }

    const hold = await holdSeat({ showtimeId, seatId });
    return res.status(201).json(hold);
  } catch (error) {
    if (error.code === "SEAT_UNAVAILABLE") {
      return res.status(409).json({
        error: "SEAT_UNAVAILABLE",
        message: "The selected seat is no longer available.",
      });
    }
    console.error("Failed to create hold:", error);
    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "Failed to create seat hold.",
    });
  }
}