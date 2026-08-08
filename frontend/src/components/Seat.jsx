export default function Seat({ seat, selected, onClick }) {
  const disabled =
    seat.status === "HELD" || seat.status === "BOOKED";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onClick(seat)}
      className={`seat ${seat.status.toLowerCase()} ${
        selected ? "selected" : ""
      }`}
      title={`Seat ${seat.label || seat.seatId} (${seat.status})`}
    >
      {seat.label || seat.seatId}
    </button>
  );
}
