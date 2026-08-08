# ChatGPT Plan Review — Cinemaseat

**Source:** https://chatgpt.com/share/6a76eb0b-07f4-83ee-be1c-cfe54f8949a0
**Reviewed:** August 8, 2026
**Verdict:** ✅ Solid, With 3 Risks

---

## Plan Summary (as of review)

The plan covers the Cinemaseat problem statement end-to-end with the following structure:

- **Required milestones:** System Design → Implementation → DevOps Pipeline → Prove It
- **Required scenarios:** Scenario A (concurrent oversell test) and Scenario B (payment webhook test)
- **Bonus:** Scenario C

### Completed so far (per plan)
- ✅ Architecture
- ✅ Database design
- ✅ Project skeleton
- ✅ Docker skeleton
- ✅ PostgreSQL schema
- ✅ Seed data
- 🔄 Seat Map API — in progress

### Critical path (in order)
1. Atomic seat hold + concurrency proof (Phase 4)
2. Booking / payment flow
3. k6 Scenario A test (Phase 4.1)
4. k6 Scenario B test

### Parallel work that can start NOW
- Frontend (browse → seat select → hold → pay → confirm)
- Unit/integration tests
- k6 test scaffolding
- CI/CD pipeline
- Docker hardening (healthchecks, restart policies, prod Dockerfiles, Nginx)
- Documentation (README.md, DECISIONS.md)

### Atomic seat hold — the core primitive
- Single `UPDATE` with `WHERE status='available' OR (status='held' AND hold_expires_at < NOW())` plus `RETURNING`.
- No `SELECT → check → UPDATE` pattern.
- Uses `crypto.randomUUID()` (no `uuid` package needed).

---

## ✅ What's Right

1. **Critical path ordering is correct** — Atomic hold → concurrency proof → booking/payment. Matches judging criteria (Scenario A oversell + Scenario B webhook).
2. **Parallelization is sound** — Frontend, k6, CI/CD, Docker hardening, and docs are genuinely independent right now.
3. **Atomic UPDATE pattern is correct** — `RETURNING` + conditional `WHERE` gives PostgreSQL row-level locking for free.
4. **Skip `uuid` package** — `crypto.randomUUID()` is sufficient; one less dependency.
5. **Frontend can mock the API** — Good call to not block backend on it.
6. **DECISIONS.md alignment** — Current repo already locks in Decisions 1–3 (modular monolith, atomic PostgreSQL holds, async webhook payment).

---

## ⚠️ Risks Flagged

### Risk 1 — Screen validation deferred (correctness footgun)
The plan says *"don't change it yet if your current database already guarantees `show_seats` was generated correctly."*

**Problem:** If a `show_seats` row is ever inserted manually (testing, migration, seed tweak), holds can leak across screens. The atomic guarantee is weakened by an unchecked join.

**Fix:** Add the screen JOIN to the atomic UPDATE now:
```sql
JOIN seats s ON s.id = show_seats.seat_id
JOIN showtimes st ON st.id = show_seats.showtime_id
WHERE show_seats.showtime_id = $1
  AND s.screen_id = st.screen_id
  AND (show_seats.status = 'available'
       OR (show_seats.status = 'held' AND show_seats.hold_expires_at < NOW()))
```

This is ~5 lines and removes a class of bugs the judges could trip on.

### Risk 2 — k6 must hit real PostgreSQL
The "100 concurrent requests" property only holds if PostgreSQL serializes them.

**Requirements:**
- `docker-compose.yml` must bring up real `postgres` (not SQLite/in-memory).
- Reset seat state before each k6 run (TRUNCATE or set all to `available`), otherwise leftover holds skew results.
- Run against a fresh seat to start clean.

### Risk 3 — Payment webhook idempotency is mentioned but not designed
Decision 3 says "async via webhook callback" but the plan doesn't define duplicate-handling. Judges **will** fire the webhook twice.

**Need one of:**
- `payments` table with unique constraint on `(gateway_payment_id, event_type)`, OR
- Idempotency key check before booking confirmation.

Without this, Scenario B will fail with double-bookings on retry.

---

## 📋 Suggested Adjustments (deferred — do NOT implement now)

- **Move screen validation INTO the atomic UPDATE now** (Risk 1) — but per user request, deferring.
- **Add idempotency design to DECISIONS.md as Decision 4** before writing the payment controller.
- **Pin k6 test to reset state** before each run.
- **Track parallel work in a checklist** to avoid doing all the frontend before proving the hold works.

---

## 🎯 Immediate Next Action (from plan)

**Phase 4.1 — k6 Scenario A Test**

To execute:
1. Tighten hold query with screen JOIN in `backend/src/repositories/seat.repository.js`.
2. Add `tests/k6/scenario-a.js` targeting `POST /api/holds` with 100 VUs for the same seat.
3. Run against `docker compose up backend postgres`; confirm exactly 1 success + 99 failures.

---

## Decision Log

| Date       | Decision                                       | Status      |
|------------|------------------------------------------------|-------------|
| 2026-08-08 | Captured plan review for later improvement    | ✅ Saved    |
| TBD        | Add screen JOIN to atomic hold query           | ⏸ Deferred |
| TBD        | Design payment webhook idempotency (Decision 4)| ⏸ Deferred |
| TBD        | Implement k6 Scenario A test                  | ⏸ Deferred |
| TBD        | Implement k6 Scenario B test                  | ⏸ Deferred |
