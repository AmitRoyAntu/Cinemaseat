import { bookingService } from '../services/booking.service.js';

export const bookingController = {
  createBooking: async (req, res) => {
    const { showtime_id, seat_id, hold_token, phone, name, showtimeId, seatId, holdToken } = req.body;
    
    const targetShowtime = showtime_id || showtimeId;
    const targetSeat = seat_id || seatId;
    const targetHoldToken = hold_token || holdToken;

    if (!targetShowtime || !targetSeat || !targetHoldToken) {
      return res.status(400).json({ success: false, error: "showtime_id, seat_id, and hold_token are required" });
    }

    try {
      const booking = await bookingService.createBooking({
        showtimeId: targetShowtime,
        seatId: targetSeat,
        holdToken: targetHoldToken,
        userPhone: phone || '01700000000',
        userName: name || 'Guest User'
      });
      res.status(201).json({ success: true, data: booking });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  },

  getBooking: (req, res) => {
    const booking = bookingService.getBookingByRef(req.params.bookingRef);
    if (!booking) {
      return res.status(404).json({ success: false, error: "Booking not found" });
    }
    res.json({ success: true, data: booking });
  }
};
