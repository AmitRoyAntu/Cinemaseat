import { db } from '../config/database.js';

export const movieService = {
  getAllMovies: () => {
    return db.getMovies();
  },
  getMovieById: (id) => {
    return db.getMovieById(id);
  },
  getShowtimesForMovie: (movieId) => {
    return db.getShowtimes(movieId);
  },
  getShowtimeById: (id) => {
    return db.getShowtimeById(id);
  }
};
