# Cinemaseat — Parallel Tracks Reference

**Source plan:** https://chatgpt.com/share/6a76eb0b-07f4-83ee-be1c-cfe54f8949a0
**Saved:** August 8, 2026
**Use this when:** picking up work in any track, or onboarding a teammate.

---

## ⚠️ Important Note About Track Labels

The plan does **NOT** use the labels "Track A" or "Track B". Those were my invention in an earlier review — discard them. The plan describes:

- **1 sequential track** (Backend critical path: atomic hold → booking → payment → k6 proofs).
- **7 parallel work areas** (Frontend, Tests, k6 Concurrency, CI/CD, Docker Hardening, Documentation, plus the sequential backend).

The plan's *own recommendation* is to start **two things in parallel right now**:
1. Continue → Atomic Hold + concurrency proof (sequential backend)
2. Start → Frontend implementation

Everything else (tests, k6, CI/CD, Docker, docs) is **also** safe to start now per the plan, but the frontend is called out as the biggest parallel opportunity.

---

## Current Position in the Plan

**Completed:**
- ✅ Architecture
- ✅ Database design
- ✅ Project skeleton
- ✅ Docker skeleton
- ✅ PostgreSQL schema
- ✅ Seed data

**In progress:**
- 🔄 Seat Map API (Phase 3)

**Next on the critical path:**
- Phase 4 — Atomic Seat Hold (`POST /api/holds`)
- Phase 4.1 — k6 Scenario A Test
- Booking / payment flow
- k6 Scenario B Test

---

## The Sequential Backend Track (do NOT parallelize internally)

Per the plan: *"We shouldn't parallelize these too aggressively because they depend on each other."*

Order:
1. **Phase 4 — Atomic Seat Hold** — `POST /api/holds` with atomic UPDATE.
2. **Phase 5 — Booking** (after hold works).
3. **Phase 6 — Payment + webhook** (after booking works).
4. **Phase 4.1 — k6 Scenario A** (100 VUs, same seat, expect 1 success + 99 failures).
5. **Phase 6.x — k6 Scenario B** (duplicate webhook, expect single booking).

### The Core Atomic Primitive (save this — used everywhere)

```sql
UPDATE show_seats
SET status = 'held',
    held_by = $2,
    hold_token = $3,
    hold_expires_at = NOW() + INTERVAL '2 minutes'
WHERE showtime_id = $1
  AND seat_id = $4
  AND (
    status = 'available'
    OR (status = 'held' AND hold_expires_at < NOW())
  )
RETURNING *;
```

**Rules from the plan:**
- No `SELECT → check → UPDATE` pattern.
- Availability check + state change happen in **one** query.
- Use `crypto.randomUUID()` — do **NOT** install the `uuid` package.
- Hold expiry is **2 minutes** by default.
- The cleanup worker is **not required for correctness** — the `hold_expires_at < NOW()` clause handles it.

### Step 10 (your current task)

Per Phase 4, **Step 10 = "Try Holding the Same Seat Again"**.

Run the same `POST /api/holds` request from Step 8 a second time, **without** waiting for expiry.

**Expected:**
- HTTP `409 Conflict`
- Body: `{ "success": false, "error": "seat currently held" }` (wording depends on your controller)

This is the single-request version of Scenario A. If Step 10 returns 200, the WHERE clause is broken.

---

## The 7 Parallel Work Areas

### 🟢 2. Frontend — can start NOW

The biggest parallel opportunity. Build against the API contract shapes already defined.

**Required user flow:** browse → seat select → hold → pay → confirm (visual polish is optional per the plan).

**Existing files in repo:**
- `frontend/src/components/MovieSelector.jsx`
- `frontend/src/components/SeatMap.jsx`
- `frontend/src/components/CheckoutModal.jsx`
- `frontend/src/components/BookingConfirmation.jsx`
- `frontend/src/components/ConcurrencyTestRunner.jsx`
- `frontend/src/components/Header.jsx`

**Can initially mock the API** — wire components against assumed response shapes; switch to real calls when backend is up.

### 🟢 3. Tests — can start NOW

Don't wait until backend is finished.

**Write tests for:**
- Movie listing
- Showtime listing
- Seat map retrieval
- Health endpoint (`backend/tests/health.test.js` already exists)

**Then later add:**
- Hold endpoint tests
- Booking flow tests
- Payment webhook tests

### 🟢 4. k6 Concurrency Test — can start NOW (scaffold)

Plan says: *"So we can create [the k6 file] and keep it ready. We don't have to wait for the rest of the application."*

**Scenario A target (required by judges):**
- Endpoint: `POST /api/holds`
- 100 concurrent VUs
- All targeting the **same seat**
- Expected: exactly 1 success + 99 failures (no overselling)

**Scenario B target (required by judges):**
- Payment webhook fired twice for the same payment
- Expected: only one booking confirmed (idempotency)

**Scaffolding the file is fine now; running it requires the backend up.**

### 🟢 5. CI/CD — can start NOW

Completely independent of booking logic.

**Initial scope:**
- `.github/workflows/ci.yml` running backend tests on PR
- Frontend lint/build check
- Optionally a Docker build step

**Later add:** deployment.

The judging criteria explicitly weight DevOps, so this is not optional polish.

### 🟢 6. Docker Hardening — can start NOW

Current `docker-compose.yml` is a skeleton. Hardening checklist from the plan:

- Healthchecks (per service)
- Service dependencies (`depends_on` with health conditions)
- Environment variables (`.env` handling)
- Restart policies
- Production Dockerfiles (multi-stage)
- Database initialization (migrations + seed)
- Nginx configuration (`nginx/nginx.conf` already exists)

**Caveat:** Don't write the **production** Dockerfile until `docker-compose.yml` has stabilized on the dev side — every backend rebuild will break prod builds otherwise.

### 🟢 7. Documentation — can start NOW

Per the plan: *"Don't leave `README.md` until the last hour."*

**Already in repo:**
- `README.md`
- `DECISIONS.md` (Decisions 1–3 locked in)
- `REVIEW.md` (this plan review with 3 risks)

**Incrementally add to README as tracks ship:**
- One PR = one README update (don't batch).
- API contract section once endpoints are stable.

**DECISIONS.md future entries:**
- Decision 4 — Payment webhook idempotency (TBD, see `REVIEW.md` Risk 3)
- Decision 5 — Screen validation JOIN (TBD, see `REVIEW.md` Risk 1)

---

## The One Rule That Must Stay Sequential

Per the plan: *"But one thing should remain sequential — the core booking state transitions. Don't have different pieces inventing their own rules. We should establish [the hold rules] and [the booking rules]. Then everything else follows."*

**Implication:** Even if multiple teammates are working in parallel, the **hold status transitions** (`available → held → booked` / `held → available` on expiry) and **payment state transitions** must be designed once and not re-invented per track. Lock these in `DECISIONS.md` before anyone builds against them.

---

## Known Risks (from `REVIEW.md`)

1. **Screen validation deferred** — atomic UPDATE doesn't currently JOIN `seats.screen_id = showtimes.screen_id`. Add this when implementing Step 12 of Phase 4.
2. **k6 must hit real PostgreSQL** — `docker-compose.yml` must bring up actual `postgres`. Reset seat state before each run.
3. **Payment webhook idempotency is undesigned** — needs `payments` table unique constraint OR idempotency key check before booking confirmation. Add as `DECISIONS.md` Decision 4 **before** writing the payment controller.

---

## Quick Pickup Checklist

When picking up any parallel track:

- [ ] Read this file and `REVIEW.md` first.
- [ ] Confirm the API contract shapes match what's already wired in `ConcurrencyTestRunner.jsx` (frontend assumption check).
- [ ] If your track touches booking state transitions, **stop and sync** — these are sequential-by-rule.
- [ ] Update `DECISIONS.md` if you lock in a new architectural decision.
- [ ] Update `README.md` with the section your track delivers.
