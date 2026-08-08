SELECT '=== bookings ===' AS section;
SELECT id, booking_ref, status, total_amount FROM bookings ORDER BY id;
SELECT '=== payments ===' AS section;
SELECT id, booking_id, payment_id, status, amount FROM payments ORDER BY id;
SELECT '=== payment_events ===' AS section;
SELECT id, event_id, payment_id, booking_ref, status, amount FROM payment_events ORDER BY id;
SELECT '=== show_seats for bookings 5,6 ===' AS section;
SELECT ss.id, ss.seat_id, ss.status, bs.booking_id FROM show_seats ss JOIN booking_seats bs ON bs.show_seat_id=ss.id WHERE bs.booking_id IN (5,6) ORDER BY ss.seat_id;