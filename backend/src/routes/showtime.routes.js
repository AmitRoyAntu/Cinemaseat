import express from 'express';
import { showtimeController } from '../controllers/showtime.controller.js';

const router = express.Router();

router.get('/movies/:movieId/showtimes', showtimeController.getShowtimesForMovie);

export default router;
