-- Register organizer@example.test as an organizer through the app first.
-- Run this file only in the demo database.

INSERT INTO events (organizer_id, event_code, name, venue, category, starts_at, price_cents, seats_available, notes, status)
SELECT id, 'DEMO-JAZZ', 'Friday Jazz Session', 'Indiranagar Social Hall', 'Music',
  UTC_TIMESTAMP() + INTERVAL 7 DAY, 70000, 12,
  'Doors open 30 minutes before the show. Entry is through the main entrance.', 'published'
FROM users WHERE email = 'organizer@example.test' AND role = 'organizer'
  AND NOT EXISTS (SELECT 1 FROM events WHERE event_code = 'DEMO-JAZZ');

INSERT INTO events (organizer_id, event_code, name, venue, category, starts_at, price_cents, seats_available, notes, status)
SELECT id, 'DEMO-DESIGN', 'Design After Hours', 'Cubbon Park Studio', 'Workshop',
  UTC_TIMESTAMP() + INTERVAL 9 DAY, 125000, 16,
  'Bring a laptop. Check in at the front desk 15 minutes early.', 'pending'
FROM users WHERE email = 'organizer@example.test' AND role = 'organizer'
  AND NOT EXISTS (SELECT 1 FROM events WHERE event_code = 'DEMO-DESIGN');
