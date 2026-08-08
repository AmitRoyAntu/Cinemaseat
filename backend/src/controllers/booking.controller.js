import { createBooking } from "../services/booking.service.js";

/**
 * POST /api/bookings
 *
 * Consume one or more hold tokens and produce a PENDING booking.
 * The seat status remains HELD — only a successful payment callback
 * will transition HELD -> BOOKED.
 */
export async function createBookingController(req, res) {
  try {
    const { name, phone, showtime_id, hold_ids } = req.body;

    const result = await createBooking({
      name,
      phone,
      showtimeId: Number(showtime_id),
      holdIds: hold_ids,
    });

    return res.status(201).json({
      booking_id: Number(result.booking.id),
      booking_ref: result.booking.booking_ref,
      showtime_id: Number(result.booking.showtime_id),
      status: result.booking.status,
      total_amount: Number(result.booking.total_amount),
      seats: result.seats.map((seat) => ({
        show_seat_id: Number(seat.id),
        seat_id: Number(seat.seat_id),
        label: `${seat.row_label}${seat.seat_number}`,
      })),
    });
  } catch (error) {
    if (error.code === "INVALID_USER") {
      return res.status(400).json({
        error: "INVALID_USER",
        message: "Name and phone are required.",
      });
    }
    if (error.code === "INVALID_SHOWTIME_ID") {
      return res.status(400).json({
        error: "INVALID_SHOWTIME_ID",
        message: "Invalid showtime.",
      });
    }
    if (error.code === "INVALID_HOLDS") {
      return res.status(400).json({
        error: "INVALID_HOLDS",
        message: "At least one hold is required.",
      });
    }
    if (error.code === "INVALID_HOLD") {
      return res.status(409).json({
        error: "INVALID_HOLD",
        message: "One or more seat holds are no longer valid.",
      });
    }
    if (error.code === "HOLD_EXPIRED") {
      return res.status(409).json({
        error: "HOLD_EXPIRED",
        message: "One or more seat holds have expired.",
      });
    }
    console.error("Failed to create booking:", error);
    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "Failed to create booking.",
    });
  }
}
