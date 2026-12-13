import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/app.js';
import { createDatabase } from '../src/db/pool.js';
import { ensureBookingDetails } from '../src/db/booking-details.js';

const port = Number(process.env.BOOKING_TEST_MYSQL_PORT);

test('MySQL end to end: review, concurrent bookings, cancellation and organizer replies', { skip: !port }, async t => {
  const database = createDatabase({
    host: '127.0.0.1', port, user: process.env.BOOKING_TEST_MYSQL_USER || 'root', password: process.env.BOOKING_TEST_MYSQL_PASSWORD,
    database: process.env.BOOKING_TEST_MYSQL_DB || 'event_booking_test',
    serverPublicKey: process.env.BOOKING_TEST_MYSQL_PUBLIC_KEY_FILE
      ? await readFile(process.env.BOOKING_TEST_MYSQL_PUBLIC_KEY_FILE, 'utf8')
      : undefined
  });
  t.after(() => database.close());
  const schema = await readFile(new URL('../sql/schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map(sql => sql.trim()).filter(Boolean)) await database.query(statement);
  await ensureBookingDetails(database);
  const server = createApp({
    database, secret: 'temporary-local-test',
    aiUrl: 'http://ai.test',
    aiRequest: async (url, options) => {
      const body = JSON.parse(options.body);
      if (url.endsWith('/filters')) return Response.json({ category: 'Music', from: '2099-01-07', until: '2099-01-08', max_price_cents: 499999 });
      if (url.endsWith('/group')) return Response.json({ groups: [{ question: 'Door time', ids: body.questions.map(q => q.id) }] });
      if (url.endsWith('/draft')) return Response.json({ replies: body.questions.map(q => ({ id: q.id, answer: 'Doors open at 5:30.' })) });
      return Response.json({ answer: 'Doors open at 5:30.', source: 'approved_reply', question_id: body.answers[0].id });
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function request(path, status, { token, body, method = body ? 'POST' : 'GET' } = {}) {
    const response = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body)
    });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  }
  async function account(name, role) {
    const body = { email: name + '@example.test', password: 'demo-test-password' };
    const { user } = await request('/auth/register', 201, { body });
    if (role) await database.query('UPDATE users SET role = ? WHERE id = ?', [role, user.id]);
    return (await request('/auth/login', 200, { body })).token;
  }
  const attendee = await account('attendee');
  const guest = await account('guest');
  const organizer = await account('organizer', 'organizer');
  const otherOrganizer = await account('other-organizer', 'organizer');
  const admin = await account('admin', 'admin');
  const event = await request('/events/submissions', 201, { token: organizer, body: {
    event_code: 'SAMPLE-XYZ', name: 'Event XYZ', venue: 'City Hall', category: 'Music',
    starts_at: new Date(Date.now() + 86400000).toISOString(), price_cents: 75000, seats_available: 1
  } });
  assert.deepEqual(await request('/events', 200, { token: attendee }), []);
  const path = '/events/' + event.id;
  await request(path + '/review', 403, { token: organizer, body: { decision: 'published' } });
  await request(path + '/review', 200, { token: admin, body: { decision: 'published' } });
  assert.equal((await request('/events/search?category=Music', 200, { token: attendee }))[0].id, event.id);
  await request(path + '/bookings', 403, { token: otherOrganizer });
  const checkout = [attendee, guest].map((token, index) => ({
    tickets: 1, attendeeName: 'Demo Attendee ' + index, attendeeEmail: 'contact@example.test', checkoutId: randomUUID()
  }));
  const outcomes = await Promise.all([attendee, guest].map((token, index) => fetch(base + path + '/holds', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(checkout[index])
  })));
  assert.deepEqual(outcomes.map(response => response.status).sort(), [201, 409]);
  const winnerIndex = outcomes.findIndex(response => response.status === 201);
  const winner = [attendee, guest][winnerIndex];
  const firstHold = await outcomes[winnerIndex].json();
  assert.ok(Date.parse(firstHold.expiresAt) > Date.now() + 110000);
  assert.ok(Date.parse(firstHold.expiresAt) <= Date.now() + 120000);
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 0);
  assert.equal(Number((await request('/events/manage', 200, { token: admin }))[0].held_seats), 1);
  await request(path + '/book', 409, { token: attendee, body: { tickets: 1 } });
  await database.query('UPDATE booking_holds SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 SECOND WHERE event_id = ?', [event.id]);
  await request(path + '/book', 409, { token: winner, body: checkout[winnerIndex] });
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 1);
  const released = { tickets: 1, checkoutId: randomUUID() };
  await request(path + '/holds', 201, { token: winner, body: released });
  const holdPath = path + '/holds/' + released.checkoutId;
  await request(holdPath, 204, { token: winner === attendee ? guest : attendee, method: 'DELETE' });
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 0);
  await request(holdPath, 204, { token: winner, method: 'DELETE' });
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 1);
  await request(path + '/holds', 201, { token: winner, body: checkout[winnerIndex] });
  const booking = await request(path + '/book', 201, { token: winner, body: checkout[winnerIndex] });
  assert.equal(booking.totalCents, 75000);
  assert.equal((await request(path + '/book', 201, { token: winner, body: checkout[winnerIndex] })).id, booking.id);
  const savedBookings = await request('/bookings/me', 200, { token: winner });
  assert.equal(savedBookings.length, 1);
  const [saved] = savedBookings;
  assert.equal(saved.id, booking.id);
  assert.equal(saved.status, 'confirmed');
  assert.equal(saved.name, 'Event XYZ');
  assert.deepEqual(await request('/bookings/me', 200, { token: winner === attendee ? guest : attendee }), []);
  assert.equal((await request(path + '/bookings', 200, { token: admin })).length, 1);
  await request(path + '/book', 409, { token: winner, body: { ...checkout[winnerIndex], attendeeName: 'Changed name' } });
  assert.equal(saved.attendee_name, checkout[winnerIndex].attendeeName);
  assert.equal(saved.attendee_email, checkout[winnerIndex].attendeeEmail);
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 0);
  assert.equal((await request('/events', 200, { token: attendee }))[0].booked_attendees, 1);
  await request('/bookings/' + booking.id + '/cancel', 200, { token: winner, method: 'POST' });
  await request('/bookings/' + booking.id + '/cancel', 409, { token: winner, method: 'POST' });
  assert.equal((await request('/events', 200, { token: attendee }))[0].seats_available, 1);
  assert.equal((await request('/events', 200, { token: attendee }))[0].booked_attendees, 0);

  const questions = path + '/questions';
  const first = await request(questions, 201, { token: attendee, body: { question: 'When do doors open?' } });
  await request(questions, 201, { token: guest, body: { question: 'How early can we enter?' } });
  assert.equal((await request(questions + '/group', 200, { token: organizer, method: 'POST' })).groups[0].ids.length, 2);
  const { replies } = await request(questions + '/draft', 200, { token: organizer, body: { reply: 'Doors open at 5:30.' } });
  assert.equal((await request(questions, 200, { token: attendee }))[0].answer, null);
  await request(questions + '/approve', 200, { token: organizer, body: { replies } });
  const personal = await request(questions, 200, { token: attendee });
  assert.equal(personal.length, 1);
  assert.equal(personal[0].id, first.id);
  assert.equal(personal[0].answer, 'Doors open at 5:30.');
  assert.equal((await request(questions + '/faq', 200, { token: guest, body: { question: 'Doors?' } })).source, 'approved_reply');
  await request(questions + '/pending', 404, { token: otherOrganizer });
  await request(questions + '/approve', 409, { token: organizer, body: { replies } });

  const matching = { name: 'Wednesday concert', venue: 'City Hall', category: 'Music',
    starts_at: '2099-01-07T04:00:00.000Z', price_cents: 499999, seats_available: 3 };
  const variants = [
    matching,
    { ...matching, price_cents: 500000 },
    { ...matching, category: 'Sports' },
    { ...matching, starts_at: '2099-01-07T18:30:00.000Z' }
  ];
  const published = [];
  for (const [index, variant] of variants.entries()) {
    published.push(await request('/events', 201, { token: admin, body: { ...variant, event_code: 'SEARCH-' + index } }));
  }
  await request('/events/submissions', 201, { token: organizer, body: { ...matching, event_code: 'SEARCH-PENDING' } });
  const search = await request('/events/ai-search', 200, { token: attendee,
    body: { prompt: 'Music on Wednesday under ₹5,000' } });
  assert.deepEqual(search.events.map(item => item.id), [published[0].id]);
});
