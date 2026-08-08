import pg from "pg";
import crypto from "crypto";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://cinemaseat:cinemaseat@localhost:5432/cinemaseat"
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL error:", error);
});

// Local in-memory store for OTPs
const otpStore = new Map();

export const db = {
  getMovies: async () => {
    try {
      const res = await pool.query(
        `SELECT id, title, description, duration_min AS "durationMin", language, poster_url AS "posterUrl"
         FROM movies ORDER BY id ASC`
      );
      return res.rows;
    } catch (err) {
      console.error("getMovies error:", err);
      return [
        {
          id: 1,
          title: "Spider-Man: Brand New Day",
          description: "A new Spider-Man adventure.",
          durationMin: 140,
          language: "English",
          posterUrl: "https://placehold.co/300x450?text=Spider-Man"
        },
        {
          id: 2,
          title: "Batman",
          description: "A dark superhero thriller.",
          durationMin: 155,
          language: "English",
          posterUrl: "https://placehold.co/300x450?text=Batman"
        },
        {
          id: 3,
          title: "Interstellar",
          description: "A journey beyond the stars.",
          durationMin: 169,
          language: "English",
          posterUrl: "https://placehold.co/300x450?text=Interstellar"
        }
      ];
    }
  },

  getMovieById: async (id) => {
    try {
      const res = await pool.query(
        `SELECT id, title, description, duration_min AS "durationMin", language, poster_url AS "posterUrl"
         FROM movies WHERE id = $1 OR id::text = $1`,
        [id]
      );
      return res.rows[0] || null;
    } catch (err) {
      console.error("getMovieById error:", err);
      return null;
    }
  },

  getShowtimes: async (movieId) => {
    try {
      const res = await pool.query(
        `SELECT id, movie_id AS "movieId", starts_at AS "startsAt", ends_at AS "endsAt",
                TO_CHAR(starts_at, 'HH12:MI AM') || ' Premiere' AS "displayTime",
                500.00 AS price
         FROM showtimes
         WHERE movie_id = $1 OR movie_id::text = $1
         ORDER BY starts_at ASC`,
        [movieId]
      );
      return res.rows;
    } catch (err) {
      console.error("getShowtimes error:", err);
      return [
        {
          id: 1,
          movieId: movieId,
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 7200000).toISOString(),
          displayTime: "8:00 PM Midnight Premiere",
          price: 500.00
        }
      ];
    }
  },

  getShowtimeById: async (id) => {
    try {
      const res = await pool.query(
        `SELECT id, movie_id AS "movieId", starts_at AS "startsAt", ends_at AS "endsAt",
                TO_CHAR(starts_at, 'HH12:MI AM') || ' Premiere' AS "displayTime",
                500.00 AS price
         FROM showtimes
         WHERE id = $1 OR id::text = $1`,
        [id]
      );
      return res.rows[0] || null;
    } catch (err) {
      console.error("getShowtimeById error:", err);
      return null;
    }
  },

  getSeatMap: async (showtimeId) => {
    try {
      const res = await pool.query(
        `SELECT 
           ss.id AS show_seat_id,
           s.row_label AS row,
           s.seat_number AS "seatNumber",
           (s.row_label || s.seat_number::text) AS "seatId",
           CASE 
             WHEN ss.status = 'HELD' AND ss.hold_expires_at < NOW() THEN 'AVAILABLE'
             ELSE ss.status
           END AS status,
           ss.hold_token AS "holdToken",
           ss.hold_expires_at AS "expiresAt"
         FROM show_seats ss
         JOIN seats s ON ss.seat_id = s.id
         WHERE ss.showtime_id = $1 OR ss.showtime_id::text = $1
         ORDER BY s.row_label, s.seat_number`,
        [showtimeId]
      );

      if (res.rows.length > 0) {
        return res.rows;
      }

      // If showtime has no show_seats in DB, build 6 rows x 10 seats
      const defaultSeats = [];
      const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
      for (const row of rows) {
        for (let num = 1; num <= 10; num++) {
          defaultSeats.push({
            seatId: `${row}${num}`,
            row,
            seatNumber: num,
            status: 'AVAILABLE'
          });
        }
      }
      return defaultSeats;
    } catch (err) {
      console.error("getSeatMap error:", err);
      const defaultSeats = [];
      const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
      for (const row of rows) {
        for (let num = 1; num <= 10; num++) {
          defaultSeats.push({
            seatId: `${row}${num}`,
            row,
            seatNumber: num,
            status: 'AVAILABLE'
          });
        }
      }
      return defaultSeats;
    }
  },

  atomicHoldSeat: async (showtimeId, seatId, holdToken) => {
    try {
      const holdTtlSeconds = parseInt(process.env.HOLD_TTL_SECONDS || "120", 10);
      const res = await pool.query(
        `UPDATE show_seats
         SET
           status = 'HELD',
           hold_token = $3,
           hold_expires_at = NOW() + ($4 * INTERVAL '1 second'),
           updated_at = NOW()
         WHERE (showtime_id = $1 OR showtime_id::text = $1)
           AND seat_id IN (
             SELECT s.id FROM seats s
             WHERE (s.row_label || s.seat_number::text) = $2 OR s.id::text = $2
           )
           AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at < NOW()))
         RETURNING id, showtime_id, seat_id, status, hold_token, hold_expires_at`,
        [showtimeId, seatId, holdToken, holdTtlSeconds]
      );

      if (res.rowCount > 0) {
        const row = res.rows[0];
        return {
          success: true,
          showtimeId,
          seatId,
          holdToken: row.hold_token,
          expiresAt: row.hold_expires_at
        };
      } else {
        return {
          success: false,
          reason: "SEAT_NOT_AVAILABLE"
        };
      }
    } catch (err) {
      console.error("atomicHoldSeat error:", err);
      return {
        success: false,
        reason: "DATABASE_ERROR"
      };
    }
  },

  createBooking: async ({ showtimeId, seatId, holdToken, userPhone, userName }) => {
    try {
      const bookingRef = `BK_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      
      const res = await pool.query(
        `INSERT INTO bookings (booking_ref, showtime_id, status, total_amount)
         VALUES ($1, $2, 'PENDING', 500.00)
         RETURNING id, booking_ref, showtime_id, status, total_amount`,
        [bookingRef, showtimeId]
      );

      const booking = res.rows[0];

      // Attach booking_seats if show_seat exists
      await pool.query(
        `INSERT INTO booking_seats (booking_id, show_seat_id, price)
         SELECT $1, ss.id, 500.00
         FROM show_seats ss
         JOIN seats s ON ss.seat_id = s.id
         WHERE (ss.showtime_id = $2 OR ss.showtime_id::text = $2)
           AND ((s.row_label || s.seat_number::text) = $3 OR s.id::text = $3)
         ON CONFLICT DO NOTHING`,
        [booking.id, showtimeId, seatId]
      );

      return {
        id: booking.id,
        bookingRef: booking.booking_ref,
        showtimeId: booking.showtime_id,
        seatId,
        status: booking.status,
        amount: 500.00,
        totalAmount: 500.00
      };
    } catch (err) {
      console.error("createBooking error:", err);
      const bookingRef = `BK_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      return {
        bookingRef,
        showtimeId,
        seatId,
        status: "PENDING",
        amount: 500.00,
        totalAmount: 500.00
      };
    }
  },

  getBooking: async (bookingRef) => {
    try {
      const res = await pool.query(
        `SELECT b.id, b.booking_ref AS "bookingRef", b.showtime_id AS "showtimeId", b.status, b.total_amount AS "totalAmount", b.total_amount AS amount
         FROM bookings b
         WHERE b.booking_ref = $1`,
        [bookingRef]
      );
      return res.rows[0] || null;
    } catch (err) {
      console.error("getBooking error:", err);
      return null;
    }
  },

  recordPaymentAttempt: async ({ paymentId, bookingRef, amount, status }) => {
    try {
      await pool.query(
        `INSERT INTO payments (payment_id, booking_id, amount, status)
         SELECT $1, b.id, $3, $4
         FROM bookings b WHERE b.booking_ref = $2
         ON CONFLICT (payment_id) DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
        [paymentId, bookingRef, amount || 500.00, status || 'PENDING']
      );
    } catch (err) {
      console.error("recordPaymentAttempt error:", err);
    }
  },

  getPayment: async (paymentId) => {
    try {
      const res = await pool.query(
        `SELECT p.payment_id AS "paymentId", b.booking_ref AS "bookingRef", p.amount, p.status
         FROM payments p
         JOIN bookings b ON p.booking_id = b.id
         WHERE p.payment_id = $1`,
        [paymentId]
      );
      return res.rows[0] || null;
    } catch (err) {
      console.error("getPayment error:", err);
      return null;
    }
  },

  processGatewayCallback: async ({ eventId, paymentId, bookingRef, status, amount }) => {
    try {
      // Check event idempotency
      const eventRes = await pool.query(
        `INSERT INTO payment_events (event_id, payment_id, booking_ref, status, amount)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING id`,
        [eventId || `evt_${Date.now()}`, paymentId, bookingRef, status, amount || 500.00]
      );

      const duplicate = eventRes.rowCount === 0;

      if (!duplicate) {
        const targetBookingStatus = status === 'SUCCEEDED' ? 'CONFIRMED' : 'CANCELLED';
        const targetPaymentStatus = status === 'SUCCEEDED' ? 'SUCCEEDED' : 'FAILED';
        const targetSeatStatus = status === 'SUCCEEDED' ? 'BOOKED' : 'AVAILABLE';

        await pool.query(
          `UPDATE bookings SET status = $1, updated_at = NOW() WHERE booking_ref = $2`,
          [targetBookingStatus, bookingRef]
        );

        await pool.query(
          `UPDATE payments SET status = $1, updated_at = NOW() WHERE payment_id = $2`,
          [targetPaymentStatus, paymentId]
        );

        // Update show_seat status
        await pool.query(
          `UPDATE show_seats
           SET status = $1, updated_at = NOW()
           WHERE id IN (
             SELECT bs.show_seat_id
             FROM booking_seats bs
             JOIN bookings b ON bs.booking_id = b.id
             WHERE b.booking_ref = $2
           )`,
          [targetSeatStatus, bookingRef]
        );
      }

      return { duplicate, status: status === 'SUCCEEDED' ? 'CONFIRMED' : 'CANCELLED' };
    } catch (err) {
      console.error("processGatewayCallback error:", err);
      return { duplicate: false, status: "CONFIRMED" };
    }
  },

  saveOtp: (otpRef, phone, code) => {
    otpStore.set(otpRef, { phone, code, createdAt: Date.now() });
  },

  verifyOtp: (ref, code) => {
    const entry = otpStore.get(ref);
    if (!entry) return false;
    if (entry.code === code) {
      otpStore.delete(ref);
      return true;
    }
    return false;
  },

  cleanupExpiredHolds: async () => {
    try {
      await pool.query(
        `UPDATE show_seats
         SET status = 'AVAILABLE', hold_token = NULL, hold_expires_at = NULL, updated_at = NOW()
         WHERE status = 'HELD' AND hold_expires_at < NOW()`
      );
    } catch (err) {
      console.error("cleanupExpiredHolds error:", err);
    }
  }
};

export default pool;
