import React from 'react';
import { CheckCircle2, Ticket, QrCode, Film, Calendar, MapPin, ArrowLeft } from 'lucide-react';

export default function BookingConfirmation({ booking, onReset }) {
  if (!booking) return null;

  return (
    <div className="max-w-2xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl text-white">
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-3 border border-emerald-500/40">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-white">Ticket Confirmed!</h2>
        <p className="text-xs text-slate-400 mt-1">
          Your seat has been reserved and locked in PostgreSQL database without double-booking.
        </p>
      </div>

      {/* Ticket Card Layout */}
      <div className="bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-700/80 rounded-2xl overflow-hidden shadow-xl mb-6 relative">
        <div className="bg-red-600 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-white" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">CinemaSeat Official Pass</span>
          </div>
          <span className="text-xs font-mono font-bold bg-black/30 px-2 py-0.5 rounded text-white">
            {booking.bookingRef}
          </span>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
          <div className="sm:col-span-2 space-y-3">
            <div>
              <span className="text-[10px] text-slate-500 uppercase font-semibold">Movie Title</span>
              <h3 className="text-lg font-bold text-white">{booking.movieTitle || 'Spider-Man: Brand New Day'}</h3>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px]">Showtime</span>
                <span className="text-slate-200 font-medium">{booking.displayTime}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Cinema</span>
                <span className="text-slate-200 font-medium">CUET Grand Hall</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center gap-4">
              <div>
                <span className="text-slate-500 block text-[10px]">Seat Number</span>
                <span className="text-2xl font-black text-amber-400 font-mono">{booking.seatId}</span>
              </div>
              <div className="pl-4 border-l border-slate-800">
                <span className="text-slate-500 block text-[10px]">Status</span>
                <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 uppercase">
                  {booking.status}
                </span>
              </div>
            </div>
          </div>

          {/* QR Code graphic */}
          <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl text-slate-950">
            <QrCode className="w-24 h-24 text-slate-900" />
            <span className="text-[9px] font-mono text-slate-600 font-bold mt-1 tracking-tighter">
              {booking.bookingRef}
            </span>
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <button
          onClick={onReset}
          className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Book Another Seat</span>
        </button>
      </div>
    </div>
  );
}
