import express from 'express';
import { seatController } from '../controllers/seat.controller.js';

const router = express.Router();

router.get('/showtimes/:showtimeId/seats', seatController.getSeatMap);
router.post('/holds', seatController.holdSeat);

export default router;
