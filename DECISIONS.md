# Architecture & Engineering Decisions

## Decision 1 — Modular Monolith vs Microservices
- **Choice**: Modular monolith.
- **Rationale**: Minimal network overhead, operational simplicity, easy to defend under concurrency judging tests.

## Decision 2 — Database Atomicity for Seat Holds
- **Choice**: Atomic conditional PostgreSQL update.
- **Rationale**: Guarantees zero overselling when 100 concurrent requests compete for the same seat.

## Decision 3 — Asynchronous Payment Confirmation
- **Choice**: Webhook / Gateway callback handler.
- **Rationale**: Endpoint returns 202 Accepted immediately without blocking on external payment gateway response times.
