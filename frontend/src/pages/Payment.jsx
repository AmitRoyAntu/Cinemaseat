import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  initiatePayment,
  getBookingByRef,
} from "../services/api";
import { useBooking } from "../context/BookingContext";

const POLL_INTERVAL_MS = 1500;
const POLL_MAX_ATTEMPTS = 40; // ~60s

export default function Payment() {
  const navigate = useNavigate();
  const { booking, setPayment } = useBooking();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("PENDING");

  useEffect(() => {
    if (!booking) {
      navigate("/");
      return;
    }
    let cancelled = false;
    let attempts = 0;

    async function start() {
      try {
        const bookingId =
          booking.booking_id ?? booking.data?.id ?? booking.id;
        const result = await initiatePayment(bookingId);
        if (cancelled) return;
        setPayment(result);
      } catch (err) {
        if (cancelled) return;
        setError(
          err.response?.data?.message ||
            "Unable to start payment."
        );
      }
    }
    start();

    const ref =
      booking.booking_ref ??
      booking.data?.bookingRef ??
      booking.data?.booking_ref;

    const poll = setInterval(async () => {
      attempts++;
      if (!ref) return;
      try {
        const res = await getBookingByRef(ref);
        const data = res?.data ?? res;
        const nextStatus = data?.status;
        if (!nextStatus) return;
        if (cancelled) return;
        setStatus(nextStatus);
        if (nextStatus === "CONFIRMED") {
          clearInterval(poll);
          navigate("/confirmation");
        } else if (
          nextStatus === "CANCELLED" ||
          nextStatus === "PAYMENT_FAILED"
        ) {
          clearInterval(poll);
          setError("Payment failed. Please try again.");
        }
      } catch {
        /* keep polling on transient errors */
      }
      if (attempts >= POLL_MAX_ATTEMPTS) {
        clearInterval(poll);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="page">
      <h1>Payment</h1>
      <p>Your payment is being processed.</p>
      <p>
        Booking:{" "}
        <strong>
          {booking?.booking_ref ??
            booking?.data?.bookingRef ??
            booking?.data?.booking_ref}
        </strong>
      </p>
      <p>
        Current status: <strong>{status}</strong>
      </p>
      <p>Please wait for confirmation...</p>
      {error && <p className="error">{error}</p>}
    </main>
  );
}