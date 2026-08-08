-- ============================================
-- CinemaSeat Initial Database Schema
-- ============================================
BEGIN;
-- ============================================
-- USERS
-- ============================================
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- ============================================
-- MOVIES
-- ============================================
CREATE TABLE movies (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    duration_min INTEGER,
    language VARCHAR(50),
    poster_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- ============================================
-- THEATRES
-- ============================================
CREATE TABLE theatres (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    location VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- ============================================
-- SCREENS
-- ============================================
CREATE TABLE screens (
    id BIGSERIAL PRIMARY KEY,
    theatre_id BIGINT NOT NULL REFERENCES theatres(id),
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (theatre_id, name)
);
-- ============================================
-- SEATS
-- ============================================
CREATE TABLE seats (
    id BIGSERIAL PRIMARY KEY,
    screen_id BIGINT NOT NULL REFERENCES screens(id),
    row_label VARCHAR(5) NOT NULL,
    seat_number INTEGER NOT NULL,
    seat_type VARCHAR(30) NOT NULL DEFAULT 'REGULAR',
    UNIQUE (screen_id, row_label, seat_number)
);
-- ============================================
-- SHOWTIMES
-- ============================================
CREATE TABLE showtimes (
    id BIGSERIAL PRIMARY KEY,
    movie_id BIGINT NOT NULL REFERENCES movies(id),
    screen_id BIGINT NOT NULL REFERENCES screens(id),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ends_at > starts_at)
);
-- ============================================
-- SHOW SEATS
--
-- One row represents one physical seat
-- for one particular showtime.
--
-- THIS IS THE CRITICAL BOOKING TABLE.
-- ============================================
CREATE TABLE show_seats (
    id BIGSERIAL PRIMARY KEY,
    showtime_id BIGINT NOT NULL
        REFERENCES showtimes(id)
        ON DELETE CASCADE,
    seat_id BIGINT NOT NULL
        REFERENCES seats(id)
        ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    hold_token UUID,
    hold_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_show_seat_status
        CHECK (status IN ('AVAILABLE', 'HELD', 'BOOKED')),
    CONSTRAINT unique_showtime_seat
        UNIQUE (showtime_id, seat_id)
);
-- ============================================
-- BOOKINGS
-- ============================================
CREATE TABLE bookings (
    id BIGSERIAL PRIMARY KEY,
    booking_ref VARCHAR(50) NOT NULL UNIQUE,
    user_id BIGINT REFERENCES users(id),
    showtime_id BIGINT NOT NULL REFERENCES showtimes(id),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    total_amount NUMERIC(10, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_booking_status
        CHECK (
            status IN (
                'PENDING',
                'CONFIRMED',
                'CANCELLED',
                'EXPIRED'
            )
        ),
    CONSTRAINT booking_amount_non_negative
        CHECK (total_amount >= 0)
);
-- ============================================
-- BOOKING SEATS
-- ============================================
CREATE TABLE booking_seats (
    id BIGSERIAL PRIMARY KEY,
    booking_id BIGINT NOT NULL
        REFERENCES bookings(id)
        ON DELETE CASCADE,
    show_seat_id BIGINT NOT NULL
        REFERENCES show_seats(id),
    price NUMERIC(10, 2) NOT NULL,
    UNIQUE (booking_id, show_seat_id),
    CHECK (price >= 0)
);
-- ============================================
-- PAYMENTS
-- ============================================
CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    booking_id BIGINT NOT NULL
        REFERENCES bookings(id),
    payment_id VARCHAR(100) UNIQUE,
    amount NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'BDT',
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_payment_status
        CHECK (
            status IN (
                'PENDING',
                'SUCCEEDED',
                'FAILED',
                'REFUNDED'
            )
        ),
    CHECK (amount >= 0)
);
-- ============================================
-- PAYMENT EVENTS
--
-- Used for idempotent callback processing.
-- event_id MUST be unique.
-- ============================================
CREATE TABLE payment_events (
    id BIGSERIAL PRIMARY KEY,
    event_id VARCHAR(100) NOT NULL UNIQUE,
    payment_id VARCHAR(100),
    booking_ref VARCHAR(100),
    status VARCHAR(30),
    amount NUMERIC(10, 2),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX idx_showtimes_movie
    ON showtimes(movie_id);
CREATE INDEX idx_showtimes_screen
    ON showtimes(screen_id);
CREATE INDEX idx_show_seats_showtime
    ON show_seats(showtime_id);
CREATE INDEX idx_show_seats_status
    ON show_seats(showtime_id, status);
CREATE INDEX idx_bookings_user
    ON bookings(user_id);
CREATE INDEX idx_bookings_showtime
    ON bookings(showtime_id);
CREATE INDEX idx_booking_seats_booking
    ON booking_seats(booking_id);
CREATE INDEX idx_payment_events_payment
    ON payment_events(payment_id);
COMMIT;
