CREATE TABLE IF NOT EXISTS booking_holds (
  event_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  checkout_id CHAR(36) NOT NULL,
  tickets INT UNSIGNED NOT NULL,
  price_cents INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (event_id, user_id),
  INDEX (event_id, expires_at),
  FOREIGN KEY (event_id) REFERENCES events(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
)
