# CinemaSeat

A highly scalable movie ticket booking system designed for concurrency
and zero seat overselling.

## System Architecture

-   **Modular Monolith**: Node.js + Express backend
-   **Frontend**: React + Vite
-   **Database**: PostgreSQL
-   **Reverse Proxy**: Nginx
-   **Containerization**: Docker Compose

## Quick Start

``` bash
docker compose up --build
```

Then open <http://localhost:8080>.

## API --- Seat Map

The seat map endpoint is the read-side of the booking flow: for a given
showtime, the server returns the per-showtime status (`AVAILABLE` /
`HELD` / `BOOKED`) of every physical seat. This is also the endpoint
judges use to verify that the booking flow is concurrency-safe.

### Request

``` http
GET /api/showtimes/:showtimeId/seats
```

  Param          In     Type      Required   Notes
  -------------- ------ --------- ---------- -----------------------------
  `showtimeId`   path   integer   yes        Must be a positive integer.

### Success response --- `200 OK`

``` json
{
  "showtime_id": 1,
  "seats": [
    {
      "id": 1,
      "show_seat_id": 1,
      "label": "A1",
      "type": "REGULAR",
      "status": "AVAILABLE",
      "hold_expires_at": null
    },
    {
      "id": 2,
      "show_seat_id": 2,
      "label": "A2",
      "type": "REGULAR",
      "status": "AVAILABLE",
      "hold_expires_at": null
    }
  ]
}
```

`showtime_id: 1` returns 60 seats (6 rows × 10 seats, rows A--F).

### Error responses

  -------------------------------------------------------------------------
  Status                  `error`                   When
  ----------------------- ------------------------- -----------------------
  `400`                   `INVALID_SHOWTIME_ID`     `:showtimeId` is not a
                                                    positive integer.

  `404`                   `SHOWTIME_NOT_FOUND`      Showtime id does not
                                                    exist in the database.

  `500`                   `INTERNAL_SERVER_ERROR`   Unexpected failure
                                                    (e.g. DB outage).
  -------------------------------------------------------------------------

### Example

``` bash
curl http://localhost:8080/api/showtimes/1/seats
curl http://localhost:8080/api/showtimes/999/seats  # -> 404 SHOWTIME_NOT_FOUND
```

## API --- Atomic Seat Hold

This is the write-side of the booking flow and the single point that
protects the system against double-booking under concurrency. The
availability check and the state change happen inside one PostgreSQL
`UPDATE` statement, so 100 simultaneous requests against the same
`(showtime_id, seat_id)` resolve to exactly one winner.

### Request

``` http
POST /api/holds
Content-Type: application/json

{
  "showtime_id": 1,
  "seat_id": 42
}
```

### Success response --- `201 Created`

``` json
{
  "hold_id": "11111111-2222-3333-4444-555555555555",
  "showtime_id": 1,
  "seat_id": 42,
  "status": "HELD",
  "expires_at": "2026-08-08T13:30:00.000Z"
}
```

### Error responses

  -------------------------------------------------------------------------
  Status                  `error`                   When
  ----------------------- ------------------------- -----------------------
  `400`                   `INVALID_SHOWTIME_ID`     `showtime_id` missing
                                                    or not a positive
                                                    integer.

  `400`                   `INVALID_SEAT_ID`         `seat_id` missing or
                                                    not a positive integer.

  `409`                   `SEAT_UNAVAILABLE`        Seat is currently HELD
                                                    by someone else (or
                                                    already BOOKED).

  `500`                   `INTERNAL_SERVER_ERROR`   Unexpected failure
                                                    (e.g. DB outage).
  -------------------------------------------------------------------------

### Example

``` bash
curl -X POST http://localhost:8080/api/holds \
  -H "Content-Type: application/json" \
  -d '{"showtime_id": 1, "seat_id": 1}'
```

### Concurrency contract (Scenario A)

-   One
    `UPDATE … WHERE status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= NOW()) RETURNING …`
    call is the only path that can move a seat into `HELD`.
-   PostgreSQL serializes the row lock per `(showtime_id, seat_id)`, so
    exactly one of N concurrent requests returns a row; the others see
    zero rows and the service surfaces `409 SEAT_UNAVAILABLE`.
-   An expired hold (`hold_expires_at <= NOW()`) is reclaimable without
    a sweeper, but `HOLD_TTL_SECONDS` defaults to 120.

### Reproducing Scenario A with k6

A reproducible concurrency test lives at `tests/load/scenario-a.js`. It
fires 100 simultaneous `POST /api/holds` against the same
`(showtime_id=1, seat_id=1)` and enforces the contract via k6
thresholds.

``` bash
# 1. Reset the target seat
bash tests/load/reset_seat.sh 1 1

# 2. Install k6 (once)
brew install k6

# 3. Run the race
k6 run tests/load/scenario-a.js
```

Expected summary:

``` text
✓ successful_holds..............: 1
✓ rejected_holds................: 99
✓ unexpected_responses..........: 0
```

DB verification (zero overselling):

``` bash
docker compose exec postgres psql -U cinemaseat -d cinemaseat -c \
  "SELECT status, COUNT(*) FROM show_seats WHERE showtime_id=1 AND seat_id=1 GROUP BY status;"
#  status   | count
# ----------+-------
#  HELD     |     1
```

## Hold Expiration

Holds expire in two complementary ways. **The atomic UPDATE in
`POST /api/holds` is the source of truth** --- if the background sweeper
is down, expired holds are still reclaimable on the next hold attempt.
The sweeper just keeps the seat map fresh.

### 1. On-demand (atomic UPDATE)

``` sql
UPDATE show_seats
   SET status = 'HELD',
       hold_token = $1,
       hold_expires_at = NOW() + ($2 * INTERVAL '1 second')
 WHERE showtime_id = $3
   AND seat_id = $4
   AND (
     status = 'AVAILABLE'
     OR (status = 'HELD' AND hold_expires_at <= NOW())
   )
RETURNING …;
```

If the row is already `HELD` and `hold_expires_at` has passed, the same
statement reclaims it. No prior cleanup required.

### 2. Background sweeper (`expire-holds.job.js`)

A second `UPDATE` runs every `HOLD_CLEANUP_INTERVAL_MS` ms (default
`5000`) and flips stale `HELD` rows back to `AVAILABLE`:

``` sql
UPDATE show_seats
   SET status = 'AVAILABLE',
       hold_token = NULL,
       hold_expires_at = NULL
 WHERE status = 'HELD' AND hold_expires_at <= NOW();
```

Started automatically by `startJobs()` after `app.listen` (see
`backend/src/app.js`).

### Reproducing the expiration flow

``` bash
# 1. Run the backend with a short TTL
docker compose down backend
HOLD_TTL_SECONDS=5 docker compose up -d backend

# 2. Hold a seat
bash tests/load/reset_seat.sh 1 1
curl -X POST http://localhost:8080/api/holds \
  -H "Content-Type: application/json" \
  -d '{"showtime_id": 1, "seat_id": 1}'
# -> 201 { "status": "HELD", "expires_at": "...+5s" }

# 3. Wait past the TTL — the sweeper logs: "Expired N seat hold(s)"
sleep 8
curl http://localhost:8080/api/showtimes/1/seats | jq '.seats[] | select(.label=="A1")'
# -> { "status": "AVAILABLE", "hold_expires_at": null }
```

### Configuration

  -------------------------------------------------------------------------------
  Env var                                           Default Effect
  ---------------------------- ---------------------------- ---------------------
  `HOLD_TTL_SECONDS`                                  `120` Lifetime of a fresh
                                                            hold before it
                                                            becomes reclaimable.

  `HOLD_CLEANUP_INTERVAL_MS`                         `5000` How often the sweeper
                                                            runs (housekeeping
                                                            only --- not
                                                            correctness).
  -------------------------------------------------------------------------------

## API --- Create Booking

A booking **consumes** one or more hold tokens and produces a `PENDING`
booking. The seat status is **not** changed here --- it stays `HELD`
until a successful payment callback transitions it to `BOOKED`. This
prevents an unpaid booking from permanently locking a seat.

### Request

``` http
POST /api/bookings
Content-Type: application/json

{
  "name": "Amit",
  "phone": "01XXXXXXXXX",
  "showtime_id": 1,
  "hold_ids": [
    "11111111-2222-3333-4444-555555555555"
  ]
}
```

### Success response --- `201 Created`

``` json
{
  "booking_id": 1,
  "booking_ref": "BK-1786181460775-8KKFCC",
  "showtime_id": 1,
  "status": "PENDING",
  "total_amount": 450,
  "seats": [
    {
      "show_seat_id": 241,
      "seat_id": 1,
      "label": "A1"
    }
  ]
}
```

### Error responses

  -------------------------------------------------------------------------------
  Status                  `error`                   When
  ----------------------- ------------------------- -----------------------------
  `400`                   `INVALID_USER`            `name` or `phone` missing.

  `400`                   `INVALID_SHOWTIME_ID`     `showtime_id` is not a
                                                    positive integer.

  `400`                   `INVALID_HOLDS`           `hold_ids` is missing or
                                                    empty.

  `409`                   `INVALID_HOLD`            One or more hold tokens do
                                                    not exist, are not `HELD`, or
                                                    have already been consumed by
                                                    a previous booking.

  `409`                   `HOLD_EXPIRED`            One or more hold tokens exist
                                                    but
                                                    `hold_expires_at <= NOW()`.

  `500`                   `INTERNAL_SERVER_ERROR`   Transaction rolled back
                                                    unexpectedly (e.g. DB
                                                    outage).
  -------------------------------------------------------------------------------

### Transactional contract

The booking is created inside a single PostgreSQL transaction:

``` text
BEGIN
  ├── INSERT user (name, phone)
  ├── SELECT … FOR UPDATE the held seats matching hold_token = ANY($)
  │     AND NOT EXISTS (booking_seats row for that show_seat_id)
  ├── validate every seat is HELD and not expired
  ├── INSERT bookings (status='PENDING', total_amount = seats × 450)
  └── INSERT booking_seats for each seat
COMMIT
```

If any step fails, the whole transaction is rolled back. You never end
up with a `bookings` row and no `booking_seats`.

### Duplicate-hold guard

The `NOT EXISTS … FROM booking_seats` subquery in the locked SELECT is
the key. Once a hold has been attached to a `booking_seats` row, the
same hold token cannot be used to create a second booking --- the row is
filtered out, the result length doesn't match `holdIds.length`, and the
service returns `INVALID_HOLD`.

### Design rule --- seat stays HELD

This is the most important behavioural contract of Phase 6:

``` text
HELD ─── POST /api/bookings ───▶ HELD  (a PENDING booking is attached)
HELD ─── POST /api/payments + gateway callback SUCCEEDED ───▶ BOOKED
HELD ─── hold_expires_at <= NOW() ───▶ AVAILABLE  (atomic reclaim or sweeper)
```

A user can therefore walk away from a `PENDING` booking. The seat stays
`HELD` for the lifetime of the hold (default 120s), and then either the
sweeper or the next `POST /api/holds` reclaims it. The booking row
remains `PENDING` and is later transitioned to `CONFIRMED` / `CANCELLED`
by the payment callback.

### Reproducing the hold → booking flow

``` bash
# 1. Reset the seat and create a hold
bash tests/load/reset_seat.sh 1 1
HOLD=$(curl -s -X POST http://localhost:8080/api/holds \
  -H "Content-Type: application/json" \
  -d '{"showtime_id": 1, "seat_id": 1}')
HOLD_ID=$(echo "$HOLD" | jq -r .hold_id)

# 2. Create a booking from the hold
curl -s -X POST http://localhost:8080/api/bookings \
  -H "Content-Type: application/json" \
  -d "{
    \"name\": \"Amit\",
    \"phone\": \"01XXXXXXXXX\",
    \"showtime_id\": 1,
    \"hold_ids\": [\"$HOLD_ID\"]
  }"
# -> 201 { "booking_id": 1, "booking_ref": "BK-...", "status": "PENDING", "total_amount": 450, "seats": [...] }

# 3. Verify the seat is still HELD (design rule)
curl -s http://localhost:8080/api/showtimes/1/seats | jq '.seats[] | select(.label=="A1")'
# -> { "status": "HELD", "hold_expires_at": "...+120s" }

# 4. Try to reuse the same hold_id — must fail
curl -s -X POST http://localhost:8080/api/bookings \
  -H "Content-Type: application/json" \
  -d "{ \"name\": \"X\", \"phone\": \"01X\", \"showtime_id\": 1, \"hold_ids\": [\"$HOLD_ID\"] }"
# -> 409 INVALID_HOLD
```

## API --- Initiate Payment (Phase 7)

Once a booking is `PENDING`, the client kicks off the asynchronous
payment flow against the gateway.

``` http
POST /api/payments
Content-Type: application/json

{ "booking_id": 5 }
```

Response (always `202 Accepted` --- the gateway verdict arrives later on
the callback endpoint):

``` json
{
  "payment_id": "3",
  "booking_id": "5",
  "status": "PENDING",
  "gateway_status": 202
}
```

### Error codes

  -----------------------------------------------------------------------------
                          HTTP `error`                    When
  ---------------------------- -------------------------- ---------------------
                         `400` `INVALID_BOOKING_ID`       `booking_id` missing
                                                          or not a positive
                                                          integer.

                         `404` `BOOKING_NOT_FOUND`        No booking row
                                                          matches `booking_id`.

                         `409` `INVALID_BOOKING_STATUS`   Booking is not in
                                                          `PENDING` (already
                                                          paid/cancelled).
  -----------------------------------------------------------------------------

Internally, this endpoint:

1.  Loads the booking by numeric id and verifies `status = PENDING`.
2.  Generates a gateway-side identifier `pay_<uuid>` and inserts a local
    `payments` row in `PENDING`.
3.  `POST`s `{ payment_id, booking_ref, callback_url, amount }` to the
    gateway. The gateway answers `202 PENDING` immediately --- we return
    without waiting for the verdict.
4.  If the gateway transport itself fails (timeout / network), the local
    payment stays `PENDING`; the booking is **not** marked failed,
    because no definitive answer has been received.

### Reproducing it

``` bash
# 1. Reset the seat and create a hold
bash tests/load/reset_seat.sh 1 1

# 2. Hold + book
curl -X POST http://localhost:8080/api/holds \
  -H "Content-Type: application/json" \
  -d '{"showtime_id":1,"seat_id":1}'

curl -X POST http://localhost:8080/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"hold_ids":["..."],"showtime_id":1,"name":"You","phone":"+15550100"}'

# -> 201 { "booking_id": 5, "status": "PENDING", ... }

# 3. Initiate payment
curl -X POST http://localhost:8080/api/payments \
  -H "Content-Type: application/json" \
  -d '{"booking_id": 5}'

# -> 202 { "payment_id": "3", "booking_id": "5", "status": "PENDING", "gateway_status": 202 }

# 4. Verify a payment row exists
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "SELECT id, booking_id, payment_id, status, amount FROM payments;"
```

The seat remains `HELD` after this step --- only the callback
transitions it to `BOOKED`.

## API --- Payment Callback (Phase 8)

The gateway posts the final payment verdict here asynchronously. The
same callback may be delivered more than once, so the endpoint must be
idempotent and must always return `200 OK` so the gateway does not
retry.

``` http
POST /api/payments/callback
Content-Type: application/json

{
  "event_id": "evt-ok-1",
  "payment_id": "pay-001",
  "booking_ref": "BK-1786183727406-BHD10E",
  "status": "SUCCEEDED",
  "amount": 450
}
```

Response (always `200`):

``` json
{ "received": true }
```

The body is enriched with outcome flags when something actually happens:

  --------------------------------------------------------------------------
  Body                                   Meaning
  -------------------------------------- -----------------------------------
  `{"received":true,"processed":true}`   Transition applied (`SUCCEEDED` →
                                         `CONFIRMED`+`BOOKED`, `FAILED` →
                                         `CANCELLED`+`AVAILABLE`).

  `{"received":true,"duplicate":true}`   `event_id` was already recorded; no
                                         second processing.

  `{"received":true}`                    Ack-only: missing fields, unknown
                                         `status`, or no matching payment.
  --------------------------------------------------------------------------

Internally:

1.  **Idempotency**: every event is inserted into `payment_events` with
    `ON CONFLICT (event_id) DO NOTHING`.
2.  **Lock**: the matching `payments` row is selected and
    `FOR UPDATE`-locked inside the same transaction.
3.  **Amount check**: if the gateway's `amount` does not match the local
    payment, the transaction is rolled back (`PAYMENT_AMOUNT_MISMATCH`)
    and the endpoint still returns `200`.
4.  **Branch**:
    -   `SUCCEEDED` → `payments.status=SUCCEEDED`,
        `bookings.status=CONFIRMED`, attached `show_seats`:
        `HELD → BOOKED`.
    -   `FAILED` → `payments.status=FAILED`,
        `bookings.status=CANCELLED`, attached `show_seats`:
        `HELD → AVAILABLE`.

### Reproducing it

``` bash
curl -X POST http://localhost:8080/api/payments/callback \
  -H "Content-Type: application/json" \
  -d '{
    "event_id":"evt-ok-1",
    "payment_id":"pay-001",
    "booking_ref":"BK-1786183727406-BHD10E",
    "status":"SUCCEEDED",
    "amount":450
  }'

# -> 200 { "received": true, "processed": true }

# Send the exact same event again:
curl -X POST http://localhost:8080/api/payments/callback \
  -H "Content-Type: application/json" \
  -d '{
    "event_id":"evt-ok-1",
    "payment_id":"pay-001",
    "booking_ref":"BK-1786183727406-BHD10E",
    "status":"SUCCEEDED",
    "amount":450
  }'

# -> 200 { "received": true, "duplicate": true }
```

## Seat Lifecycle

``` text
                  ┌─────────────┐
                  │ AVAILABLE   │
                  └──────┬──────┘
                         │ POST /api/holds
                         ▼
                  ┌─────────────┐
                  │    HELD     │
                  └──┬───────┬──┘
                     │       │
       payment success│       │ hold_expires_at <= NOW()
                     ▼       ▼
              ┌──────────┐  ┌─────────────┐
              │  BOOKED  │  │  AVAILABLE  │
              └──────────┘  └─────────────┘
```

## Development

``` bash
# Logs
docker compose logs -f backend

# Reset a single seat for repeat testing
bash tests/load/reset_seat.sh 1 1

# Stop everything (keep DB volume)
docker compose down

# Nuke and re-initialise the DB
docker compose down -v && docker compose up --build
```
