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
    const { showtime_id, seat_id, showtimeId, seatId } = req.body || {};
    const targetShowtime = Number(showtime_id || showtimeId);
    const targetSeat = seat_id !== undefined ? seat_id : seatId;

    if (!Number.isInteger(targetShowtime) || targetShowtime <= 0) {
      return res.status(400).json({
        error: "INVALID_SHOWTIME_ID",
        message: "showtime_id must be a positive integer.",
      });
    }
    if (targetSeat === undefined || targetSeat === null || targetSeat === "") {
      return res.status(400).json({
        error: "INVALID_SEAT_ID",
        message: "seat_id is required.",
      });
    }

    const hold = await holdSeat({ showtimeId: targetShowtime, seatId: targetSeat });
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