import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

export async function getMovies() {
  const response = await api.get("/movies");
  return response.data;
}

export async function getShowtimesForMovie(movieId) {
  const response = await api.get(
    `/movies/${movieId}/showtimes`
  );
  return response.data;
}

export async function getSeats(showtimeId) {
  const response = await api.get(
    `/showtimes/${showtimeId}/seats`
  );
  return response.data;
}

export async function createHold(showtimeId, seatId) {
  const response = await api.post("/holds", {
    showtime_id: showtimeId,
    seat_id: seatId,
  });
  return response.data;
}

export async function createBooking(data) {
  const response = await api.post("/bookings", data);
  return response.data;
}

export async function initiatePayment(bookingId) {
  const response = await api.post("/payments", {
    booking_id: bookingId,
  });
  return response.data;
}

export async function sendOtp(phone, ref) {
  const response = await api.post("/otp/send", {
    phone,
    ref,
  });
  return response.data;
}

export async function verifyOtp(ref, code) {
  const response = await api.post("/otp/verify", {
    ref,
    code,
  });
  return response.data;
}

export async function getBookingByRef(bookingRef) {
  const response = await api.get(`/bookings/${bookingRef}`);
  return response.data;
}

export async function getBooking(bookingId) {
  const response = await api.get(`/bookings/${bookingId}`);
  return response.data;
}

export default api;
