import { readFile } from 'node:fs/promises';

const columns = {
  attendee_name: 'VARCHAR(100) NULL',
  attendee_email: 'VARCHAR(254) NULL',
  checkout_id: 'CHAR(36) NULL, ADD UNIQUE KEY uq_booking_checkout (user_id, event_id, checkout_id)'
};

export async function ensureBookingDetails(database) {
  const existing = new Set((await database.query('SHOW COLUMNS FROM bookings')).map(column => column.Field));
  for (const [name, definition] of Object.entries(columns)) {
    if (existing.has(name)) continue;
    try {
      await database.query('ALTER TABLE bookings ADD COLUMN ' + name + ' ' + definition);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
  await database.query(await readFile(new URL('../../sql/booking-holds.sql', import.meta.url), 'utf8'));
}
