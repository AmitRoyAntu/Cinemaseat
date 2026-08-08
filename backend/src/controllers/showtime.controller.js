import { movieService } from '../services/movie.service.js';

export const showtimeController = {
  getShowtimesForMovie: async (req, res) => {
    const showtimes = await movieService.getShowtimesForMovie(req.params.movieId);
    res.json({ success: true, data: showtimes });
  }
};
