# CinemaSeat — Architecture Decisions

This document records the main engineering decisions made while building CinemaSeat. Each decision includes the problem, the chosen approach, why it was selected, and the trade-off.

## 1. Modular Monolith Instead of Microservices

### Decision
Use a **Node.js + Express modular monolith** for the backend.

### Alternatives
- Microservices
- Modular monolith

### Choice
**Modular monolith**

### Why
- The system is small enough to run as one backend service.
- It keeps the booking, hold, payment, and seat logic easy to understand.
- It reduces deployment and operational complexity.
- The backend can still be separated into controllers, services, repositories, jobs, and database modules.

### Trade-off
The components are not independently deployable services. However, introducing microservices would add complexity without helping the core concurrency requirement.

---

## 2. PostgreSQL for Seat State and Transactions

### Decision
Use **PostgreSQL** as the primary database and control seat state through SQL transactions.

### Alternatives
- PostgreSQL
- ORM-based persistence
- NoSQL database

### Choice
**PostgreSQL with direct SQL using `pg`**

### Why
The most important operation is atomic seat acquisition. PostgreSQL gives us:
- Row-level locking
- Transactions
- Conditional `UPDATE`
- `RETURNING`
- `SELECT ... FOR UPDATE`

The atomic hold is implemented as a single conditional `UPDATE`, allowing PostgreSQL to decide which concurrent request wins.

### Trade-off
Direct SQL requires more database code than an ORM. In return, we have explicit control over the transaction and locking behavior.

---

## 3. Atomic Seat Hold in the Database

### Decision
The database is the source of truth for seat acquisition. We do not perform a separate application-level availability check before updating the seat.

### Alternatives
- Check availability in application code, then update
- Database transaction with separate `SELECT` and `UPDATE`
- One atomic conditional `UPDATE`

### Choice
**One atomic conditional `UPDATE ... RETURNING`**

### Why
The critical operation is:

```sql
UPDATE show_seats
SET
  status = 'HELD',
  hold_token = $1,
  hold_expires_at = ...
WHERE
  showtime_id = $2
  AND seat_id = $3
  AND (
    status = 'AVAILABLE'
    OR (
      status = 'HELD'
      AND hold_expires_at <= NOW()
    )
  )
RETURNING ...;
```

For concurrent requests targeting the same seat, PostgreSQL serializes the row update. Exactly one request receives the updated row; the others receive no row and return `409 SEAT_UNAVAILABLE`.

### Trade-off
The SQL is more important and more database-specific than a simple application-level check. This is intentional because preventing overselling is the highest-risk requirement.

---

## 4. Expired Holds: Atomic Reclaim + Background Sweeper

### Decision
Use two mechanisms for expired holds:
1. Atomic reclaim during a new hold request.
2. A background sweeper for housekeeping.

### Alternatives
- Only a background sweeper
- Only lazy/atomic expiration
- Atomic expiration + background sweeper

### Choice
**Atomic expiration + background sweeper**

### Why
The atomic `POST /api/holds` operation remains the source of truth:

```sql
status = 'AVAILABLE'
OR (
  status = 'HELD'
  AND hold_expires_at <= NOW()
)
```

Therefore, even if the sweeper is down, an expired seat can still be reclaimed.

The sweeper only keeps the seat map fresh by changing expired `HELD` rows back to `AVAILABLE`.

### Trade-off
There is a small amount of duplicate cleanup logic, but it provides better resilience and keeps stale seats from remaining visible until the next hold attempt.

---

## 5. Keep a Seat `HELD` While Booking Is Pending

### Decision
Creating a booking does **not** immediately change the seat from `HELD` to `BOOKED`.

### Alternatives
- `HELD → BOOKED` when booking is created
- Keep `HELD` until payment succeeds

### Choice
**Keep the seat `HELD` until successful payment**

### Why
A booking can exist in `PENDING` state before payment completes. If we changed the seat to `BOOKED` immediately, an unpaid booking could permanently consume a seat.

The lifecycle is:

```text
AVAILABLE
    ↓
HELD
    ↓
PENDING booking
    ↓
payment succeeds
    ↓
BOOKED
```

If the hold expires before successful payment:

```text
HELD
  ↓
AVAILABLE
```

### Trade-off
A `PENDING` booking can reference a seat that later becomes available after the hold expires. This is intentional: the seat reservation is controlled by the hold lifetime, not by the existence of an unpaid booking.

---

## 6. Booking Creation Uses a PostgreSQL Transaction

### Decision
Creating a booking and attaching its seats happen inside one database transaction.

### Alternatives
- Multiple independent database operations
- Single PostgreSQL transaction

### Choice
**Single PostgreSQL transaction**

### Why
The booking operation performs several related writes:

```text
BEGIN
  ├── create user
  ├── lock and validate held seats
  ├── create booking
  └── create booking_seats
COMMIT
```

If any operation fails, everything is rolled back.

This prevents inconsistent states such as:

```text
booking exists
but
booking_seats does not exist
```

### Trade-off
The transaction holds database locks while the booking is assembled. The transaction is kept small and does not make external gateway calls.

---

## 7. Prevent Reuse of a Hold Token

### Decision
A hold that has already been attached to a booking cannot be used to create another booking.

### Alternatives
- Allow the same hold token to be reused
- Store an explicit consumed flag
- Check whether the `show_seat_id` already exists in `booking_seats`

### Choice
**Use `NOT EXISTS` against `booking_seats` while locking the seat**

### Why
The booking query filters out seats that already have a `booking_seats` record:

```sql
AND NOT EXISTS (
  SELECT 1
  FROM booking_seats
  WHERE booking_seats.show_seat_id = show_seats.id
)
```

This keeps the data model simple and prevents the same hold from producing multiple bookings.

### Trade-off
Hold consumption is inferred from the booking relationship instead of a separate `consumed_at` column. This avoids adding another state field.

---

## 8. Asynchronous Payment Through the Provided Gateway

### Decision
Use the provided gateway for payment instead of implementing our own payment system.

### Alternatives
- Build a local mock payment system
- Integrate the provided gateway

### Choice
**Provided gateway**

### Why
The gateway is part of the problem requirements. It handles asynchronous payment behavior, including the final payment callback.

Our backend therefore:
1. Creates a local `PENDING` payment.
2. Calls the gateway.
3. Receives the gateway's `202 PENDING`.
4. Waits for the callback to determine the final result.

### Trade-off
The application depends on an external service and must handle asynchronous results and gateway failures.

---

## 9. Create the Local Payment Before Calling the Gateway

### Decision
Insert the local payment record before making the `/charge` request.

### Alternatives
- Call gateway first, then create local payment
- Create local payment first, then call gateway

### Choice
**Create local payment first**

### Why
The gateway can send the payment callback before `/charge` returns.

Therefore:

```text
Create local payment
        ↓
Call gateway
        ↓
Gateway callback can safely find the payment
```

The callback can use the booking reference to locate the local payment even if the gateway response has not yet been stored.

### Trade-off
A payment can remain `PENDING` if the gateway transport fails. We deliberately do not mark it failed without a definitive gateway result.

---

## 10. Idempotent Payment Callback

### Decision
Every payment callback is identified by `event_id`, and duplicate events are ignored.

### Alternatives
- Process every callback
- Use `event_id` as an idempotency key

### Choice
**Unique `event_id` + `ON CONFLICT DO NOTHING`**

### Why
The gateway may deliver the same callback more than once.

The first event is processed:

```text
event_id = evt-001
    ↓
insert succeeds
    ↓
process payment
```

A duplicate:

```text
event_id = evt-001
    ↓
already exists
    ↓
do nothing
    ↓
return 200
```

This prevents duplicate state transitions.

### Trade-off
The application needs a small `payment_events` table, but this is much simpler and safer than trying to detect duplicates from payment status alone.

---

## 11. Payment Callback Uses a Transaction

### Decision
Payment, booking, and seat state changes happen in one transaction.

### Alternatives
- Update payment, booking, and seats separately
- Use one transaction

### Choice
**One transaction**

### Why
A successful callback performs:

```text
payment     → SUCCEEDED
booking     → CONFIRMED
seat        → BOOKED
```

A failed callback performs:

```text
payment     → FAILED
booking     → CANCELLED
seat        → AVAILABLE
```

These changes should succeed or fail together.

### Trade-off
The callback transaction locks the relevant rows briefly. This is acceptable because the operation is small and does not make another external API call inside the transaction.

---

## 12. Return `200` From the Payment Callback

### Decision
The callback endpoint acknowledges the gateway with `200 OK`, including duplicate or invalid callback deliveries.

### Alternatives
- Return `500` for processing errors
- Always acknowledge the callback

### Choice
**Always return `200` after receiving the callback**

### Why
The gateway expects a successful acknowledgment. Returning non-200 responses can cause callback retries.

Our application logs the error and keeps the endpoint safe to call again.

### Trade-off
Some failures cannot be communicated to the gateway through HTTP status. They must instead be handled through application logging and state management.

---

## 13. Minimal Frontend

### Decision
Use a minimal React + Vite frontend focused on the booking flow rather than visual complexity.

### Alternatives
- Highly polished UI
- Minimal functional UI

### Choice
**Minimal functional UI**

### Why
The core evaluation focuses on booking correctness, concurrency, deployment, and the required user flow. The frontend mainly needs to provide:

```text
Showtime
  ↓
Seat selection
  ↓
Hold
  ↓
Booking
  ↓
Payment
  ↓
Confirmation
```

### Trade-off
The application will prioritize correctness and implementation quality over visual polish.

---

## 14. Docker Compose for the Complete Stack

### Decision
Run the application as a Docker Compose stack.

### Components

```text
Nginx
  ├── Frontend
  └── Backend
        ├── PostgreSQL
        └── Gateway
```

### Why
A clean clone should be able to start the complete system with:

```bash
docker compose up --build
```

This gives the project a reproducible development and deployment environment.

### Trade-off
Docker Compose is more setup than running Node.js directly, but it makes the multi-component system consistent and easier to reproduce.

---

## 15. Nginx as the Single External Entry Point

### Decision
Expose the frontend and backend through Nginx.

### Choice

```text
http://localhost:8080
        │
        ▼
      Nginx
      ├── /       → Frontend
      └── /api/   → Backend
```

### Why
The browser can use one base URL and does not need to know the internal backend container address.

### Trade-off
Nginx adds another container and configuration file, but it gives us a clean external interface.

---

## 16. k6 for Concurrency Testing

### Decision
Use k6 to reproduce the required concurrency scenario.

### Choice

```text
100 concurrent requests
        ↓
same showtime
same seat
        ↓
1 × 201
99 × 409
0 oversell
```

### Why
The critical requirement is not simply that the API works for one user. It must remain correct when many users attempt the same seat simultaneously.

k6 provides a reproducible way to demonstrate this behavior.

### Trade-off
The load test is an additional tool to install and maintain, but it provides objective evidence for the concurrency requirement.

---

## Summary

The architecture intentionally favors **simple, database-enforced correctness** over unnecessary complexity.

The most important decisions are:

```text
PostgreSQL
    ↓
Atomic seat UPDATE
    ↓
Exactly one concurrent winner
    ↓
HELD
    ↓
PENDING booking
    ↓
Async gateway payment
    ↓
Idempotent callback
    ↓
BOOKED or AVAILABLE
```

The guiding principle is:

> **Keep the implementation simple, but enforce the critical correctness guarantees at the database boundary.**
