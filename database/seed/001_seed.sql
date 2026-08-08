BEGIN;
-- ============================================
-- MOVIES
-- ============================================
INSERT INTO movies (
    title,
    description,
    duration_min,
    language,
    poster_url
)
VALUES
(
    'Spider-Man: Brand New Day',
    'A new Spider-Man adventure.',
    140,
    'English',
    'https://placehold.co/300x450?text=Spider-Man'
),
(
    'Batman',
    'A dark superhero thriller.',
    155,
    'English',
    'https://placehold.co/300x450?text=Batman'
),
(
    'Interstellar',
    'A journey beyond the stars.',
    169,
    'English',
    'https://placehold.co/300x450?text=Interstellar'
);
-- ============================================
-- THEATRE
-- ============================================
INSERT INTO theatres (
    name,
    location
)
VALUES (
    'CinemaSeat Theatre',
    'CUET Campus'
);
-- ============================================
-- SCREEN
-- ============================================
INSERT INTO screens (
    theatre_id,
    name
)
VALUES (
    1,
    'Screen 1'
);
-- ============================================
-- SEATS
--
-- 6 rows × 10 seats
-- A1 ... F10
-- ============================================
INSERT INTO seats (
    screen_id,
    row_label,
    seat_number,
    seat_type
)
SELECT
    1,
    row_label,
    seat_number,
    'REGULAR'
FROM
    unnest(
        ARRAY['A', 'B', 'C', 'D', 'E', 'F']
    ) AS row_label
CROSS JOIN
    generate_series(1, 10) AS seat_number;
-- ============================================
-- SHOWTIMES
-- ============================================
INSERT INTO showtimes (
    movie_id,
    screen_id,
    starts_at,
    ends_at
)
VALUES
(
    1,
    1,
    '2026-08-08 20:00:00+06',
    '2026-08-08 22:20:00+06'
),
(
    1,
    1,
    '2026-08-08 23:00:00+06',
    '2026-08-09 01:20:00+06'
),
(
    2,
    1,
    '2026-08-08 17:00:00+06',
    '2026-08-08 19:35:00+06'
),
(
    3,
    1,
    '2026-08-09 14:00:00+06',
    '2026-08-09 16:49:00+06'
);
-- ============================================
-- SHOW SEATS
--
-- Every showtime gets every physical seat.
-- ============================================
INSERT INTO show_seats (
    showtime_id,
    seat_id,
    status
)
SELECT
    showtimes.id,
    seats.id,
    'AVAILABLE'
FROM showtimes
CROSS JOIN seats
WHERE seats.screen_id = showtimes.screen_id;
COMMIT;
