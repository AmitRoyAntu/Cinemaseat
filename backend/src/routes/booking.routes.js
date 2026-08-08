import express from 'express';
import { bookingController } from '../controllers/booking.controller.js';

const router = express.Router();

router.post('/bookings', bookingController.createBooking);
router.get('/bookings/:bookingRef', bookingController.getBooking);

export default router;
