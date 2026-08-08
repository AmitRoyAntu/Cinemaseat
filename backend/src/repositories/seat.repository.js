import pool from "../config/database.js";

/**
 * Return every show_seat row for a showtime, joined with its physical seat.
 *
 * Important: this queries `show_seats`, not just `seats`, because each
 * show_seat carries the per-showtime status (AVAILABLE / HELD / BOOKED) and
 * the hold expiry. The same physical seat (e.g. F12) will have a different
 * status in different showtimes, so joining through `show_seats` is required.
 */
export async function findSeatsByShowtime(showtimeId) {
  const query = `
    SELECT
      ss.id AS show_seat_id,
      ss.showtime_id,
      s.id AS seat_id,
      s.row_label,
      s.seat_number,
      s.seat_type,
      ss.status,
      ss.hold_expires_at
    FROM show_seats ss
    INNER JOIN seats s
      ON s.id = ss.seat_id
    WHERE ss.showtime_id = $1
    ORDER BY
      s.row_label,
      s.seat_number;
  `;
  const result = await pool.query(query, [showtimeId]);
  return result.rows;
}

export const seatRepository = {
  getSeatMap: (showtimeId) => {
    return db.getSeatMap(showtimeId);
  },
  atomicHoldSeat: async (showtimeId, seatId, holdToken) => {
    return db.atomicHoldSeat(showtimeId, seatId, holdToken);
  },
  cleanupExpired: () => {
    return db.cleanupExpiredHolds();
  }
};
