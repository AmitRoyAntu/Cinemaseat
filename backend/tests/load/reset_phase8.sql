DELETE FROM payment_events;
DELETE FROM booking_seats WHERE booking_id IN (SELECT id FROM bookings);
DELETE FROM payments;
DELETE FROM bookings;
UPDATE show_seats SET status='AVAILABLE', hold_token=NULL, hold_expires_at=NULL WHERE showtime_id=1 AND seat_id IN (1,2,3,4,5);
SELECT id, seat_id, status FROM show_seats WHERE showtime_id=1 AND seat_id IN (1,2,3,4,5) ORDER BY seat_id;