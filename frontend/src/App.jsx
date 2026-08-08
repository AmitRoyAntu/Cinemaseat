import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header.jsx';
import MovieSelector from './components/MovieSelector.jsx';
import SeatMap from './components/SeatMap.jsx';
import CheckoutModal from './components/CheckoutModal.jsx';
import BookingConfirmation from './components/BookingConfirmation.jsx';
import ConcurrencyTestRunner from './components/ConcurrencyTestRunner.jsx';
import { API, apiFetch } from './api/contracts.js';

export default function App() {
  const [movies, setMovies] = useState([]);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [selectedShowtime, setSelectedShowtime] = useState(null);

  const [seats, setSeats] = useState([]);
  const [selectedSeat, setSelectedSeat] = useState('F12'); // Default to premiere battleground seat F12

  const [activeHold, setActiveHold] = useState(null);
  const [isHolding, setIsHolding] = useState(false);
  const [holdError, setHoldError] = useState('');

  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showTestRunner, setShowTestRunner] = useState(false);

  // 1. Fetch Movies
  useEffect(() => {
    const fetchMovies = async () => {
      try {
        const res = await apiFetch(API.movies);
        const data = await res.json();
        if (data.data && data.data.length > 0) {
          setMovies(data.data);
          setSelectedMovie(data.data[0]); // Default to first movie
        }
      } catch (err) {
        console.warn('Movies fetch failed:', err.message);
      }
    };
    fetchMovies();
  }, []);

  // 2. Fetch Showtimes when movie changes
  useEffect(() => {
    if (!selectedMovie) return;
    const fetchShowtimes = async () => {
      try {
        const res = await apiFetch(API.movieShowtimes(selectedMovie.id));
        const data = await res.json();
        if (data.data && data.data.length > 0) {
          setShowtimes(data.data);
          setSelectedShowtime(data.data[0]);
        }
      } catch (err) {
        console.warn('Showtimes fetch failed:', err.message);
      }
    };
    fetchShowtimes();
  }, [selectedMovie]);

  // 3. Fetch Seat Map
  const fetchSeatMap = useCallback(async () => {
    if (!selectedShowtime) return;
    try {
      const res = await apiFetch(API.showtimeSeats(selectedShowtime.id));
      const data = await res.json();
      if (data.seats) {
        setSeats(data.seats);
      }
    } catch (err) {
      console.warn('Seat map fetch failed:', err.message);
    }
  }, [selectedShowtime]);

  useEffect(() => {
    fetchSeatMap();
    const interval = setInterval(fetchSeatMap, 3000);
    return () => clearInterval(interval);
  }, [fetchSeatMap]);

  // Handle Seat Hold Request (POST /holds)
  const handleHoldSeat = async () => {
    if (!selectedShowtime || !selectedSeat) return;
    setIsHolding(true);
    setHoldError('');

    try {
      const res = await apiFetch(API.hold, {
        method: 'POST',
        body: {
          showtime_id: selectedShowtime.id,
          seat_id: selectedSeat,
        },
      });

      const data = await res.json();

      if (res.ok && (data.success || data.hold_id || data.holdToken)) {
        setActiveHold({
          showtimeId: selectedShowtime.id,
          seatId: selectedSeat,
          holdToken: data.holdToken || data.hold_id || data.data?.holdToken,
          expiresAt: data.expiresAt || data.expires_at || data.data?.expiresAt
        });
        fetchSeatMap();
        setShowCheckoutModal(true);
      } else {
        setHoldError(data.message || data.error || 'Failed to hold seat. Seat is unavailable.');
      }
    } catch (err) {
      setHoldError('Network error trying to hold seat');
    } finally {
      setIsHolding(false);
    }
  };

  const handleBookingConfirmed = (booking) => {
    setConfirmedBooking(booking);
    setShowCheckoutModal(false);
    setActiveHold(null);
    fetchSeatMap();
  };

  const handleReset = () => {
    setConfirmedBooking(null);
    setActiveHold(null);
    setSelectedSeat('F12');
    fetchSeatMap();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased selection:bg-red-500 selection:text-white">
      <Header
        onOpenTestRunner={() => setShowTestRunner(true)}
        activeHold={activeHold}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {confirmedBooking ? (
          <BookingConfirmation
            booking={confirmedBooking}
            onReset={handleReset}
          />
        ) : (
          <>
            <MovieSelector
              movies={movies}
              selectedMovie={selectedMovie}
              onSelectMovie={(m) => {
                setSelectedMovie(m);
                setActiveHold(null);
              }}
              showtimes={showtimes}
              selectedShowtime={selectedShowtime}
              onSelectShowtime={(st) => {
                setSelectedShowtime(st);
                setActiveHold(null);
              }}
            />

            <SeatMap
              showtime={selectedShowtime}
              seats={seats}
              selectedSeat={selectedSeat}
              onSelectSeat={(seatId) => {
                setSelectedSeat(seatId);
                setHoldError('');
              }}
              onHoldSeat={handleHoldSeat}
              activeHold={activeHold}
              isHolding={isHolding}
              holdError={holdError}
            />
          </>
        )}
      </main>

      {/* Checkout Modal */}
      {showCheckoutModal && activeHold && (
        <CheckoutModal
          activeHold={activeHold}
          showtime={selectedShowtime}
          onClose={() => setShowCheckoutModal(false)}
          onBookingConfirmed={handleBookingConfirmed}
        />
      )}

      {/* Scenario Concurrency Test Suite Modal */}
      {showTestRunner && (
        <ConcurrencyTestRunner
          showtimeId={selectedShowtime ? selectedShowtime.id : 'st_800'}
          onClose={() => setShowTestRunner(false)}
          onRefreshSeatMap={fetchSeatMap}
        />
      )}

      <footer className="border-t border-slate-800 bg-slate-900 py-4 text-center text-xs text-slate-500">
        CinemaSeat Zero-Oversell Ticketing System &bull; IEEE CS CUET Hackathon &bull; Modular Monolith Architecture
      </footer>
    </div>
  );
}
