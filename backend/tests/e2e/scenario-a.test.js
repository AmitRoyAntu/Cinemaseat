import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

/**
 * Scenario A - concurrent seat contention.
 *
 * 100 simultaneous holds for the SAME (showtime_id, seat_id) must result in:
 *   - exactly ONE 201 success
 *   - 99 409 SEAT_UNAVAILABLE responses
 *
 * In-process simulation: we mock `createSeatHold` (the atomic UPDATE
 * boundary) so that it succeeds only the very first time and returns null
 * on every subsequent call. This faithfully models the row-lock guarantee
 * PostgreSQL provides. The test then asserts the controller produces the
 * right status codes.
 *
 * For a true concurrency proof against PostgreSQL row locking, run the
 * accompanying k6 script: tests/load/scenario-a.js
 */

vi.mock('../../src/repositories/hold.repository.js', () => ({
  createSeatHold: vi.fn(),
}));

import app from '../../src/app.js';
import { createSeatHold } from '../../src/repositories/hold.repository.js';

describe('Scenario A - concurrent holds (in-process simulation)', () => {
  it('returns exactly one 201 and the rest 409', async () => {
    let callCount = 0;
    createSeatHold.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          hold_token: 'uuid-winner',
          showtime_id: 1,
          seat_id: 7,
          status: 'HELD',
          hold_expires_at: new Date(Date.now() + 120_000),
        };
      }
      return null;
    });

    const N = 100;
    const requests = Array.from({ length: N }, () =>
      request(app).post('/api/holds').send({ showtime_id: 1, seat_id: 7 })
    );
    const responses = await Promise.all(requests);

    const success = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(success).toHaveLength(1);
    expect(conflicts).toHaveLength(N - 1);
    expect(success[0].body.hold_id).toBe('uuid-winner');
  });

  it('preserves correctness when 1000 requests race for 1 seat', async () => {
    let callCount = 0;
    createSeatHold.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          hold_token: 'uuid-winner-1000',
          showtime_id: 1,
          seat_id: 99,
          status: 'HELD',
          hold_expires_at: new Date(Date.now() + 120_000),
        };
      }
      return null;
    });

    const N = 1000;
    const responses = await Promise.all(
      Array.from({ length: N }, () =>
        request(app).post('/api/holds').send({ showtime_id: 1, seat_id: 99 })
      )
    );
    expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(N - 1);
  });
});
