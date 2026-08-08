import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the repositories before importing the service.
vi.mock('../../src/repositories/seat.repository.js', () => ({
  default: {
    findSeatsByShowtime: vi.fn(),
  },
  findSeatsByShowtime: vi.fn(),
}));
vi.mock('../../src/repositories/showtime.repository.js', () => ({
  findShowtimeById: vi.fn(),
}));

import { getSeatMap } from '../../src/services/seat.service.js';
import * as seatRepo from '../../src/repositories/seat.repository.js';
import * as showtimeRepo from '../../src/repositories/showtime.repository.js';

describe('seat.service.getSeatMap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns mapped seat objects for a valid showtime', async () => {
    showtimeRepo.findShowtimeById.mockResolvedValue({ id: 1 });
    seatRepo.findSeatsByShowtime.mockResolvedValue([
      {
        show_seat_id: 10,
        seat_id: 5,
        row_label: 'A',
        seat_number: 1,
        seat_type: 'REGULAR',
        status: 'AVAILABLE',
        hold_expires_at: null,
      },
      {
        show_seat_id: 11,
        seat_id: 6,
        row_label: 'A',
        seat_number: 2,
        seat_type: 'REGULAR',
        status: 'HELD',
        hold_expires_at: new Date('2026-08-08T13:30:00.000Z'),
      },
    ]);

    const result = await getSeatMap(1);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      id: 5,
      show_seat_id: 10,
      label: 'A1',
      type: 'REGULAR',
      status: 'AVAILABLE',
      hold_expires_at: null,
    });
    expect(result[1].label).toBe('A2');
    expect(result[1].status).toBe('HELD');
    expect(result[1].hold_expires_at).toBeInstanceOf(Date);
  });

  it('throws SHOWTIME_NOT_FOUND when the showtime does not exist', async () => {
    showtimeRepo.findShowtimeById.mockResolvedValue(null);

    await expect(getSeatMap(999)).rejects.toMatchObject({
      code: 'SHOWTIME_NOT_FOUND',
    });
  });

  it('nulls hold_expires_at for non-HELD seats', async () => {
    showtimeRepo.findShowtimeById.mockResolvedValue({ id: 1 });
    seatRepo.findSeatsByShowtime.mockResolvedValue([
      {
        show_seat_id: 10,
        seat_id: 5,
        row_label: 'A',
        seat_number: 1,
        seat_type: 'REGULAR',
        status: 'BOOKED',
        hold_expires_at: new Date(),
      },
    ]);

    const [seat] = await getSeatMap(1);
    expect(seat.status).toBe('BOOKED');
    expect(seat.hold_expires_at).toBeNull();
  });
});

// Note: seat.service.js exports a `seatService.holdSeat` function, but it is
// not wired into any route in the current app (the live hold flow goes
// through `hold.service.js` → `hold.repository.js`). Tests for that path
// live in `tests/api/hold.routes.test.js` and `tests/e2e/scenario-a.test.js`.
