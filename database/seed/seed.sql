-- Seed data for CinemaSeat

INSERT INTO movies (id, title, genre, duration_minutes, rating, description)
VALUES ('m_spiderman', 'Spider-Man: Brand New Day', 'Action / Sci-Fi', 148, 'PG-13', 'Midnight premiere.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO showtimes (id, movie_id, start_time, display_time, price)
VALUES ('st_800', 'm_spiderman', '2026-08-08 20:00:00+00', '8:00 PM Midnight Premiere', 450.00)
ON CONFLICT (id) DO NOTHING;
