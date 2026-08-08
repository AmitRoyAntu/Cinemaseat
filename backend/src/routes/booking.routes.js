import express from "express";
import {
  createBookingController,
  getBookingByRefController,
  getBooking,
} from "../controllers/booking.controller.js";

const router = express.Router();

router.post("/bookings", createBookingController);

// Numeric booking id (Phase 11 — frontend payment polling).
router.get("/bookings/:bookingId(\\d+)", getBooking);

// Booking reference (e.g. BK-...) — used by the payment service.
router.get("/bookings/:bookingRef", getBookingByRefController);

export default router;
