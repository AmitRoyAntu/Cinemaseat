import pool from "../config/database.js";

/**
 * Return a single showtime row by id, or null if it doesn't exist.
 *
 * Used to distinguish "showtime does not exist" (404) from
 * "showtime exists but has zero seats" (200 with []), so the API
 * surface is honest about both states.
 */
export async function findShowtimeById(showtimeId) {
  const query = `
    SELECT
      id,
      movie_id,
      screen_id,
      starts_at,
      ends_at
    FROM showtimes
    WHERE id = $1;
  `;
  const result = await pool.query(query, [showtimeId]);
  return result.rows[0] ?? null;
}