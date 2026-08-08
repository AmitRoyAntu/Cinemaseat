import { movieService } from '../services/movie.service.js';

export const movieController = {
  getMovies: (req, res) => {
    const movies = movieService.getAllMovies();
    res.json({ success: true, data: movies });
  },

  getMovieById: (req, res) => {
    const movie = movieService.getMovieById(req.params.movieId);
    if (!movie) {
      return res.status(404).json({ success: false, error: "Movie not found" });
    }
    res.json({ success: true, data: movie });
  }
};
