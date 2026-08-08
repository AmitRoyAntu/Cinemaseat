// Single source of truth for backend API paths.
// Backend routes are mounted under /api/* (and some under "/" for legacy).
// Keep this file aligned with backend/src/app.js and backend/src/routes/*.js.
//
// MOCK MODE: When mock mode is on, every fetch resolves to in-memory mocks
// without ever touching the network. Toggle with VITE_USE_MOCKS in frontend/.env.

import { mockMovies, mockShowtimes, buildMockSeatMap } from './mocks.js';

export const API_BASE = import.meta.env.VITE_API_URL || '';
export const USE_MOCKS =
  import.meta.env.VITE_USE_MOCKS === 'true' || import.meta.env.MODE === 'mock';

export const API = {
  health: '/api/health',
  movies: '/api/movies',
  movieShowtimes: (movieId) => `/api/movies/${movieId}/showtimes`,
  showtimeSeats: (showtimeId) => `/api/showtimes/${showtimeId}/seats`,
  hold: '/api/holds',
  otpSend: '/api/otp/send',
  otpVerify: '/api/otp/verify',
  bookingCreate: '/api/bookings',
  bookingStatus: (bookingRef) => `/api/bookings/${bookingRef}`,
  paymentCharge: '/api/payments/charge',
  paymentCallback: '/api/payments/callback',
};

export const url = (path) => `${API_BASE}${path}`;

// ── Mock fetchers ─────────────────────────────────────────────────────────
// Same response shapes as the backend, so swapping to the real API later
// needs zero component changes.

const jsonResponse = (status, body, delay = 80) =>
  new Promise((resolve) => {
    setTimeout(() => resolve({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }), delay);
  });

// Mutable in-memory state so the demo feels alive (holds persist, seats flip).
const mockState = {
  holds: new Map(),          // seatId -> { holdToken, expiresAt, showtimeId }
  bookings: new Map(),       // bookingRef -> booking
  payments: new Map(),       // paymentId -> payment
  otpStore: new Map(),       // ref -> { phone, code }
  confirmedSeats: new Set(), // seatIds that are now BOOKED
};

const isExpired = (entry) => entry.expiresAt && Date.now() > new Date(entry.expiresAt).getTime();

function seatStatusFor(seatId) {
  if (mockState.confirmedSeats.has(seatId)) return 'BOOKED';
  const hold = mockState.holds.get(seatId);
  if (hold && !isExpired(hold)) return 'HELD';
  return 'AVAILABLE';
}

function buildLiveMockSeatMap(showtimeId) {
  const { seats } = buildMockSeatMap(showtimeId);
  return seats.map((s) => ({ ...s, status: seatStatusFor(s.seatId) }));
}

export async function mockFetch(method, fullUrl, body) {
  // Pull the path off the URL so we can route.
  let path;
  try { path = new URL(fullUrl, 'http://placeholder').pathname; }
  catch { path = fullUrl; }

  // Health
  if (path === '/api/health') {
    return jsonResponse(200, { status: 'ok', mode: 'mock' });
  }

  // Movies
  if (path === '/api/movies' && method === 'GET') {
    return jsonResponse(200, { success: true, data: mockMovies });
  }
  const showtimesMatch = path.match(/^\/api\/movies\/([^/]+)\/showtimes$/);
  if (showtimesMatch && method === 'GET') {
    return jsonResponse(200, { success: true, data: mockShowtimes });
  }

  // Seat map
  const seatsMatch = path.match(/^\/api\/showtimes\/([^/]+)\/seats$/);
  if (seatsMatch && method === 'GET') {
    const seats = buildLiveMockSeatMap(seatsMatch[1]);
    return jsonResponse(200, { success: true, showtimeId: seatsMatch[1], seats });
  }

  // Hold seat
  if (path === '/api/holds' && method === 'POST') {
    const { seat_id } = body || {};
    if (!seat_id) return jsonResponse(400, { success: false, error: 'seat_id required' });

    const status = seatStatusFor(seat_id);
    if (status !== 'AVAILABLE') {
      return jsonResponse(409, {
        success: false,
        error: 'SEAT_NOT_AVAILABLE',
        message: 'Seat hold failed. The seat is currently held or already booked.',
      });
    }

    const holdToken = `ht_mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const expiresAt = new Date(Date.now() + 120_000).toISOString();
    mockState.holds.set(seat_id, { holdToken, expiresAt, showtimeId: body.showtime_id });

    return jsonResponse(201, {
      success: true,
      data: { holdToken, seatId: seat_id, showtimeId: body.showtime_id, expiresAt },
    });
  }

  // OTP
  if (path === '/api/otp/send' && method === 'POST') {
    const code = '123456'; // fixed so demo is reproducible
    const ref = body?.ref || `otp_mock_${Date.now()}`;
    mockState.otpStore.set(ref, { phone: body?.phone, code });
    return jsonResponse(202, { ref, message: 'OTP sent (mock)', codeHint: code });
  }
  if (path === '/api/otp/verify' && method === 'POST') {
    const entry = mockState.otpStore.get(body?.ref);
    const ok = entry && entry.code === body?.code;
    if (!ok) return jsonResponse(400, { success: false, message: 'Invalid OTP' });
    return jsonResponse(200, { success: true, message: 'OTP verified (mock)' });
  }

  // Bookings
  if (path === '/api/bookings' && method === 'POST') {
    const ref = `BK_MOCK_${Date.now()}`;
    const booking = {
      bookingRef: ref,
      showtimeId: body?.showtime_id,
      seatId: body?.seat_id,
      status: 'PENDING',
      amount: 450,
      totalAmount: 450,
    };
    mockState.bookings.set(ref, booking);
    return jsonResponse(201, { success: true, data: booking });
  }
  const bookingMatch = path.match(/^\/api\/bookings\/([^/]+)$/);
  if (bookingMatch && method === 'GET') {
    const booking = mockState.bookings.get(bookingMatch[1]);
    if (!booking) return jsonResponse(404, { success: false, error: 'Not found' });

    // If a payment succeeded, flip booking + seat.
    if (booking.status === 'CONFIRMED' && booking.seatId) {
      mockState.confirmedSeats.add(booking.seatId);
    }
    return jsonResponse(200, { success: true, data: booking });
  }

  // Payments
  if (path === '/api/payments/charge' && method === 'POST') {
    const paymentId = `pay_mock_${Date.now()}`;
    const force = body?._force || 'success';
    mockState.payments.set(paymentId, { bookingRef: body?.booking_ref, status: 'PENDING' });

    // Auto-confirm after 2s to mimic gateway callback.
    setTimeout(() => {
      const booking = mockState.bookings.get(body?.booking_ref);
      if (booking) {
        booking.status = force === 'fail' ? 'CANCELLED' : 'CONFIRMED';
      }
    }, 2000);

    return jsonResponse(202, {
      payment_id: paymentId,
      booking_ref: body?.booking_ref,
      status: 'PENDING',
      message: 'Mock payment initiated',
    });
  }

  // Fallback
  return jsonResponse(404, { success: false, error: `Mock route not found: ${method} ${path}` });
}

// Single fetch helper used by all components. Routes through the mock layer
// when USE_MOCKS is true (or when the network call fails), otherwise hits the
// real backend through the Vite proxy.
export async function apiFetch(path, options = {}) {
  const { method = 'GET', headers = {}, body } = options;
  const fullUrl = url(path);

  if (USE_MOCKS) {
    return mockFetch(method, fullUrl, body ? safeParse(body) : undefined);
  }

  const res = await fetch(fullUrl, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}

function safeParse(raw) {
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; }
  catch { return undefined; }
}