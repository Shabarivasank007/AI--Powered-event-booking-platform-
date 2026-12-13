export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

function validateTickets(tickets) {
  if (!Number.isSafeInteger(tickets) || tickets < 1) throw problem(400, 'Choose a positive whole number of tickets.');
}

function validateCheckoutId(id) {
  if (typeof id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    throw problem(400, 'Checkout ID is invalid.');
  }
}

function requireBookable(event) {
  if (!event || event.status !== 'published') throw problem(404, 'Event not found.');
  if (new Date(event.starts_at) <= new Date()) throw problem(409, 'This event has already started.');
}

async function availableSeats(query, eventId, capacity) {
  const [row] = await query(
    'SELECT COALESCE(SUM(tickets), 0) AS reserved FROM booking_holds WHERE event_id = ? AND expires_at > UTC_TIMESTAMP()',
    [eventId]
  );
  return capacity - Number(row.reserved);
}

async function activeHold(query, eventId, user) {
  const [hold] = await query(
    'SELECT checkout_id, tickets, price_cents, expires_at FROM booking_holds WHERE event_id = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP()',
    [eventId, user]
  );
  return hold;
}

export async function holdSeats(database, user, eventId, tickets, checkoutId) {
  validateTickets(tickets);
  validateCheckoutId(checkoutId);
  return database.transaction(async query => {
    const [event] = await query('SELECT * FROM events WHERE id = ? FOR UPDATE', [eventId]);
    requireBookable(event);
    let hold = await activeHold(query, eventId, user);
    if (hold && (hold.checkout_id !== checkoutId || hold.tickets !== tickets)) {
      throw problem(409, 'You already have seats held for this event. Finish that checkout or wait for the hold to expire.');
    }
    if (!hold) {
      const [used] = await query('SELECT id FROM bookings WHERE user_id = ? AND event_id = ? AND checkout_id = ?', [user, eventId, checkoutId]);
      if (used) throw problem(409, 'This checkout has already been used. Start a new checkout.');
      if (tickets > await availableSeats(query, eventId, event.seats_available)) {
        throw problem(409, 'Not enough seats are available. Other attendees may be checking out.');
      }
      await query('DELETE FROM booking_holds WHERE event_id = ? AND expires_at <= UTC_TIMESTAMP()', [eventId]);
      await query(`
        INSERT INTO booking_holds (event_id, user_id, checkout_id, tickets, price_cents, expires_at)
        VALUES (?, ?, ?, ?, ?, LEAST(UTC_TIMESTAMP() + INTERVAL 2 MINUTE, ?))
      `, [eventId, user, checkoutId, tickets, event.price_cents, event.starts_at]);
      hold = await activeHold(query, eventId, user);
      if (!hold) throw problem(409, 'This event has already started.');
    }
    return { checkoutId, expiresAt: hold.expires_at, totalCents: tickets * hold.price_cents };
  });
}

export async function releaseHold(database, user, eventId, checkoutId) {
  validateCheckoutId(checkoutId);
  await database.transaction(async query => {
    await query('SELECT id FROM events WHERE id = ? FOR UPDATE', [eventId]);
    await query('DELETE FROM booking_holds WHERE event_id = ? AND user_id = ? AND checkout_id = ?', [eventId, user, checkoutId]);
  });
}

export async function book(database, user, eventId, tickets, details = {}) {
  validateTickets(tickets);
  const { attendeeName, attendeeEmail, checkoutId } = details;
  const name = typeof attendeeName === 'string' ? attendeeName.trim() : '';
  const email = typeof attendeeEmail === 'string' ? attendeeEmail.trim() : '';
  if ((attendeeName !== undefined || attendeeEmail !== undefined || checkoutId !== undefined)
      && (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw problem(400, 'Enter your full name and a valid email address.');
  }
  if (checkoutId !== undefined) validateCheckoutId(checkoutId);
  return database.transaction(async (query) => {
    const [event] = await query('SELECT * FROM events WHERE id = ? FOR UPDATE', [eventId]);
    if (checkoutId && event) {
      const [existing] = await query(
        'SELECT id, tickets, total_cents, status, attendee_name, attendee_email FROM bookings WHERE user_id = ? AND event_id = ? AND checkout_id = ?',
        [user, eventId, checkoutId]
      );
      if (existing) {
        if (existing.status !== 'confirmed' || existing.tickets !== tickets
            || existing.attendee_name !== name || existing.attendee_email !== email) {
          throw problem(409, 'This checkout has already been used.');
        }
        return { id: existing.id, tickets, totalCents: Number(existing.total_cents), status: existing.status };
      }
    }
    requireBookable(event);
    const hold = checkoutId && await activeHold(query, eventId, user);
    if (checkoutId && (!hold || hold.checkout_id !== checkoutId || hold.tickets !== tickets)) {
      throw problem(409, 'Your seat hold has expired or changed. Start a new checkout.');
    }
    const available = hold ? event.seats_available : await availableSeats(query, eventId, event.seats_available);
    if (tickets > available) throw problem(409, 'Not enough seats are available.');
    const totalCents = tickets * (hold ? hold.price_cents : event.price_cents);
    await query('UPDATE events SET seats_available = seats_available - ? WHERE id = ?', [tickets, eventId]);
    const result = await query(
      'INSERT INTO bookings (user_id, event_id, tickets, total_cents, attendee_name, attendee_email, checkout_id, booked_at) VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
      [user, eventId, tickets, totalCents, name || null, email || null, checkoutId ?? null]
    );
    if (hold) await query('DELETE FROM booking_holds WHERE event_id = ? AND user_id = ? AND checkout_id = ?', [eventId, user, checkoutId]);
    return { id: result.insertId, tickets, totalCents, status: 'confirmed' };
  });
}

export async function cancel(database, user, id) {
  return database.transaction(async (query) => {
    const [booking] = await query('SELECT * FROM bookings WHERE id = ? AND user_id = ? FOR UPDATE', [id, user]);
    if (!booking) throw problem(404, 'Booking not found.');
    const [event] = await query('SELECT starts_at FROM events WHERE id = ? FOR UPDATE', [booking.event_id]);
    if (booking.status !== 'confirmed' || new Date(event.starts_at) <= new Date()) {
      throw problem(409, 'This booking can no longer be cancelled.');
    }
    await query("UPDATE bookings SET status = 'cancelled' WHERE id = ?", [id]);
    await query('UPDATE events SET seats_available = seats_available + ? WHERE id = ?', [booking.tickets, booking.event_id]);
    return { status: 'cancelled' };
  });
}
