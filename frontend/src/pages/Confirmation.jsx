import { Link } from "react-router-dom";
import { useBooking } from "../context/BookingContext";

export default function Confirmation() {
  const { booking } = useBooking();
  const ref =
    booking?.booking_ref ??
    booking?.data?.bookingRef ??
    booking?.data?.booking_ref;

  return (
    <main className="page">
      <h1>Booking Confirmed</h1>
      <p>
        Booking Reference: <strong>{ref}</strong>
      </p>
      <p>Your seats have been booked successfully.</p>
      <Link to="/" className="btn">
        Back to Home
      </Link>
    </main>
  );
}