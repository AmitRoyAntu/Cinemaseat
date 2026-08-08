import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getMovies,
  getShowtimesForMovie,
} from "../services/api";

function formatShowtime(iso) {
  const date = new Date(iso);
  return {
    date: date.toLocaleDateString(),
    time: date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    }),
  };
}

export default function Showtimes() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const moviesRes = await getMovies();
        const movies = moviesRes.data || [];
        const listings = [];
        for (const movie of movies) {
          try {
            const stRes = await getShowtimesForMovie(
              movie.id
            );
            const showtimes = stRes.data || [];
            for (const st of showtimes) {
              listings.push({
                showtimeId: st.id,
                movieId: movie.id,
                movie: movie.title,
                price: st.price,
                ...formatShowtime(st.startsAt),
                displayTime: st.displayTime,
              });
            }
          } catch (err) {
            // skip movies with no showtimes
          }
        }
        setRows(listings);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Failed to load showtimes."
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <main className="page">
        <p>Loading showtimes...</p>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Showtimes</h1>
      {error && <p className="error">{error}</p>}
      {rows.length === 0 && !error && (
        <p className="hint">No showtimes available.</p>
      )}
      {rows.map((showtime) => (
        <div
          key={`${showtime.movieId}-${showtime.showtimeId}`}
          className="card"
        >
          <h2>{showtime.movie}</h2>
          <p>
            {showtime.date} {showtime.time}
            {showtime.displayTime
              ? ` — ${showtime.displayTime}`
              : ""}
          </p>
          <p>Price: ৳{showtime.price}</p>
          <Link
            to={`/seats/${showtime.showtimeId}`}
            className="btn"
          >
            Select Seats
          </Link>
        </div>
      ))}
    </main>
  );
}