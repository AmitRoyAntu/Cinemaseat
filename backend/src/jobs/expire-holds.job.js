// Phase 5 — Hold expiration sweeper.
//
// IMPORTANT: this job is housekeeping only. The atomic UPDATE in
// hold.repository.js already reclaims expired holds on demand. Correctness
// must NOT depend on this job running.
//
// What this job does:
//   Periodically flips expired HELD rows back to AVAILABLE so the seat map
//   reflects truth quickly (and so booking_seats / dashboard UIs don't show
//   stale "HELD" badges forever).

import pool from "../config/database.js";

export async function expireHolds() {
  const query = `
    UPDATE show_seats
    SET
      status = 'AVAILABLE',
      hold_token = NULL,
      hold_expires_at = NULL,
      updated_at = NOW()
    WHERE
      status = 'HELD'
      AND hold_expires_at <= NOW()
    RETURNING id;
  `;
  const result = await pool.query(query);
  if (result.rowCount > 0) {
    console.log(`Expired ${result.rowCount} seat hold(s)`);
  }
  return result.rowCount;
}

export default expireHolds;