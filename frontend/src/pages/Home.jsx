import { Link } from "react-router-dom";

export default function Home() {
  return (
    <main className="page">
      <h1>CinemaSeat</h1>
      <p>
        Book your movie seats without worrying about double booking.
      </p>
      <Link to="/showtimes" className="btn">
        Browse Showtimes
      </Link>
    </main>
  );
}