import { getSeatMap } from "../services/seat.service.js";

/**
 * GET /api/showtimes/:showtimeId/seats
 *
 * Returns the per-showtime seat map. Distinguishes:
 *   - 400 INVALID_SHOWTIME_ID: bad path param
 *   - 404 SHOWTIME_NOT_FOUND: showtime does not exist
 *   - 500 INTERNAL_SERVER_ERROR: anything else (DB outage, etc.)
 */
export async function getSeats(req, res) {
  try {
    const showtimeId = Number(req.params.showtimeId);
    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return res.status(400).json({
        error: "INVALID_SHOWTIME_ID",
        message: "showtimeId must be a positive integer.",
      });
    }

    const seats = await getSeatMap(showtimeId);
    return res.status(200).json({
      showtime_id: showtimeId,
      seats,
    });
  } catch (error) {
    if (error.code === "SHOWTIME_NOT_FOUND") {
      return res.status(404).json({
        error: "SHOWTIME_NOT_FOUND",
        message: "Showtime not found.",
      });
    }
    console.error("Failed to fetch seat map:", error);
    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "Failed to fetch seat map.",
    });
  }
}

export const seatController = {
  holdSeat: async (req, res) => {
    const { showtime_id, seat_id, showtimeId, seatId } = req.body;
    const targetShowtime = showtime_id || showtimeId;
    const targetSeat = seat_id || seatId;

    if (!targetShowtime || !targetSeat) {
      return res.status(400).json({ success: false, error: "showtime_id and seat_id are required" });
    }

    const result = await seatService.holdSeat(targetShowtime, targetSeat);
    if (!result.success) {
      return res.status(409).json({
        success: false,
        error: result.reason,
        message: "Seat hold failed. The seat is currently held or already booked."
      });
    }

    res.status(201).json({
      success: true,
      data: result
    });
  }
};
