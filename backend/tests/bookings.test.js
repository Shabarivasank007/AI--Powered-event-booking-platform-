import test from 'node:test';
import assert from 'node:assert/strict';
import { book, cancel, holdSeats, releaseHold } from '../src/bookings/service.js';

const checkoutId = 'a14f5c9d-b88d-4da5-9f67-a1a8f09041a2';
const contact = { attendeeName: 'Demo Attendee', attendeeEmail: 'demo@example.test', checkoutId };

function fixture({ seats = 2, reserved = 0, startsAt = Date.now() + 60000, status = 'confirmed',
  eventStatus = 'published', hold, previousBooking } = {}) {
  const event = { status: eventStatus, starts_at: startsAt, seats_available: seats, price_cents: 35000 };
  const booking = { event_id: 8, tickets: 2, status };
  const writes = [];
  return {
    writes,
    database: {
      transaction: work => work(async (sql, params) => {
        if (sql.startsWith('SELECT * FROM events')) return [event];
        if (sql.startsWith('SELECT starts_at')) return [event];
        if (sql.startsWith('SELECT id FROM events')) return [{ id: 8 }];
        if (sql.startsWith('SELECT checkout_id')) {
          assert.deepEqual(params, [8, 12]);
          assert.match(sql, /expires_at > UTC_TIMESTAMP\(\)/);
          return hold ? [hold] : [];
        }
        if (sql.startsWith('SELECT id, tickets')) {
          assert.deepEqual(params, [12, 8, checkoutId]);
          return previousBooking ? [previousBooking] : [];
        }
        if (sql.startsWith('SELECT * FROM bookings')) return params[1] === 12 ? [booking] : [];
        if (sql.startsWith('SELECT COALESCE(SUM(tickets)')) return [{ reserved }];
        writes.push({ sql, params });
        if (sql.startsWith('UPDATE bookings')) booking.status = 'cancelled';
        return { insertId: 24 };
      })
    }
  };
}

test('rejects an over-capacity request without updating inventory or inserting a booking', async () => {
  const { database, writes } = fixture();
  await assert.rejects(book(database, 12, 8, 3), { status: 409 });
  assert.deepEqual(writes, []);
});

test('does not sell seats held by another checkout', async () => {
  const { database, writes } = fixture({ seats: 2, reserved: 2 });
  await assert.rejects(book(database, 12, 8, 1), { status: 409 });
  assert.deepEqual(writes, []);
});

test('accepts the exact remaining capacity and records the price at purchase', async () => {
  const { database, writes } = fixture();
  const details = { attendeeName: ' Demo Attendee ', attendeeEmail: 'demo@example.test' };
  assert.deepEqual(await book(database, 12, 8, 2, details), { id: 24, tickets: 2, totalCents: 70000, status: 'confirmed' });
  assert.deepEqual(writes.map(write => write.params), [[2, 8], [12, 8, 2, 70000, 'Demo Attendee', 'demo@example.test', null]]);
});

test('rejects invalid checkout contact details before changing inventory', async () => {
  const { database, writes } = fixture();
  await assert.rejects(book(database, 12, 8, 1, { attendeeName: 'Demo Attendee', attendeeEmail: 'invalid' }), { status: 400 });
  assert.deepEqual(writes, []);
});

test('rejects invalid quantities and bookings for started events', async () => {
  const { database, writes } = fixture({ startsAt: Date.now() - 1000 });
  for (const quantity of [0, -1, 1.5, '2']) {
    await assert.rejects(book(database, 12, 8, quantity), { status: 400 });
  }
  await assert.rejects(book(database, 12, 8, 1), { status: 409 });
  assert.deepEqual(writes, []);
});

test('only the booking owner can cancel and the seats are returned once', async () => {
  const { database, writes } = fixture();
  await assert.rejects(cancel(database, 13, 24), { status: 404 });
  assert.deepEqual(await cancel(database, 12, 24), { status: 'cancelled' });
  await assert.rejects(cancel(database, 12, 24), { status: 409 });
  assert.deepEqual(writes.map(write => write.params), [[24], [2, 8]]);
});

test('rejects reservations for unpublished events without changing inventory', async () => {
  const { database, writes } = fixture({ eventStatus: 'pending' });
  await assert.rejects(holdSeats(database, 12, 8, 1, checkoutId), { status: 404 });
  assert.deepEqual(writes, []);
});

test('retrying an active reservation preserves its expiry and locked price', async () => {
  const expiry = new Date(Date.now() + 30_000);
  const { database, writes } = fixture({ hold: {
    checkout_id: checkoutId, tickets: 2, price_cents: 25000, expires_at: expiry
  } });
  assert.deepEqual(await holdSeats(database, 12, 8, 2, checkoutId), {
    checkoutId, expiresAt: expiry, totalCents: 50000
  });
  assert.deepEqual(writes, []);
});

test('reserving a different quantity conflicts with an active checkout', async () => {
  const { database, writes } = fixture({ hold: { checkout_id: checkoutId, tickets: 1 } });
  await assert.rejects(holdSeats(database, 12, 8, 2, checkoutId), { status: 409 });
  assert.deepEqual(writes, []);
});

test('confirmation without an active hold leaves booking and inventory unchanged', async () => {
  const { database, writes } = fixture();
  await assert.rejects(book(database, 12, 8, 1, contact), { status: 409 });
  assert.deepEqual(writes, []);
});

test('confirmation uses the held price and removes the hold after saving the booking', async () => {
  const { database, writes } = fixture({ hold: { checkout_id: checkoutId, tickets: 2, price_cents: 25000 } });
  assert.deepEqual(await book(database, 12, 8, 2, contact), {
    id: 24, tickets: 2, totalCents: 50000, status: 'confirmed'
  });
  assert.deepEqual(writes.map(({ params }) => params), [
    [2, 8], [12, 8, 2, 50000, contact.attendeeName, contact.attendeeEmail, checkoutId], [8, 12, checkoutId]
  ]);
});

test('replaying a completed checkout returns the original booking without another write', async () => {
  const { database, writes } = fixture({ seats: 0, previousBooking: {
    id: 24, tickets: 1, total_cents: '25000', status: 'confirmed',
    attendee_name: contact.attendeeName, attendee_email: contact.attendeeEmail
  } });
  assert.deepEqual(await book(database, 12, 8, 1, contact), {
    id: 24, tickets: 1, totalCents: 25000, status: 'confirmed'
  });
  assert.deepEqual(writes, []);
});

test('releasing a hold scopes deletion to the caller, event, and checkout ID', async () => {
  const { database, writes } = fixture();
  await releaseHold(database, 12, 8, checkoutId);
  assert.deepEqual(writes, [{
    sql: 'DELETE FROM booking_holds WHERE event_id = ? AND user_id = ? AND checkout_id = ?',
    params: [8, 12, checkoutId]
  }]);
});
