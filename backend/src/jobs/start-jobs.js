// Phase 5 — Background job scheduler.
//
// Starts the hold-expiration sweeper on a fixed interval. The interval is
// short (5s) so the UI stays fresh; correctness does not depend on it.

import { expireHolds } from "./expire-holds.job.js";

const DEFAULT_INTERVAL_MS = 5000;

export function startJobs() {
  const intervalMs = parseInt(
    process.env.HOLD_CLEANUP_INTERVAL_MS || `${DEFAULT_INTERVAL_MS}`,
    10,
  );

  // Run once on boot so we don't wait a full interval after a restart.
  expireHolds().catch((error) =>
    console.error("Initial hold expiration failed:", error),
  );

  setInterval(async () => {
    try {
      await expireHolds();
    } catch (error) {
      console.error("Hold expiration job failed:", error);
    }
  }, intervalMs);

  console.log(`Hold expiration job started. Interval: ${intervalMs}ms`);
}

export default startJobs;