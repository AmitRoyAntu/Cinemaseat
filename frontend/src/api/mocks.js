// Mock data fallbacks used when the backend is unreachable.
// Lets the UI render end-to-end during development and demos.

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];
const SEATS_PER_ROW = 12;

export const mockMovies = [
  {
    id: 'mv_001',
    title: 'Spider-Man: Brand New Day',
    genre: 'Action / Sci-Fi',
    rating: 'UA',
    durationMinutes: 148,
    posterUrl:
      'https://images.unsplash.com/photo-1635805737707-575885ab0820?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'mv_002',
    title: 'The Quantum Heist',
    genre: 'Thriller',
    rating: 'A',
    durationMinutes: 122,
    posterUrl:
      'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'mv_003',
    title: 'Echoes of Tomorrow',
    genre: 'Drama',
    rating: 'U',
    durationMinutes: 105,
    posterUrl:
      'https://images.unsplash.com/photo-1485095329183-d0797cdc5676?auto=format&fit=crop&w=400&q=80',
  },
];

export const mockShowtimes = [
  { id: 'st_800', movieId: 'mv_001', displayTime: 'Today 8:00 PM', price: 450 },
  { id: 'st_1130', movieId: 'mv_001', displayTime: 'Today 11:30 PM', price: 380 },
  { id: 'st_300', movieId: 'mv_001', displayTime: 'Tomorrow 3:00 PM', price: 320 },
];

export function buildMockSeatMap(showtimeId = 'st_800') {
  // Deterministic but varied: pre-book a few, hold a couple, rest available.
  // Highlights F5 and F12 so the demo's "battleground seats" behave visibly.
  const booked = new Set(['A1', 'A2', 'B7', 'C4', 'D9', 'E3', 'E10']);
  const held = new Set(['F5', 'F8']);

  const seats = [];
  for (const row of ROWS) {
    for (let n = 1; n <= SEATS_PER_ROW; n++) {
      const seatId = `${row}${n}`;
      let status = 'AVAILABLE';
      if (booked.has(seatId)) status = 'BOOKED';
      else if (held.has(seatId)) status = 'HELD';
      seats.push({ seatId, row, status });
    }
  }
  return { showtimeId, seats };
}