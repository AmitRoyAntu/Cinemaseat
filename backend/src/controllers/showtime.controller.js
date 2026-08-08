import { movieService } from '../services/movie.service.js';

export const showtimeController = {
  getShowtimesForMovie: (req, res) => {
    const showtimes = movieService.getShowtimesForMovie(req.params.movieId);
    res.json({ success: true, data: showtimes });
  }
};
