#!/usr/bin/env bash
# Reset a single show_seat to AVAILABLE so the concurrency test has a clean target.
# Usage:
#   ./tests/load/reset_seat.sh                       # resets showtime=1, seat=1
#   ./tests/load/reset_seat.sh 1 5                   # resets showtime=1, seat=5
set -euo pipefail

SHOWTIME_ID="${1:-1}"
SEAT_ID="${2:-1}"

cd "$(dirname "$0")/../.."

docker compose exec -T postgres psql -U cinemaseat -d cinemaseat <<SQL
UPDATE show_seats
   SET status='AVAILABLE',
       hold_token=NULL,
       hold_expires_at=NULL,
       updated_at=NOW()
 WHERE showtime_id=${SHOWTIME_ID}
   AND seat_id=${SEAT_ID}
RETURNING id, showtime_id, seat_id, status;
SQL
