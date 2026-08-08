import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";
import { BookingProvider } from "./context/BookingContext";
import Home from "./pages/Home";
import Showtimes from "./pages/Showtimes";
import Seats from "./pages/Seats";
import Checkout from "./pages/Checkout";
import Payment from "./pages/Payment";
import Confirmation from "./pages/Confirmation";

function App() {
  return (
    <BrowserRouter>
      <BookingProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/showtimes" element={<Showtimes />} />
          <Route
            path="/seats/:showtimeId"
            element={<Seats />}
          />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/payment" element={<Payment />} />
          <Route
            path="/confirmation"
            element={<Confirmation />}
          />
        </Routes>
      </BookingProvider>
    </BrowserRouter>
  );
}

export default App;
