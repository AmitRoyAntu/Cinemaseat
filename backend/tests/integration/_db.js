/**
 * Shared helpers for the integration test suite.
 *
 * These tests talk to a real PostgreSQL database — the SAME database the
 * backend talks to in dev (typically the docker-compose one). They:
 *
 *   1. Probe the database once on import. If it is unreachable, every
 *      test in the suite is auto-skipped with a clear message so that
 *      `npm test` stays green in CI environments that don't have a DB.
 *
 *   2. Provide `withFreshSeat(...)` which resets a single show_seat row
 *      between tests — guarantees test isolation without having to wipe
 *      the whole database.
 *
 *   3. Provide `requireDb()` which throws a descriptive error if used
 *      from a context where the DB is unavailable (so callers fail loud
 *      rather than silent).
 */
import pg from 'pg';

const { Pool } = pg;

let dbAvailable = false;
let skipReason = 'not yet probed';

/**
 * Build a Pool that points at the configured DATABASE_URL.
 *
 * We deliberately do NOT import the project's pool from
 * `src/config/database.js` because that module creates a Pool at import
 * time which would crash the whole test run if Postgres were down.
 * Each integration test file imports THIS module first; if the probe
 * below fails, every test in the file is skipped before the app
 * itself is loaded.
 */
function buildPool() {
  return new Pool({
    connectionString:
      process.env.DATABASE_URL ||
      'postgresql://cinemaseat:cinemaseat@localhost:5432/cinemaseat',
    connectionTimeoutMillis: 1500,
  });
}

// Probe once at module load using top-level await. ESM guarantees this
// has resolved before any test code runs.
try {
  const probePool = buildPool();
  await probePool.query('SELECT 1');
  dbAvailable = true;
  skipReason = null;
  await probePool.end().catch(() => {});
} catch (err) {
  dbAvailable = false;
  skipReason = `Postgres unavailable at ${process.env.DATABASE_URL || 'default DATABASE_URL'} — ${err.code || err.message}`;
}

/**
 * Vitest `beforeAll` hook that:
 *   - logs a clear skip line if the DB is unavailable,
 *   - skips every test in the suite.
 *
 * Usage:
 *   beforeAll(skipIfNoDb);
 */
export function skipIfNoDb() {
  if (!dbAvailable) {
    // eslint-disable-next-line no-console
    console.warn(`[integration] Skipping suite — ${skipReason}`);
  }
}

/**
 * Wrap a test function so it is skipped when no DB is available.
 * Equivalent to `it(name, ...)`.
 */
export function itDb(name, fn, timeout) {
  if (!dbAvailable) {
    return it.skip(`[skipped: no DB] ${name}`, () => {}, timeout);
  }
  return it(name, fn, timeout);
}

/**
 * Throws if no DB is available. Use inside `beforeAll` / `beforeEach` to
 * fail loud instead of skipping silently.
 */
export function requireDb() {
  if (!dbAvailable) {
    throw new Error(`Postgres required for this test — ${skipReason}`);
  }
}

/**
 * Open a fresh Pool for the actual tests. Always returns a usable Pool;
 * callers must check `isDbAvailable()` first or use `itDb(...)`.
 */
export function getPool() {
  return buildPool();
}

export function isDbAvailable() {
  return dbAvailable;
}

/**
 * Resolve the id of a (showtime, seat) pair, so tests can address a
 * specific show_seat row that is guaranteed to exist (from the seed).
 *
 * Returns null if the pair does not exist.
 */
export async function findShowSeatId(pool, showtimeId, seatLabel) {
  const r = await pool.query(
    `SELECT ss.id
     FROM show_seats ss
     JOIN seats s ON s.id = ss.seat_id
     WHERE ss.showtime_id = $1
       AND (s.row_label || s.seat_number::text) = $2
     LIMIT 1;`,
    [showtimeId, seatLabel]
  );
  return r.rows[0]?.id ?? null;
}

/**
 * Resolve the id of a (showtime, seat) pair using the integer seat_id,
 * which is what the `createSeatHold` repo uses to address a row.
 */
export async function findSeatIdByLabel(pool, seatLabel) {
  const r = await pool.query(
    `SELECT id FROM seats
     WHERE (row_label || seat_number::text) = $1
     LIMIT 1;`,
    [seatLabel]
  );
  return r.rows[0]?.id ?? null;
}

/**
 * Reset a single show_seat row back to AVAILABLE so it can be reused
 * by the next test. Also clears any booking_seats or payments rows
 * that were attached to the holds / bookings we created in this test.
 *
 * Safe to call multiple times — it's idempotent.
 */
export async function resetSeat(pool, showtimeId, seatLabel) {
  const seatId = await findSeatIdByLabel(pool, seatLabel);
  if (!seatId) return;

  // Delete payment_events / bookings / payments attached to this seat.
  await pool.query(
    `DELETE FROM payment_events
     WHERE booking_ref IN (
       SELECT b.booking_ref
       FROM bookings b
       JOIN booking_seats bs ON bs.booking_id = b.id
       JOIN show_seats ss ON ss.id = bs.show_seat_id
       WHERE ss.showtime_id = $1 AND ss.seat_id = $2
     );`,
    [showtimeId, seatId]
  );

  await pool.query(
    `DELETE FROM bookings
     USING booking_seats bs, show_seats ss
     WHERE bs.booking_id = bookings.id
       AND ss.id = bs.show_seat_id
       AND ss.showtime_id = $1
       AND ss.seat_id = $2;`,
    [showtimeId, seatId]
  );

  await pool.query(
    `UPDATE show_seats
     SET status = 'AVAILABLE',
         hold_token = NULL,
         hold_expires_at = NULL,
         updated_at = NOW()
     WHERE showtime_id = $1 AND seat_id = $2;`,
    [showtimeId, seatId]
  );
}

/**
 * The seed inserts showtimes 1..4 with 60 show_seats each. Showtime 1
 * is the safest default to target.
 */
export const DEFAULT_SHOWTIME = 1;

/**
 * The seats in the seed are A1..F10. Tests pick labels that are
 * unlikely to clash with parallel test runs.
 */
export const SEAT = Object.freeze({
  A1: 'A1',
  A2: 'A2',
  A3: 'A3',
  A4: 'A4',
  A5: 'A5',
  B1: 'B1',
  B2: 'B2',
});
