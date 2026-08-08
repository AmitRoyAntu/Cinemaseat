import { seatService } from '../services/seat.service.js';

export const seatController = {
  getSeatMap: (req, res) => {
    const { showtimeId } = req.params;
    const seatMap = seatService.getSeatMap(showtimeId);
    res.json({ success: true, showtimeId, seats: seatMap });
  },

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
