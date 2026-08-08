import Seat from "./Seat";

export default function SeatMap({
  seats,
  selectedSeats,
  onSelect,
}) {
  return (
    <div className="seat-map">
      {seats.map((seat) => (
        <Seat
          key={seat.id ?? seat.seatId}
          seat={seat}
          selected={selectedSeats.some(
            (s) => (s.id ?? s.seatId) === (seat.id ?? seat.seatId)
          )}
          onClick={onSelect}
        />
      ))}
    </div>
  );
}
