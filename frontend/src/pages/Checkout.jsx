import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  createBooking,
  sendOtp,
  verifyOtp,
} from "../services/api";
import { useBooking } from "../context/BookingContext";

export default function Checkout() {
  const navigate = useNavigate();
  const {
    showtimeId,
    holds,
    customer,
    setCustomer,
    setBooking,
  } = useBooking();

  const [step, setStep] = useState("info"); // info -> otp
  const [otpCode, setOtpCode] = useState("");
  const [otpRef, setOtpRef] = useState("");
  const [otpHint, setOtpHint] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await createBooking({
        name: customer.name,
        phone: customer.phone,
        showtime_id: showtimeId,
        hold_ids: holds.map((hold) => hold.hold_id ?? hold.holdToken),
      });
      setBooking(result);
      // Move to OTP step and auto-send the code
      const ref = `otp_${Date.now()}`;
      setOtpRef(ref);
      const otpRes = await sendOtp(customer.phone, ref);
      if (otpRes?.codeHint) setOtpHint(otpRes.codeHint);
      setOtpSent(true);
      setStep("otp");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to create booking."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await verifyOtp(otpRef, otpCode);
      navigate("/payment");
    } catch (err) {
      setError(
        err.response?.data?.message || "Invalid OTP code."
      );
    } finally {
      setBusy(false);
    }
  }

  if (step === "otp") {
    return (
      <main className="page">
        <h1>Verify OTP</h1>
        <p>
          We sent a 6-digit code to <strong>{customer.phone}</strong>.
        </p>
        {otpHint && (
          <p className="hint">(Demo hint: {otpHint})</p>
        )}
        <form onSubmit={handleVerifyOtp} className="form">
          <input
            placeholder="6-digit OTP"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            required
          />
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Verifying..." : "Verify & Continue to Payment"}
          </button>
          {error && <p className="error">{error}</p>}
        </form>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Checkout</h1>
      <p>You are holding {holds.length} seat(s).</p>
      <form onSubmit={handleSubmit} className="form">
        <input
          placeholder="Name"
          value={customer.name}
          onChange={(e) =>
            setCustomer({ ...customer, name: e.target.value })
          }
          required
        />
        <input
          placeholder="Phone"
          value={customer.phone}
          onChange={(e) =>
            setCustomer({ ...customer, phone: e.target.value })
          }
          required
        />
        <button type="submit" className="btn" disabled={busy}>
          {busy
            ? otpSent ? "Sending OTP..." : "Creating booking..."
            : "Continue to OTP"}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}