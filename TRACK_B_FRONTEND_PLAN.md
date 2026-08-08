# Track B — Frontend Detailed Plan

**Source plan:** https://chatgpt.com/share/6a76eb0b-07f4-83ee-be1c-cfe54f8949a0
**Saved:** August 8, 2026
**Track:** Frontend (parallel track — per the plan, "the biggest opportunity" for parallel work)
**Goal:** Minimal but complete UI covering **browse → seat select → hold → pay → confirm**.
**Per the plan:** *"Visual polish is optional."*

---

## ⚠️ Terminology Note

The plan does **not** use "Track B" as an official label — that label comes from how your team is splitting work. The plan calls this area simply "**Frontend**" and recommends starting it **in parallel with the Atomic Hold work**.

If your team has labeled this slice "Track B", fine — but the official scope is what's below. Other parallel areas (Tests, k6, CI/CD, Docker, Docs) are separate tracks.

---

## Scope (from the plan, verbatim)

> *"The problem only requires a minimal frontend covering browse → seat select → hold → pay → confirm; visual polish is optional."*

So the deliverable is **functional completeness**, not beauty.

---

## Current State in Your Repo

Files already exist (good — you don't need to scaffold):
- `frontend/src/App.jsx` — main shell, state owner, wires the flow
- `frontend/src/components/Header.jsx`
- `frontend/src/components/MovieSelector.jsx`
- `frontend/src/components/SeatMap.jsx`
- `frontend/src/components/CheckoutModal.jsx`
- `frontend/src/components/BookingConfirmation.jsx`
- `frontend/src/components/ConcurrencyTestRunner.jsx`
- `frontend/index.html`
- `frontend/vite.config.js`
- `frontend/package.json` (React 19, Tailwind 4, Vite 6, lucide-react, motion)

Tech stack is locked: **React 19 + Vite 6 + Tailwind CSS 4**. No new dependencies should be needed unless explicitly listed below.

---

## What to Build (the 5 screens)

The plan explicitly calls out 5 stages of the user flow. Each maps to one or more components already in the repo.

### 1. Browse (movies → showtimes)

**Components:** `Header.jsx`, `MovieSelector.jsx`

**State:** `movies`, `selectedMovie`, `showtimes`, `selectedShowtime`

**API contract (already wired in `App.jsx`):**
- `GET /api/movies` → `{ success: true, data: Movie[] }`
- `GET /api/movies/:movieId/showtimes` → `{ success: true, data: Showtime[] }`

**Movie shape (assumed; confirm with backend):**
```json
{
  "id": "mv_001",
  "title": "Spider-Man: Across the Spider-Verse",
  "duration_min": 140,
  "poster_url": "...",
  ...
}
```

**Showtime shape (assumed):**
```json
{
  "id": "st_800",
  "movie_id": "mv_001",
  "screen_id": "sc_1",
  "start_time": "2026-08-10T19:30:00Z",
  "price_cents": 1500,
  ...
}
```

**Done when:** User can see a list of movies, click one, and see its showtimes.

---

### 2. Seat Select (seat map for a showtime)

**Components:** `SeatMap.jsx`

**State:** `seats`, `selectedSeat`

**API contract (already wired):**
- `GET /api/showtimes/:showtimeId/seats` → `{ seats: Seat[] }`
- **Polling:** every 3 seconds (`setInterval(fetchSeatMap, 3000)` in `App.jsx`).

**Seat shape (assumed):**
```json
{
  "id": "seat_A1",
  "row": "A",
  "number": 1,
  "status": "available" | "held" | "booked",
  "price_cents": 1500
}
```

**UX requirements:**
- Color-code by status (green = available, yellow = held, red = booked, blue = selected).
- Disable clicks on non-available seats.
- One selection at a time (single-seat flow — match your backend's single-seat atomic UPDATE).

**Done when:** User can click an available seat and see it highlighted.

---

### 3. Hold (atomic seat reservation)

**Components:** `SeatMap.jsx` (button) + `App.jsx` (`handleHoldSeat`)

**API contract (already wired):**
- `POST /holds` — body: `{ showtime_id, seat_id }`
- Success: `{ success: true, data: { holdToken, expiresAt } }`
- Conflict (409): `{ success: false, error: "..." }`

**⚠️ Mismatch alert — fix in this plan:**
Current `App.jsx` does `fetch('/holds', ...)`. Your backend route per the plan is `/api/holds`. **Verify and align** — pick one prefix (`/api/holds` recommended per plan) and update both the route registration and the frontend URL.

**UX requirements:**
- Button disabled while `isHolding`.
- On 409 → show `holdError` (e.g., "Seat just got taken — pick another").
- On success → open CheckoutModal, store `holdToken` + `expiresAt`.
- Start a visible countdown to `expiresAt` so the user sees time running out.

**Done when:** Clicking "Hold" on an available seat opens checkout with a token; clicking again on the now-held seat shows an error.

---

### 4. Pay (checkout modal)

**Components:** `CheckoutModal.jsx`

**State:** `activeHold` (from `App.jsx`)

**API contract (assumed; will be defined by the Backend payment phase):**
- `POST /api/payments` → triggers payment intent, returns `paymentId`.
- `POST /api/payments/:id/confirm` (or webhook-driven) → confirms.

**While backend payment is not built:**
- Use a **mock "Pay" button** that simulates the gateway success path.
- Or wire to whatever stub the backend provides.

**UX requirements:**
- Show seat label, price, countdown to hold expiry.
- "Pay" button + "Cancel" button (cancel releases the hold).
- On confirm: call `onBookingConfirmed(booking)` → `App.jsx` flips to confirmation screen.

**Done when:** User sees a pay modal, can pay (mock), and gets routed to confirmation.

---

### 5. Confirm (booking confirmation)

**Components:** `BookingConfirmation.jsx`

**State:** `confirmedBooking`

**Shape (assumed):**
```json
{
  "booking_id": "bk_...",
  "seat_label": "A1",
  "showtime": { ... },
  "movie": { ... },
  "total_cents": 1500
}
```

**Done when:** User sees a success screen with booking details and a "Book another" button (`handleReset` already in `App.jsx`).

---

## Bonus: Concurrency Test Runner UI

**Component:** `ConcurrencyTestRunner.jsx` (already exists)

**Purpose:** Lets judges/you trigger the k6 Scenario A test from the browser — useful for the "Prove It" milestone.

**Should:**
- Fire N concurrent `POST /api/holds` for the same seat.
- Report: how many succeeded vs failed.
- Visual indication: "PASS ✅ — 1 success, 99 conflicts" or "FAIL ❌ — oversold!"

**Done when:** Clicking "Run Scenario A" gives a clear pass/fail result on screen.

---

## API Contract Lockdown (do this FIRST in Track B)

Before writing any new frontend code, **pin the API contracts** in a single file so the FE and BE can't drift.

**Recommendation:** Create `frontend/src/api/contracts.js` (or update `PARALLEL_TRACKS.md`) with:

```js
// frontend/src/api/contracts.js
export const API = {
  movies: '/api/movies',
  movieShowtimes: (movieId) => `/api/movies/${movieId}/showtimes`,
  showtimeSeats: (showtimeId) => `/api/showtimes/${showtimeId}/seats`,
  hold: '/api/holds',
  payment: '/api/payments',
  paymentConfirm: (id) => `/api/payments/${id}/confirm`,
};
```

This is the single source of truth both tracks read from.

---

## Step-by-Step Build Order (in Track B)

This order minimizes rework as the backend lands features:

### Phase B1 — Wire browse + seat map (no backend dependency)
1. Confirm `App.jsx` URLs use `/api/*` prefix (fix if not).
2. Add API base URL config (`import.meta.env.VITE_API_URL`, default `''`).
3. Add **mock data fallback** in each fetch — if the network call fails, return mock movies/showtimes/seats so the UI is demoable without the backend running.
4. Verify browse + seat select work against either real backend or mocks.

### Phase B2 — Wire hold (depends on backend Phase 4)
5. Replace mock with real `POST /api/holds` once backend Phase 4 is up.
6. Test single-request hold success (Step 8 of the plan).
7. Test duplicate-request 409 (Step 10 of the plan).
8. Add visible hold-expiry countdown in `CheckoutModal`.

### Phase B3 — Wire payment (depends on backend payment phase)
9. Replace mock pay with real `POST /api/payments` once backend lands it.
10. Handle webhook-driven confirmation (poll `GET /api/bookings/:id` if needed).
11. Wire `BookingConfirmation`.

### Phase B4 — Concurrency test runner UI
12. Wire `ConcurrencyTestRunner.jsx` to fire N parallel `POST /api/holds`.
13. Display pass/fail counts.
14. Add a "Reset seat" helper button for demo runs.

### Phase B5 — Polish (only if time permits)
15. Loading states.
16. Empty/error states.
17. Mobile responsiveness (Tailwind makes this cheap).

---

## Done Definition for Track B

Track B is complete when:

- [ ] A user can browse movies without backend (mocks work).
- [ ] A user can select a seat visually.
- [ ] A user can hold a seat and get a token (real backend).
- [ ] A duplicate hold shows a clear "seat taken" error.
- [ ] A user can pay (mock or real) and see a confirmation screen.
- [ ] `ConcurrencyTestRunner` can demonstrate Scenario A pass/fail in the browser.
- [ ] No new frontend dependency was added without justification.
- [ ] API contracts are documented in one file (no scattered `/api/...` strings).

---

## What's Explicitly Out of Scope (per the plan)

- ❌ Visual polish (animations beyond what `motion` already gives you for free).
- ❌ User authentication UI (the plan doesn't require it; `user_id` is passed in the hold request).
- ❌ Admin panels, theater management UI.
- ❌ Email/SMS notifications.
- ❌ Accessibility audit beyond basic semantic HTML.

---

## Coordination Rules with the Sequential Backend Track

Per the plan: *"Don't have different pieces inventing their own rules."*

Specifically:
- **Hold state transitions** (`available → held → booked`) — backend owns; frontend reads via seat map.
- **Payment state transitions** — backend owns; frontend only calls the API.
- **API contract shapes** — must match `API` object above exactly. If backend changes a shape, frontend breaks.

**Communication protocol:** When backend changes a contract, post one line in `PARALLEL_TRACKS.md` under "API contract changes" so the FE teammate updates their calls.

---

## Risks Specific to Track B (Frontend)

1. **API prefix drift** — `App.jsx` uses `/holds` but plan says `/api/holds`. Fix in Phase B1.
2. **Polling vs. websockets** — 3-second polling works for the demo but is wasteful. Acceptable for a hackathon; don't over-engineer.
3. **Single-seat assumption** — The plan describes one seat per hold. If backend changes to multi-seat holds, frontend must change too. Lock this in `DECISIONS.md`.
4. **Hold expiry UX** — If `expiresAt` passes before user pays, payment will fail. Show countdown prominently; auto-close modal at expiry.

---

## Quick Pickup Checklist (when you return to Track B)

- [ ] Read `REVIEW.md` and `PARALLEL_TRACKS.md` first.
- [ ] Confirm API base URL and `/api` prefix with backend track.
- [ ] Pin all endpoints in `frontend/src/api/contracts.js`.
- [ ] Add mock data fallback so the UI runs without backend.
- [ ] Wire real `POST /api/holds` once backend Phase 4 ships.
- [ ] Demo the full flow: browse → select → hold → pay → confirm.
- [ ] Demo `ConcurrencyTestRunner` showing Scenario A passing.