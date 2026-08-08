// Phase 4.1 — Scenario A: atomic seat-hold concurrency proof.
//
// Contract under test:
//   100 simultaneous POST /api/holds for the SAME (showtime_id, seat_id)
//     → exactly 1 × 201, 99 × 409, 0 × 500
//
// Run with:
//   k6 run tests/load/scenario-a.js
//
// Before running, reset the target seat:
//   docker compose exec postgres psql -U cinemaseat -d cinemaseat -c \
//     "UPDATE show_seats SET status='AVAILABLE', hold_token=NULL, hold_expires_at=NULL \
//      WHERE showtime_id=1 AND seat_id=1;"

import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";

const successfulHolds = new Counter("successful_holds");
const rejectedHolds = new Counter("rejected_holds");
const unexpectedResponses = new Counter("unexpected_responses");

export const options = {
  scenarios: {
    seat_race: {
      executor: "shared-iterations",
      vus: 100,
      iterations: 100,
      maxDuration: "30s",
    },
  },
  thresholds: {
    successful_holds: ["count==1"],
    rejected_holds: ["count==99"],
    unexpected_responses: ["count==0"],
  },
};

export default function () {
  const response = http.post(
    `${BASE_URL}/api/holds`,
    JSON.stringify({
      showtime_id: 1,
      seat_id: 1,
    }),
    {
      headers: {
        "Content-Type": "application/json",
      },
    },
  );

  if (response.status === 201) {
    successfulHolds.add(1);
  } else if (response.status === 409) {
    rejectedHolds.add(1);
  } else {
    unexpectedResponses.add(1);
  }

  check(response, {
    "status is 201 or 409": (r) => r.status === 201 || r.status === 409,
  });
}
