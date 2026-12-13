import { problem } from '../bookings/service.js';

const indiaCalendar = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});

function todayInIndia() {
  const parts = Object.fromEntries(indiaCalendar.formatToParts(new Date()).map(part => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join('-');
}

function searchDate(value, field) {
  const format = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof value === 'string' && format.test(value)) {
    const date = new Date(value + 'T00:00:00Z');
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) {
      return new Date(value + 'T00:00:00+05:30');
    }
  }
  throw problem(400, 'Enter a valid calendar date for the ' + field + ' filter.');
}

function eventFields(body) {
  const values = ['event_code', 'name', 'venue', 'category'].map(key => String(body[key] ?? '').trim());
  const date = new Date(body.starts_at);
  const { price_cents, seats_available } = body;
  const thumbnail = String(body.thumbnail ?? '').trim();
  if (values.some((value, index) => !value || value.length > [40, 160, 160, 80][index])
      || typeof body.starts_at !== 'string' || !Number.isFinite(date.getTime()) || !whole(price_cents) || !whole(seats_available)
      || thumbnail.length > 500 || (thumbnail && !/^https?:\/\//i.test(thumbnail))) {
    throw problem(400, 'Check the event details, price, and seat count.');
  }
  return [...values, date, price_cents, seats_available, thumbnail, String(body.notes ?? '').slice(0, 5000)];
}

function whole(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
}

export function eventRoutes(app, query, secured, callAI) {
  async function search(filters) {
    const where = ["status = 'published'", 'starts_at > UTC_TIMESTAMP()'];
    const params = [];
    for (const field of ['name', 'venue', 'category']) {
      if (typeof filters[field] === 'string' && filters[field].trim()) {
        where.push('INSTR(' + field + ', ?) > 0');
        params.push(filters[field].trim().slice(0, 160));
      }
    }
    for (const [key, clause] of [['from', 'starts_at >= ?'], ['until', 'starts_at < ?']]) {
      const value = filters[key];
      if (value === undefined || value === null || value === '') continue;
      where.push(clause);
      params.push(searchDate(value, key));
    }
    for (const [key, clause] of [['min_price_cents', 'price_cents >= ?'], ['max_price_cents', 'price_cents <= ?']]) {
      const price = filters[key];
      if (price !== undefined && price !== null && price !== '' && whole(Number(price))) {
        where.push(clause);
        params.push(Number(price));
      }
    }
    return query(`SELECT id, event_code, name, venue, category, starts_at, price_cents, thumbnail, notes,
      CAST(GREATEST(0, CAST(seats_available AS SIGNED) - (SELECT COALESCE(SUM(h.tickets), 0)
        FROM booking_holds h WHERE h.event_id = events.id AND h.expires_at > UTC_TIMESTAMP())) AS SIGNED) AS seats_available,
      (SELECT COUNT(DISTINCT b.user_id) FROM bookings b WHERE b.event_id = events.id AND b.status = 'confirmed') AS booked_attendees
      FROM events WHERE `
      + where.join(' AND ') + ' ORDER BY starts_at, id', params);
  }

  app.get('/api/events', secured(async (req, res) => res.json(await search(req.query))));
  app.get('/api/events/search', secured(async (req, res) => res.json(await search(req.query))));
  app.post('/api/events/ai-search', secured(async (req, res) => {
    const prompt = String(req.body.prompt ?? '').trim();
    if (!prompt || prompt.length > 500) throw problem(400, 'Enter a search of up to 500 characters.');
    const filters = await callAI('/filters', { prompt, today: todayInIndia() });
    res.json({ filters, events: await search(filters) });
  }));

  app.get('/api/events/manage', secured(async (req, res) => {
    if (req.user.role === 'admin') {
      res.json(await query(`
        SELECT e.*, u.email AS organizer_email,
          (SELECT COALESCE(SUM(h.tickets), 0) FROM booking_holds h
            WHERE h.event_id = e.id AND h.expires_at > UTC_TIMESTAMP()) AS held_seats
        FROM events e JOIN users u ON u.id = e.organizer_id
        WHERE e.status <> 'archived' ORDER BY e.id DESC
      `));
      return;
    }
    res.json(await query("SELECT * FROM events WHERE organizer_id = ? AND status <> 'archived' ORDER BY id DESC", [req.user.id]));
  }, ['admin', 'organizer']));

  const insert = async (req, res, status) => {
    const result = await query(
      'INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, seats_available, thumbnail, notes, organizer_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [...eventFields(req.body), req.user.id, status]
    );
    res.status(201).json({ id: result.insertId, status });
  };
  app.post('/api/events', secured((req, res) => insert(req, res, 'published'), ['admin']));
  app.post('/api/events/submissions', secured((req, res) => insert(req, res, 'pending'), ['organizer']));

  const update = async (req, res, organizer) => {
    const scope = organizer ? " AND organizer_id = ? AND status IN ('pending', 'changes_requested')" : " AND status <> 'archived'";
    const submission = organizer ? ", status = 'pending', review_note = ''" : '';
    const [code, name, venue, category, date, price, seats, thumbnail, notes] = eventFields(req.body);
    const params = [code, name, venue, category, date, price, thumbnail, notes,
      ...(organizer ? [seats] : []), req.params.id, ...(organizer ? [req.user.id] : [])];
    const result = await query(
      'UPDATE events SET event_code = ?, name = ?, venue = ?, category = ?, starts_at = ?, price_cents = ?, thumbnail = ?, notes = ?'
      + (organizer ? ', seats_available = ?' : '') + submission + ' WHERE id = ?' + scope,
      params
    );
    if (!result.affectedRows) throw problem(404, 'Editable event not found.');
    res.json({ updated: true });
  };
  app.put('/api/events/:id', secured((req, res) => update(req, res, false), ['admin']));
  app.put('/api/events/:id/submission', secured((req, res) => update(req, res, true), ['organizer']));
  app.post('/api/events/:id/review', secured(async (req, res) => {
    const { decision } = req.body;
    const note = String(req.body.note ?? '').trim().slice(0, 500);
    if (!['published', 'changes_requested'].includes(decision) || (decision === 'changes_requested' && !note)) {
      throw problem(400, 'Select a decision and provide a reason when requesting changes.');
    }
    const result = await query("UPDATE events SET status = ?, review_note = ? WHERE id = ? AND status = 'pending'",
      [decision, note, req.params.id]);
    if (!result.affectedRows) throw problem(409, 'Event is not pending review.');
    res.json({ status: decision });
  }, ['admin']));
  app.delete('/api/events/:id', secured(async (req, res) => {
    const result = await query("UPDATE events SET status = 'archived' WHERE id = ? AND status <> 'archived'", [req.params.id]);
    if (!result.affectedRows) throw problem(404, 'Event not found.');
    res.status(204).end();
  }, ['admin']));
  app.post('/api/events/:id/add-seats', secured(async (req, res) => {
    const { seats } = req.body;
    if (!whole(seats) || seats === 0) throw problem(400, 'Enter a positive whole seat count.');
    const result = await query("UPDATE events SET seats_available = seats_available + ? WHERE id = ? AND status <> 'archived' AND seats_available <= ?",
      [seats, req.params.id, 100000000 - seats]);
    if (!result.affectedRows) throw problem(409, 'Cannot add seats to this event.');
    res.json({ updated: true });
  }, ['admin']));
}
