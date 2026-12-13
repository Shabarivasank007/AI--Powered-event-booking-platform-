import express from 'express';
import cors from 'cors';
import { authenticate, authRoutes } from './auth/routes.js';
import { book, cancel, holdSeats, problem, releaseHold } from './bookings/service.js';
import { eventRoutes } from './events/routes.js';
import { questionRoutes } from './questions/routes.js';
import { adminRoutes } from './admin/routes.js';

export function createApp({ database, secret, webOrigin, aiUrl, aiRequest = fetch, signupCodes = {} }) {
  if (!secret) throw new Error('Set JWT_SECRET before starting the API.');
  const app = express();
  const { query } = database;
  const route = handler => (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(next);
  const secured = (handler, roles) => route(async (req, res) => {
    req.user = await authenticate(req, query, secret);
    if (roles && !roles.includes(req.user.role)) throw problem(403, 'You do not have access to this action.');
    await handler(req, res);
  });
  async function callAI(path, body) {
    let response;
    try {
      response = await aiRequest(aiUrl + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        signal: AbortSignal.timeout(25000)
      });
    } catch (error) {
      if (error.name === 'TimeoutError') throw problem(504, 'The AI request timed out. Please try again.');
      throw problem(503, 'Could not reach the AI service. Check that FastAPI is running on port 8000.');
    }
    const data = await response.json().catch(() => null);
    if (response.ok && data) return data;
    const messages = {
      gemini_key_missing: 'Add GEMINI_API_KEY to ai-service/.env and restart the AI service.',
      gemini_key_rejected: 'Gemini rejected the API key or denied this project access.',
      gemini_quota: 'Gemini has reached its usage limit. Wait and try again.',
      gemini_model_missing: 'Gemini could not find the configured model. Check AI_MODEL in ai-service/.env.',
      gemini_response_failed: 'Gemini could not generate a valid response. Please try again.'
    };
    const code = data?.detail?.code;
    const message = Object.hasOwn(messages, code) ? messages[code] : 'The AI service could not complete the request.';
    throw problem(response.status === 429 ? 429 : 503, message);
  }
  app.use(cors({ origin: webOrigin }));
  app.use(express.json({ limit: '128kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  authRoutes(app, query, secret, route, signupCodes);
  adminRoutes(app, query, secured);
  eventRoutes(app, query, secured, callAI);
  questionRoutes(app, database, secured, callAI);
  app.post('/api/events/:id/holds', secured(async (req, res) => {
    const hold = await holdSeats(database, req.user.id, req.params.id, req.body.tickets, req.body.checkoutId);
    res.status(201).json(hold);
  }));
  app.delete('/api/events/:id/holds/:checkoutId', secured(async (req, res) => {
    await releaseHold(database, req.user.id, req.params.id, req.params.checkoutId);
    res.status(204).end();
  }));
  app.post('/api/events/:id/book', secured(async (req, res) => {
    const { tickets, attendeeName, attendeeEmail, checkoutId } = req.body;
    res.status(201).json(await book(database, req.user.id, req.params.id, tickets, { attendeeName, attendeeEmail, checkoutId }));
  }));
  app.get('/api/bookings/me', secured(async (req, res) => {
    res.json(await query('SELECT b.*, e.name, e.venue, e.starts_at FROM bookings b JOIN events e ON e.id = b.event_id WHERE b.user_id = ? ORDER BY b.id DESC', [req.user.id]));
  }));
  app.get('/api/events/:id/bookings', secured(async (req, res) => {
    const rows = await query(`
      SELECT b.id, b.attendee_name, COALESCE(b.attendee_email, u.email) AS attendee_email,
             b.tickets, b.total_cents, b.booked_at, b.status
      FROM events e
      LEFT JOIN bookings b ON b.event_id = e.id
      LEFT JOIN users u ON u.id = b.user_id
      WHERE e.id = ?
      ORDER BY b.id DESC
    `, [req.params.id]);
    if (!rows.length) throw problem(404, 'Event not found.');
    res.json(rows[0].id === null ? [] : rows);
  }, ['admin']));
  app.post('/api/bookings/:id/cancel', secured(async (req, res) => {
    res.json(await cancel(database, req.user.id, req.params.id));
  }));
  app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((error, req, res, next) => {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That email or event code already exists.' });
    const status = error.status ?? 500;
    if (status >= 500 && !error.status) console.error(error.code ?? error.name);
    res.status(status).json({ error: status < 500 || error.status ? error.message : 'Something went wrong.' });
  });
  return app;
}
