import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

test('signup, login, role checks and natural-language search through HTTP', async t => {
  const state = { account: null, search: null };
  const database = {
    async query(sql, params) {
      if (sql.startsWith('INSERT INTO users')) {
        state.account = { id: 1, email: params[0], password_hash: params[1], role: params[2] };
        return { insertId: 1 };
      }
      if (sql.includes("WHERE u.role = 'attendee'")) return [{ id: 1, email: 'student@example.test', confirmed_bookings: 1 }];
      if (sql.includes("WHERE u.role = 'organizer'")) return [{ id: 2, email: 'organizer@example.test', published_events: 1 }];
      if (sql.includes('FROM users')) return state.account ? [state.account] : [];
      if (sql.includes('LEFT JOIN bookings')) {
        if (params[0] === '8') return [{ id: 21, attendee_name: 'Demo Attendee', attendee_email: 'demo@example.test', tickets: 2, status: 'confirmed' }];
        if (params[0] === '9') return [{ id: null }];
        return [];
      }
      if (sql.includes('ORDER BY starts_at')) {
        state.search = { sql, params };
        return [{ id: 8, name: 'Jazz Night' }];
      }
      throw Error('Unexpected query');
    }
  };
  const server = createApp({
    database, secret: 'test-only', aiUrl: 'http://ai.test',
    signupCodes: { organizer: 'organizer-test-code', admin: 'admin-test-code' },
    aiRequest: async (_url, options) => {
      if (JSON.parse(options.body).prompt === 'Unavailable') throw new Error('Test AI outage');
      return Response.json({ category: 'music', max_price_cents: 499999 });
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api';
  const credentials = { email: 'student@example.test', password: 'test-password' };
  const post = (path, body, token) => fetch(url + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body)
  });
  const get = (path, token) => fetch(url + path, { headers: { Authorization: 'Bearer ' + token } });
  assert.equal((await fetch(url + '/events')).status, 401);
  assert.equal((await post('/auth/register', { ...credentials, role: 'admin' })).status, 403);
  assert.equal((await post('/auth/register', { ...credentials, role: 'admin', signupCode: 'organizer-test-code' })).status, 403);
  assert.equal((await post('/auth/register', credentials)).status, 201);
  assert.notEqual(state.account.password_hash, credentials.password);
  assert.equal((await post('/auth/login', { ...credentials, password: 'wrong' })).status, 401);
  const login = await (await post('/auth/login', credentials)).json();
  assert.equal(login.user.role, 'attendee');
  assert.equal((await post('/events', {}, login.token)).status, 403);
  assert.equal((await get('/events/8/bookings', login.token)).status, 403);
  assert.equal((await fetch(url + '/admin/users')).status, 401);
  assert.equal((await get('/admin/users', login.token)).status, 403);
  assert.equal((await get('/admin/organizers', login.token)).status, 403);
  assert.equal((await get('/events', 'invalid-token')).status, 401);
  assert.equal((await post('/events/ai-search', { prompt: '   ' }, login.token)).status, 400);
  assert.equal((await post('/events/ai-search', { prompt: 'Unavailable' }, login.token)).status, 503);
  const search = await post('/events/ai-search', { prompt: 'Music under ₹5,000' }, login.token);
  assert.equal(search.status, 200);
  assert.equal((await search.json()).events[0].name, 'Jazz Night');
  assert.match(state.search.sql, /status = 'published'/);
  assert.deepEqual(state.search.params, ['music', 499999]);
  const invalidDate = await get('/events/search?from=2027-02-29', login.token);
  assert.equal(invalidDate.status, 400, 'A nonexistent calendar date must be rejected');
  assert.equal((await get('/events/search?from=2028-02-29', login.token)).status, 200);
  assert.equal(state.search.params[0].toISOString(), '2028-02-28T18:30:00.000Z');
  for (const role of ['organizer', 'admin']) {
    const body = { ...credentials, email: role + '@example.test', role, signupCode: role + '-test-code' };
    const registration = await post('/auth/register', body);
    assert.equal(registration.status, 201);
    assert.equal((await registration.json()).user.role, role);
    const signedIn = await post('/auth/login', { email: body.email, password: body.password });
    const session = await signedIn.json();
    assert.equal(session.user.role, role);
    const list = await get('/events/8/bookings', session.token);
    assert.equal(list.status, role === 'admin' ? 200 : 403);
    if (role === 'admin') {
      const [booking] = await list.json();
      assert.equal(booking.attendee_email, 'demo@example.test');
      assert.deepEqual(await (await get('/events/9/bookings', session.token)).json(), []);
      assert.equal((await get('/events/10/bookings', session.token)).status, 404);
      const [user] = await (await get('/admin/users', session.token)).json();
      const [organizer] = await (await get('/admin/organizers', session.token)).json();
      assert.equal(user.confirmed_bookings, 1);
      assert.equal(organizer.published_events, 1);
      assert.equal((await get('/admin/missing', session.token)).status, 404);
    } else {
      assert.equal((await get('/admin/users', session.token)).status, 403);
      assert.equal((await get('/admin/organizers', session.token)).status, 403);
    }
  }
});
