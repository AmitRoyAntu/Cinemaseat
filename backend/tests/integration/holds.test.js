/**
 * Phase 12 — integration: holds
 *
 * These tests talk to a REAL PostgreSQL database. They verify the
 * atomic state-transition guarantee the problem statement requires:
 *
 *   - A first POST /holds turns AVAILABLE -> HELD.
 *   - A second POST /holds for the same seat is rejected with 409.
 *   - The DB contains exactly one HELD row.
 *   - The atomic UPDATE is row-locking safe (100 concurrent requests
 *     produce exactly one success).
 *   - HOLD_TTL_SECONDS=2 lets expired holds be reclaimed.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';

// _db.js probes Postgres at import time (top-level await). Anything we
// import AFTER this module sees a stable "is the DB up?" answer.
import {
  skipIfNoDb,
  itDb,
  getPool,
  resetSeat,
  isDbAvailable,
  DEFAULT_SHOWTIME,
  SEAT,
} from './_db.js';

// Import the app LAST so the DB probe above has already completed by
// the time the app is loaded.
import app from '../../src/app.js';

const pool = isDbAvailable() ? getPool() : null;

describe('Phase 12 — integration: holds (real DB)', () => {
  beforeAll(() => {
    skipIfNoDb();
  });

  afterAll(async () => {
    if (pool) await pool.end().catch(() => {});
  });

  beforeEach(async () => {
    if (!isDbAvailable()) return;
    await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A1);
    await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A2);
    await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A3);
    await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.A4);
    await resetSeat(pool, DEFAULT_SHOWTIME, SEAT.B1);
  });

  // --- 2. Atomic Hold -----------------------------------------------------

  itDb(
    'AVAILABLE -> POST /holds -> 201 HELD (one row only)',
    async () => {
      // Precondition: seat is AVAILABLE.
      const before = await pool.query(
        `SELECT status FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1 AND (s.row_label || s.seat_number::text) = $2`,
        [DEFAULT_SHOWTIME, SEAT.A1]
      );
      expect(before.rows[0].status).toBe('AVAILABLE');

      // Hold succeeds.
      const res = await request(app)
        .post('/api/holds')
        .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A1 });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('HELD');
      expect(res.body.hold_id).toBeTruthy();

      // DB invariant: exactly one HELD row for this (showtime, seat).
      const after = await pool.query(
        `SELECT status FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1 AND (s.row_label || s.seat_number::text) = $2`,
        [DEFAULT_SHOWTIME, SEAT.A1]
      );
      expect(after.rows[0].status).toBe('HELD');

      // No second HELD row was accidentally created.
      const heldCount = await pool.query(
        `SELECT COUNT(*)::int AS n
         FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1
           AND (s.row_label || s.seat_number::text) = $2
           AND status = 'HELD'`,
        [DEFAULT_SHOWTIME, SEAT.A1]
      );
      expect(heldCount.rows[0].n).toBe(1);
    }
  );

  itDb(
    'HELD -> POST /holds again -> 409 SEAT_UNAVAILABLE (DB still has only 1 HELD)',
    async () => {
      // First hold.
      const first = await request(app)
        .post('/api/holds')
        .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A2 });
      expect(first.status).toBe(201);

      // Second hold for the same seat.
      const second = await request(app)
        .post('/api/holds')
        .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A2 });
      expect(second.status).toBe(409);
      expect(second.body.error).toBe('SEAT_UNAVAILABLE');

      // Database has exactly one HELD row for the pair.
      const r = await pool.query(
        `SELECT COUNT(*)::int AS n
         FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1
           AND (s.row_label || s.seat_number::text) = $2
           AND status = 'HELD'`,
        [DEFAULT_SHOWTIME, SEAT.A2]
      );
      expect(r.rows[0].n).toBe(1);
    }
  );

  itDb(
    '100 concurrent POST /holds -> exactly one 201 + ninety-nine 409s',
    async () => {
      const N = 100;
      const responses = await Promise.all(
        Array.from({ length: N }, () =>
          request(app)
            .post('/api/holds')
            .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A3 })
        )
      );

      const ok = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(ok).toHaveLength(1);
      expect(conflicts).toHaveLength(N - 1);
      expect(ok[0].body.status).toBe('HELD');

      // DB invariant: exactly one HELD row.
      const r = await pool.query(
        `SELECT COUNT(*)::int AS n
         FROM show_seats ss
         JOIN seats s ON s.id = ss.seat_id
         WHERE ss.showtime_id = $1
           AND (s.row_label || s.seat_number::text) = $2
           AND status = 'HELD'`,
        [DEFAULT_SHOWTIME, SEAT.A3]
      );
      expect(r.rows[0].n).toBe(1);
    },
    30000
  );

  // --- 3. Expiration -----------------------------------------------------

  itDb(
    'HOLD_TTL_SECONDS=2 -> seat returns to AVAILABLE after expiry',
    async () => {
      const savedTtl = process.env.HOLD_TTL_SECONDS;
      process.env.HOLD_TTL_SECONDS = '2';

      try {
        // Hold it.
        const hold = await request(app)
          .post('/api/holds')
          .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A4 });
        expect(hold.status).toBe(201);

        // Confirm DB shows HELD.
        const mid = await pool.query(
          `SELECT status FROM show_seats ss
           JOIN seats s ON s.id = ss.seat_id
           WHERE ss.showtime_id = $1
             AND (s.row_label || s.seat_number::text) = $2`,
          [DEFAULT_SHOWTIME, SEAT.A4]
        );
        expect(mid.rows[0].status).toBe('HELD');

        // Wait past the TTL.
        await new Promise((r) => setTimeout(r, 3000));

        // Same seat must be reclaimable now: the atomic UPDATE's WHERE
        // clause accepts status='HELD' rows whose hold_expires_at <= NOW().
        const reclaim = await request(app)
          .post('/api/holds')
          .send({ showtime_id: DEFAULT_SHOWTIME, seat_id: SEAT.A4 });
        expect(reclaim.status).toBe(201);
        expect(reclaim.body.status).toBe('HELD');

        const after = await pool.query(
          `SELECT status FROM show_seats ss
           JOIN seats s ON s.id = ss.seat_id
           WHERE ss.showtime_id = $1
             AND (s.row_label || s.seat_number::text) = $2`,
          [DEFAULT_SHOWTIME, SEAT.A4]
        );
        expect(after.rows[0].status).toBe('HELD');
      } finally {
        if (savedTtl !== undefined) {
          process.env.HOLD_TTL_SECONDS = savedTtl;
        } else {
          delete process.env.HOLD_TTL_SECONDS;
        }
      }
    },
    30000
  );

  // --- Defensive: input validation doesn't talk to the DB at all ---------

  it('400 on missing seat_id is returned without a DB hit', async () => {
    if (!isDbAvailable()) return;
    const res = await request(app)
      .post('/api/holds')
      .send({ showtime_id: DEFAULT_SHOWTIME });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_SEAT_ID');
  });
});