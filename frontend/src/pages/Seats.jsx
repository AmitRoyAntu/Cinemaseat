import { useEffect, useState } from "react";
import {
  useNavigate,
  useParams,
} from "react-router-dom";
import SeatMap from "../components/SeatMap";
import {
  getSeats,
  createHold,
} from "../services/api";
import { useBooking } from "../context/BookingContext";

export default function Seats() {
  const { showtimeId } = useParams();
  const navigate = useNavigate();
  const {
    selectedSeats,
    setSelectedSeats,
    setShowtimeId,
    setHolds,
  } = useBooking();

  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    setShowtimeId(Number(showtimeId));
    loadSeats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showtimeId]);

  async function loadSeats() {
    try {
      const data = await getSeats(showtimeId);
      setSeats(data.seats || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(seat) {
    setSelectedSeats((current) => {
      const key = (s) => s.id ?? s.seatId;
      const seatKey = key(seat);
      const exists = current.some((s) => key(s) === seatKey);
      if (exists) {
        return current.filter((s) => key(s) !== seatKey);
      }
      return [...current, seat];
    });
  }

  async function handleContinue() {
    if (selectedSeats.length === 0 || holding) return;
    setHolding(true);
    try {
      const createdHolds = [];
      for (const seat of selectedSeats) {
        const hold = await createHold(
          Number(showtimeId),
          seat.seatId ?? seat.label
        );
        createdHolds.push(hold);
      }
      setHolds(createdHolds);
      navigate("/checkout");
    } catch (error) {
      alert(
        error.response?.data?.message ||
          "Unable to hold seat."
      );
      await loadSeats();
    } finally {
      setHolding(false);
    }
  }

  if (loading) {
    return (
      <main className="page">
        <p>Loading seats...</p>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Select Seats</h1>
      <SeatMap
        seats={seats}
        selectedSeats={selectedSeats}
        onSelect={handleSelect}
      />
      <p>Selected: {selectedSeats.length}</p>
      <button
        className="btn"
        disabled={selectedSeats.length === 0 || holding}
        onClick={handleContinue}
      >
        {holding ? "Holding..." : "Hold & Continue"}
      </button>
    </main>
  );
}