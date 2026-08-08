import {
  createContext,
  useContext,
  useState,
} from "react";

const BookingContext = createContext(null);

export function BookingProvider({ children }) {
  const [showtimeId, setShowtimeId] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [holds, setHolds] = useState([]);
  const [booking, setBooking] = useState(null);
  const [payment, setPayment] = useState(null);
  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
  });

  return (
    <BookingContext.Provider
      value={{
        showtimeId,
        setShowtimeId,
        selectedSeats,
        setSelectedSeats,
        holds,
        setHolds,
        booking,
        setBooking,
        payment,
        setPayment,
        customer,
        setCustomer,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  return useContext(BookingContext);
}
