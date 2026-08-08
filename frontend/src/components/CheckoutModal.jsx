import React, { useState } from 'react';
import { X, Phone, Lock, CreditCard, CheckCircle2, AlertTriangle, RefreshCw, Zap } from 'lucide-react';
import { API, url, apiFetch } from '../api/contracts.js';

export default function CheckoutModal({
  activeHold,
  showtime,
  onClose,
  onBookingConfirmed
}) {
  const [step, setStep] = useState('otp'); // 'otp' | 'payment' | 'processing'
  const [phone, setPhone] = useState('01712345678');
  const [otpRef, setOtpRef] = useState('');
  const [otpCode, setOtpCode] = useState('123456');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Payment controls
  const [mockForceHeader, setMockForceHeader] = useState('deterministic');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentResult, setPaymentResult] = useState(null);
  const [bookingRef, setBookingRef] = useState('');

  // Step 1: Send OTP
  const handleSendOtp = async () => {
    setOtpLoading(true);
    setOtpError('');
    try {
      const res = await apiFetch(API.otpSend, {
        method: 'POST',
        body: { phone, ref: `ref_${Date.now()}` },
      });
      const data = await res.json();
      if (res.ok) {
        setOtpSent(true);
        setOtpRef(data.ref);
        if (data.codeHint) {
          setOtpCode(data.codeHint);
        }
      } else {
        setOtpError(data.error || 'Failed to send OTP');
      }
    } catch (err) {
      setOtpError('Error connecting to OTP gateway');
    } finally {
      setOtpLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async () => {
    setOtpLoading(true);
    setOtpError('');
    try {
      const res = await apiFetch(API.otpVerify, {
        method: 'POST',
        body: { ref: otpRef || `ref_${Date.now()}`, code: otpCode },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOtpVerified(true);
        // Create initial booking
        const bookingRes = await apiFetch(API.bookingCreate, {
          method: 'POST',
          body: {
            showtime_id: activeHold.showtimeId,
            seat_id: activeHold.seatId,
            hold_token: activeHold.holdToken,
            phone,
          },
        });
        const bookingData = await bookingRes.json();
        if (bookingRes.ok && (bookingData.data || bookingData.booking_ref || bookingData.bookingRef)) {
          const ref = bookingData.booking_ref || bookingData.bookingRef || bookingData.data?.bookingRef || bookingData.data?.booking_ref;
          setBookingRef(ref);
          setStep('payment');
        } else {
          setOtpError(bookingData.error || 'Failed to create booking');
        }
      } else {
        setOtpError(data.message || 'Invalid OTP code');
      }
    } catch (err) {
      setOtpError('Error verifying OTP');
    } finally {
      setOtpLoading(false);
    }
  };

  // Step 3: Initiate Charge
  const handlePay = async () => {
    setIsProcessingPayment(true);
    setStep('processing');

    const headers = { 'Content-Type': 'application/json' };
    if (mockForceHeader === 'deterministic') {
      headers['X-Mock-Mode'] = 'deterministic';
    } else if (mockForceHeader === 'fail') {
      headers['X-Mock-Force'] = 'fail';
    } else if (mockForceHeader === 'duplicate') {
      headers['X-Mock-Force'] = 'duplicate';
    } else if (mockForceHeader === 'race') {
      headers['X-Mock-Force'] = 'race';
    }

    try {
      const chargeRes = await apiFetch(API.paymentCharge, {
        method: 'POST',
        headers,
        body: {
          booking_ref: bookingRef,
          amount: 450,
          currency: 'BDT',
        },
      });

      const chargeData = await chargeRes.json();
      setPaymentResult(chargeData);

      // Poll for asynchronous gateway callback status update
      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        try {
          const checkRes = await apiFetch(API.bookingStatus(bookingRef));
          const checkData = await checkRes.json();
          if (checkData.data && checkData.data.status === 'CONFIRMED') {
            clearInterval(pollInterval);
            setIsProcessingPayment(false);
            onBookingConfirmed(checkData.data);
          } else if (checkData.data && checkData.data.status === 'PAYMENT_FAILED') {
            clearInterval(pollInterval);
            setIsProcessingPayment(false);
            setOtpError('Payment failed or was declined by gateway.');
            setStep('payment');
          } else if (attempts >= 10) {
            // Fallback timeout check
            clearInterval(pollInterval);
            setIsProcessingPayment(false);
            if (checkData.data) {
              onBookingConfirmed(checkData.data);
            }
          }
        } catch (e) {
          if (attempts >= 10) clearInterval(pollInterval);
        }
      }, 1500);

    } catch (err) {
      setIsProcessingPayment(false);
      setOtpError('Payment error occurred.');
      setStep('payment');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-white">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <span>Checkout — Seat {activeHold.seatId}</span>
          </h2>
          <p className="text-xs text-slate-400">
            Showtime: {showtime?.displayTime} | Amount: BDT 450
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 mb-6">
          <div className={`flex-1 h-1.5 rounded-full ${step === 'otp' ? 'bg-red-500' : 'bg-emerald-500'}`}></div>
          <div className={`flex-1 h-1.5 rounded-full ${step === 'payment' ? 'bg-red-500' : step === 'processing' ? 'bg-amber-500' : 'bg-slate-800'}`}></div>
        </div>

        {/* OTP STEP */}
        {step === 'otp' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Phone Number (for OTP verification)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={otpSent}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            {!otpSent ? (
              <button
                onClick={handleSendOtp}
                disabled={otpLoading}
                className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-md transition-all cursor-pointer flex justify-center items-center gap-2"
              >
                {otpLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Send OTP via Gateway'}
              </button>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <p className="text-xs text-emerald-400 font-medium">
                  ✓ OTP code sent! (Use code <strong className="underline">{otpCode}</strong>)
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Enter 6-Digit Verification Code
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
                    <input
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm font-mono tracking-widest text-white focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                <button
                  onClick={handleVerifyOtp}
                  disabled={otpLoading}
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-md transition-all cursor-pointer flex justify-center items-center gap-2"
                >
                  {otpLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Verify & Proceed to Payment'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* PAYMENT STEP */}
        {step === 'payment' && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Booking Reference:</span>
                <span className="font-mono text-white font-bold">{bookingRef}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Seat:</span>
                <span className="text-amber-400 font-bold">{activeHold.seatId}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-yellow-400" />
                Select Gateway Simulation Mode (Control Headers)
              </label>
              <select
                value={mockForceHeader}
                onChange={(e) => setMockForceHeader(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
              >
                <option value="deterministic">X-Mock-Mode: deterministic (2s delay, 100% success)</option>
                <option value="fail">X-Mock-Force: fail (Guaranteed failure)</option>
                <option value="duplicate">X-Mock-Force: duplicate (Duplicate callback test)</option>
                <option value="race">X-Mock-Force: race (Callback arrives before charge response)</option>
              </select>
            </div>

            <button
              onClick={handlePay}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-lg shadow-red-600/30 transition-all cursor-pointer flex justify-center items-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              <span>Pay BDT 450 & Confirm Seat</span>
            </button>
          </div>
        )}

        {/* PROCESSING STEP */}
        {step === 'processing' && (
          <div className="py-8 text-center space-y-4">
            <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <div>
              <h3 className="font-bold text-base text-white">Communicating with Gateway...</h3>
              <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1">
                Your <code className="text-amber-400">/charge</code> request returned 202 Accepted. Awaiting asynchronous webhook callback...
              </p>
            </div>
          </div>
        )}

        {otpError && (
          <div className="mt-4 p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span>{otpError}</span>
          </div>
        )}
      </div>
    </div>
  );
}
