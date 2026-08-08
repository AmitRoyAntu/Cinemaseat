import { seatRepository } from '../repositories/seat.repository.js';

export function startHoldExpiryJob(intervalMs = 3000) {
  const timer = setInterval(() => {
    try {
      const cleaned = seatRepository.cleanupExpired();
      if (cleaned > 0) {
        console.log(`[Hold Expiry Job] Released ${cleaned} expired seat hold(s)`);
      }
    } catch (e) {
      console.error('[Hold Expiry Job] Error during cleanup:', e);
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
