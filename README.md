# CinemaSeat

A highly scalable movie ticket booking system designed for concurrency and zero seat overselling.

## System Architecture

- **Modular Monolith**: Node.js + Express backend
- **Frontend**: React + Vite
- **Database**: PostgreSQL
- **Reverse Proxy**: Nginx
- **Containerization**: Docker Compose

## Quick Start

```bash
docker compose up --build
```

Then open <http://localhost:8080>.

## API — Seat Map

The seat map endpoint is the read-side of the booking flow: for a given showtime, the server returns the per-showtime status (AVAILABLE / HELD / BOOKED) of every physical seat. This is also the endpoint judges use to verify that the booking flow is concurrency-safe.

### Request

```http
GET /api/showtimes/:showtimeId/seats
```

| Param        | In   | Type    | Required | Notes                          |
| ------------ | ---- | ------- | -------- | ------------------------------ |
| `showtimeId` | path | integer | yes      | Must be a positive integer.    |

### Success response — `200 OK`

```json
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

`showtime_id: 1` returns 60 seats (6 rows × 10 seats, rows A–F).

### Error responses

| Status | `error`                 | When                                                |
| ------ | ----------------------- | --------------------------------------------------- |
| `400`  | `INVALID_SHOWTIME_ID`   | `:showtimeId` is not a positive integer.            |
| `404`  | `SHOWTIME_NOT_FOUND`    | Showtime id does not exist in the database.         |
| `500`  | `INTERNAL_SERVER_ERROR` | Unexpected failure (e.g. DB outage).                |

### Example

```bash
curl http://localhost:8080/api/showtimes/1/seats
curl http://localhost:8080/api/showtimes/999/seats  # -> 404 SHOWTIME_NOT_FOUND
```

## API — Atomic Seat Hold

This is the write-side of the booking flow and the single point that protects the system against double-booking under concurrency. The availability check and the state change happen inside one PostgreSQL `UPDATE` statement, so 100 simultaneous requests against the same `(showtime_id, seat_id)` resolve to exactly one winner.

### Request

```http
POST /api/holds
Content-Type: application/json

{
  "showtime_id": 1,
  "seat_id": 42
}
```

### Success response — `201 Created`

```json
{
  "hold_id": "11111111-2222-3333-4444-555555555555",
  "showtime_id": 1,
  "seat_id": 42,
  "status": "HELD",
  "expires_at": "2026-08-08T13:30:00.000Z"
}
```

### Error responses

| Status | `error`                 | When                                                                  |
| ------ | ----------------------- | --------------------------------------------------------------------- |
| `400`  | `INVALID_SHOWTIME_ID`   | `showtime_id` missing or not a positive integer.                      |
| `400`  | `INVALID_SEAT_ID`       | `seat_id` missing or not a positive integer.                          |
| `409`  | `SEAT_UNAVAILABLE`      | Seat is currently HELD by someone else (or already BOOKED).           |
| `500`  | `INTERNAL_SERVER_ERROR` | Unexpected failure (e.g. DB outage).                                  |

### Example

```bash
curl -X POST http://localhost:8080/api/holds \
  -H "Content-Type: application/json" \
  -d '{"showtime_id": 1, "seat_id": 1}'
```

### Concurrency contract (Scenario A)

- One `UPDATE … WHERE status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= NOW()) RETURNING …` call is the only path that can move a seat into `HELD`.
- PostgreSQL serializes the row lock per `(showtime_id, seat_id)`, so exactly one of N concurrent requests returns a row; the others see zero rows and the service surfaces `409 SEAT_UNAVAILABLE`.
- An expired hold (`hold_expires_at <= NOW()`) is reclaimable without a sweeper, but `HOLD_TTL_SECONDS` defaults to 120.
