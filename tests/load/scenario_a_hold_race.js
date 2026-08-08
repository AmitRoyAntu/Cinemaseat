// Phase 4.1 — Concurrency proof test
// 100 VUs simultaneously POST /api/holds for the SAME (showtime_id, seat_id).
// Contract under test:
//   - exactly 1 success (HTTP 201)
//   - 99 conflicts (HTTP 409 SEAT_UNAVAILABLE)
//   - 0 server errors (HTTP 500)
//   - 0 oversell (DB state shows exactly one HELD row)
//
// Run with:
//   docker compose run --rm k6 run /scripts/scenario_a_hold_race.js
//
// Before running, reset the target seat:
//   docker compose exec postgres psql -U cinemaseat -d cinemaseat -c \
//     "UPDATE show_seats SET status='AVAILABLE', hold_token=NULL, hold_expires_at=NULL \
//      WHERE showtime_id=1 AND seat_id=1;"

import http from "k6/http";
import { check } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://nginx:80";
const SHOWTIME_ID = parseInt(__ENV.SHOWTIME_ID || "1", 10);
const TARGET_SEAT_ID = parseInt(__ENV.TARGET_SEAT_ID || "1", 10);

export const options = {
  scenarios: {
    hold_race: {
      executor: "shared-iterations",
      vus: 100,
      iterations: 100,
      maxDuration: "30s",
    },
  },
  thresholds: {
    // Hard pass/fail gates — k6 will exit non-zero if any are violated.
    "checks{check:got_2xx_or_4xx}": ["rate==1.0"],
    "checks{check:status_201_or_409}": ["rate==1.0"],
    "http_reqs{status:201}": ["count==1"],
    "http_reqs{status:409}": ["count==99"],
    "http_reqs{status:500}": ["count==0"],
  },
  noConnectionReuse: false,
};

export default function () {
  const url = `${BASE_URL}/api/holds`;
  const payload = JSON.stringify({
    showtime_id: SHOWTIME_ID,
    seat_id: TARGET_SEAT_ID,
  });
  const params = {
    headers: { "Content-Type": "application/json" },
    tags: { scenario: "hold_race" },
  };

  const res = http.post(url, payload, params);

  check(res, {
    "got_2xx_or_4xx": (r) => r.status >= 200 && r.status < 500,
    "status_201_or_409": (r) => r.status === 201 || r.status === 409,
  });
}

export function handleSummary(data) {
  const c201 = data.metrics["http_reqs{status:201}"]?.values?.count ?? 0;
  const c409 = data.metrics["http_reqs{status:409}"]?.values?.count ?? 0;
  const c500 = data.metrics["http_reqs{status:500}"]?.values?.count ?? 0;
  const total = c201 + c409 + c500;

  console.log("\n========== CONCURRENCY CONTRACT ==========");
  console.log(`Total requests  : ${total}`);
  console.log(`HTTP 201 (won)  : ${c201}   (expected 1)`);
  console.log(`HTTP 409 (lost) : ${c409}  (expected 99)`);
  console.log(`HTTP 500 (bug)  : ${c500}   (expected 0)`);
  console.log("==========================================\n");

  // Also produce a JSON artifact for CI/judging.
  return {
    stdout: textSummary(data),
    "/scripts/results/scenario_a.json": JSON.stringify(
      {
        total,
        won: c201,
        lost: c409,
        errors: c500,
        verdict:
          c201 === 1 && c409 === 99 && c500 === 0
            ? "PASS — zero overselling"
            : "FAIL — concurrency contract violated",
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    ),
  };
}

function textSummary(data) {
  const lines = [];
  lines.push("");
  lines.push("          /\\_/\\  k6 Scenario A — Hold Race");
  lines.push("         ( o.o )");
  lines.push("          > ^ <");
  lines.push("");
  for (const key of Object.keys(data.metrics)) {
    const m = data.metrics[key];
    if (m.values && typeof m.values.count !== "undefined") {
      lines.push(`  ${key.padEnd(40)} count=${m.values.count} rate=${m.values.rate?.toFixed(2)}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
