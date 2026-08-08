import { movieService } from '../services/movie.service.js';

export const movieController = {
  getMovies: async (req, res) => {
    const movies = await movieService.getAllMovies();
    res.json({ success: true, data: movies });
  },

  getMovieById: async (req, res) => {
    const movie = await movieService.getMovieById(req.params.movieId);
    if (!movie) {
      return res.status(404).json({ success: false, error: "Movie not found" });
    }
    res.json({ success: true, data: movie });
  }
};
