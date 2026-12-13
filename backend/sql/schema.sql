CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('attendee', 'organizer', 'admin') NOT NULL DEFAULT 'attendee'
);

CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organizer_id INT UNSIGNED NOT NULL,
  event_code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  venue VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  starts_at DATETIME NOT NULL,
  price_cents INT UNSIGNED NOT NULL,
  seats_available INT UNSIGNED NOT NULL,
  thumbnail VARCHAR(500) NOT NULL DEFAULT '',
  notes TEXT NOT NULL,
  status ENUM('pending', 'changes_requested', 'published', 'archived') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  FOREIGN KEY (organizer_id) REFERENCES users(id),
  INDEX (status, starts_at)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  event_id INT UNSIGNED NOT NULL,
  tickets INT UNSIGNED NOT NULL,
  total_cents BIGINT UNSIGNED NOT NULL,
  attendee_name VARCHAR(100),
  attendee_email VARCHAR(254),
  checkout_id CHAR(36),
  booked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('confirmed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (event_id) REFERENCES events(id),
  UNIQUE KEY uq_booking_checkout (user_id, event_id, checkout_id)
);

CREATE TABLE IF NOT EXISTS questions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  event_id INT UNSIGNED NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  approved_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (event_id) REFERENCES events(id),
  INDEX (event_id, approved_at)
);
