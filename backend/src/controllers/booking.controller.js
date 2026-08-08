import { createBooking } from "../services/booking.service.js";
import {
  getBookingByRef,
  findBookingDetailsById,
} from "../repositories/booking.repository.js";

/**
 * POST /api/bookings
 *
 * Consume one or more hold tokens and produce a PENDING booking.
 * The seat status remains HELD — only a successful payment callback
 * will transition HELD -> BOOKED.
 */
export async function createBookingController(req, res) {
  try {
    let { name, phone, showtime_id, showtimeId, hold_ids, hold_token, holdToken } = req.body || {};
    
    name = name || "Guest Customer";
    phone = phone || "01712345678";
    const targetShowtime = Number(showtime_id || showtimeId);

    let targetHoldIds = hold_ids;
    if (!targetHoldIds && (hold_token || holdToken)) {
      targetHoldIds = [hold_token || holdToken];
    }

    const result = await createBooking({
      name,
      phone,
      showtimeId: targetShowtime,
      holdIds: targetHoldIds,
    });

    const bookingRef = result.booking.booking_ref;

    return res.status(201).json({
      success: true,
      booking_id: Number(result.booking.id),
      booking_ref: bookingRef,
      bookingRef: bookingRef,
      showtime_id: Number(result.booking.showtime_id),
      status: result.booking.status,
      total_amount: Number(result.booking.total_amount),
      data: {
        id: Number(result.booking.id),
        bookingRef: bookingRef,
        booking_ref: bookingRef,
        showtimeId: Number(result.booking.showtime_id),
        status: result.booking.status,
        totalAmount: Number(result.booking.total_amount),
        seats: result.seats.map((seat) => ({
          show_seat_id: Number(seat.id),
          seat_id: Number(seat.seat_id),
          label: `${seat.row_label}${seat.seat_number}`,
        })),
      },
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

/**
 * GET /api/bookings/:bookingRef
 *
 * Query booking status by booking_ref for payment verification polling.
 */
export async function getBookingByRefController(req, res) {
  try {
    const { bookingRef } = req.params;
    if (!bookingRef) {
      return res.status(400).json({ success: false, error: "bookingRef is required" });
    }

    const booking = await getBookingByRef(bookingRef);
    if (!booking) {
      return res.status(404).json({ success: false, error: "Booking not found" });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: Number(booking.id),
        bookingRef: booking.booking_ref,
        booking_ref: booking.booking_ref,
        showtimeId: Number(booking.showtime_id),
        status: booking.status,
        totalAmount: Number(booking.total_amount),
        createdAt: booking.created_at
      }
    });
  } catch (error) {
    console.error("Failed to fetch booking by ref:", error);
    return res.status(500).json({ success: false, error: "Internal server error" });
  }
}

/**
 * GET /api/bookings/:bookingId
 *
 * Phase 11 — Frontend payment status polling.
 *
 * Looks up a booking by its numeric id (returned from POST /api/bookings
 * as `booking_id`) and returns the current status together with the
 * seat labels attached to the booking.
 *
 * Response shape (flat):
 * {
 *   booking_id: 5,
 *   booking_ref: "BK-...",
 *   status: "PENDING" | "CONFIRMED" | "CANCELLED",
 *   total_amount: 450,
 *   showtime_id: 1,
 *   seats: [{ show_seat_id, seat_id, label: "A1" }, ...]
 * }
 */
export async function getBooking(req, res) {
  const bookingId = Number(req.params.bookingId);

  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({
      error: "INVALID_BOOKING_ID",
      message: "bookingId must be a positive integer.",
    });
  }

  try {
    const booking = await findBookingDetailsById(bookingId);

    if (!booking) {
      return res.status(404).json({
        error: "BOOKING_NOT_FOUND",
        message: "No booking matches that id.",
      });
    }

    return res.status(200).json(booking);
  } catch (error) {
    console.error("Failed to fetch booking:", error);
    return res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "Failed to fetch booking.",
    });
  }
}
