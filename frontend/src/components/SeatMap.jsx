import React, { useState, useEffect } from 'react';
import { Armchair, Lock, CheckCircle2, Clock, ShieldAlert, Sparkles } from 'lucide-react';

export default function SeatMap({
  showtime,
  seats,
  selectedSeat,
  onSelectSeat,
  onHoldSeat,
  activeHold,
  isHolding,
  holdError
}) {
  const [timeLeft, setTimeLeft] = useState(null);

  // Active hold countdown calculation
  useEffect(() => {
    if (!activeHold || !activeHold.expiresAt) {
      setTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(activeHold.expiresAt).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeHold]);

  // Group seats by row
  const rows = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span>2. Live Seat Map</span>
            {showtime && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {showtime.displayTime}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400">
            Real-time atomic status. Click seat F5 or F12 to test high-concurrency seat holds.
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-slate-700 border border-slate-600"></span>
            <span className="text-slate-300">Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-amber-500 border border-amber-400"></span>
            <span className="text-slate-300">Held</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-red-900/80 border border-red-700"></span>
            <span className="text-slate-300">Booked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-emerald-500 border border-emerald-400"></span>
            <span className="text-slate-300">Selected</span>
          </div>
        </div>
      </div>

      {/* Curved Screen Banner */}
      <div className="w-full mb-8 flex flex-col items-center">
        <div className="w-3/4 h-3 bg-gradient-to-r from-red-600 via-amber-400 to-red-600 rounded-t-full opacity-75 shadow-[0_0_20px_rgba(239,68,68,0.5)]"></div>
        <p className="text-[10px] tracking-widest text-slate-500 uppercase mt-1 font-semibold">
          CINEMA SCREEN THIS WAY
        </p>
      </div>

      {/* Seat Layout Grid */}
      <div className="overflow-x-auto pb-4">
        <div className="min-w-[500px] flex flex-col gap-2 items-center">
          {rows.map((row) => {
            const rowSeats = seats.filter((s) => s.row === row);
            return (
              <div key={row} className="flex items-center gap-2">
                <span className="w-5 text-xs font-bold text-slate-500 text-center">{row}</span>
                <div className="flex items-center gap-1.5">
                  {rowSeats.map((seat) => {
                    const isSelected = selectedSeat === seat.seatId;
                    const isHeld = seat.status === 'HELD';
                    const isBooked = seat.status === 'BOOKED';
                    const isMyHold = activeHold && activeHold.seatId === seat.seatId;

                    let bgClass = 'bg-slate-800 text-slate-300 hover:bg-slate-700 border-slate-700';
                    if (isBooked) {
                      bgClass = 'bg-red-950/80 text-red-500/50 border-red-900 cursor-not-allowed opacity-60';
                    } else if (isHeld) {
                      bgClass = isMyHold
                        ? 'bg-amber-500 text-slate-950 font-bold border-amber-300 ring-2 ring-amber-400/50 animate-pulse'
                        : 'bg-amber-500/80 text-slate-950 border-amber-600 cursor-not-allowed';
                    } else if (isSelected) {
                      bgClass = 'bg-emerald-500 text-slate-950 font-bold border-emerald-300 ring-2 ring-emerald-400/50';
                    }

                    return (
                      <button
                        key={seat.seatId}
                        disabled={isBooked || (isHeld && !isMyHold)}
                        onClick={() => onSelectSeat(seat.seatId)}
                        className={`w-9 h-9 rounded-lg text-xs font-mono font-medium transition-all flex items-center justify-center border cursor-pointer ${bgClass}`}
                        title={`Seat ${seat.seatId} (${seat.status})`}
                      >
                        {isBooked ? (
                          <Lock className="w-3.5 h-3.5 opacity-60" />
                        ) : (
                          seat.seatId
                        )}
                      </button>
                    );
                  })}
                </div>
                <span className="w-5 text-xs font-bold text-slate-500 text-center">{row}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Hold Status / Expiration Bar */}
      {activeHold && (
        <div className="mt-4 p-4 rounded-xl bg-amber-950/40 border border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
              <Clock className="w-5 h-5 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-200 flex items-center gap-2">
                Seat {activeHold.seatId} Held Successfully!
                <span className="text-[10px] bg-amber-900/60 text-amber-300 px-2 py-0.5 rounded border border-amber-700 font-mono">
                  Token: {activeHold.holdToken.substring(0, 10)}...
                </span>
              </p>
              <p className="text-xs text-amber-300/80">
                Complete payment before the timer expires to confirm your booking.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-900/90 px-3 py-2 rounded-lg border border-amber-600/40 font-mono text-amber-400 text-sm font-bold self-start sm:self-auto">
            <span>Hold Timer:</span>
            <span className="text-base text-amber-300">{timeLeft !== null ? `${timeLeft}s` : '--'}</span>
          </div>
        </div>
      )}

      {/* Error Message */}
      {holdError && (
        <div className="mt-4 p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>{holdError}</span>
        </div>
      )}

      {/* Action Button */}
      <div className="mt-6 flex justify-end">
        <button
          disabled={!selectedSeat || isHolding || !!activeHold}
          onClick={onHoldSeat}
          className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
        >
          {isHolding ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span>Acquiring Atomic Lock...</span>
            </>
          ) : activeHold ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              <span>Seat {activeHold.seatId} Is Currently Held</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-yellow-300" />
              <span>Hold Seat {selectedSeat || ''} (Atomic Lock)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
