import express from "express";
import { createBookingController, getBookingByRefController } from "../controllers/booking.controller.js";

const router = express.Router();

router.post("/bookings", createBookingController);
router.get("/bookings/:bookingRef", getBookingByRefController);

export default router;
