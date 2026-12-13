import { problem } from '../bookings/service.js';

export function questionRoutes(app, database, secured, callAI) {
  const { query } = database;
  const base = '/api/events/:id/questions';
  const organizers = ['admin', 'organizer'];
  async function checkOwner(req) {
    const [event] = await query("SELECT organizer_id FROM events WHERE id = ? AND status <> 'archived'", [req.params.id]);
    if (!event || (event.organizer_id !== req.user.id && req.user.role !== 'admin')) {
      throw problem(404, 'Event not found.');
    }
  }
  const readPending = id => query(
    'SELECT id, question FROM questions WHERE event_id = ? AND approved_at IS NULL ORDER BY id LIMIT 50', [id]);
  app.get(base, secured(async (req, res) => {
    res.json(await query('SELECT id, question, answer FROM questions WHERE event_id = ? AND user_id = ? ORDER BY id DESC',
      [req.params.id, req.user.id]));
  }));
  app.post(base, secured(async (req, res) => {
    const question = String(req.body.question ?? '').trim();
    if (!question || question.length > 500) throw problem(400, 'Enter a question of up to 500 characters.');
    const [event] = await query("SELECT id FROM events WHERE id = ? AND status = 'published'", [req.params.id]);
    if (!event) throw problem(404, 'Event not found.');
    const result = await query('INSERT INTO questions (user_id, event_id, question) VALUES (?, ?, ?)',
      [req.user.id, req.params.id, question]);
    res.status(201).json({ id: result.insertId });
  }));
  app.post(base + '/faq', secured(async (req, res) => {
    const question = String(req.body.question ?? '').trim();
    if (!question || question.length > 500) throw problem(400, 'Enter a question of up to 500 characters.');
    const [event] = await query("SELECT notes FROM events WHERE id = ? AND status = 'published'", [req.params.id]);
    if (!event) throw problem(404, 'Event not found.');
    const answers = await query('SELECT id, question, answer FROM questions WHERE event_id = ? AND approved_at IS NOT NULL ORDER BY approved_at DESC LIMIT 50', [req.params.id]);
    res.json(await callAI('/faq', { question, notes: event.notes, answers }));
  }));
  app.get(base + '/pending', secured(async (req, res) => {
    await checkOwner(req);
    res.json(await readPending(req.params.id));
  }, organizers));
  app.post(base + '/group', secured(async (req, res) => {
    await checkOwner(req);
    const questions = await readPending(req.params.id);
    res.json(questions.length ? await callAI('/group', { questions }) : { groups: [] });
  }, organizers));
  app.post(base + '/draft', secured(async (req, res) => {
    await checkOwner(req);
    const reply = String(req.body.reply ?? '').trim();
    if (!reply || reply.length > 4000) throw problem(400, 'Enter a reply of up to 4,000 characters.');
    const questions = await readPending(req.params.id);
    const output = questions.length ? await callAI('/draft', { questions, reply }) : { replies: [] };
    const byId = new Map(questions.map(item => [item.id, item.question]));
    res.json({ replies: output.replies.filter(item => byId.has(item.id) && item.answer?.trim())
      .map(item => ({ ...item, question: byId.get(item.id) })) });
  }, organizers));
  app.post(base + '/approve', secured(async (req, res) => {
    await checkOwner(req);
    const { replies } = req.body;
    if (!Array.isArray(replies) || replies.length < 1 || replies.length > 50
        || new Set(replies.map(reply => reply?.id)).size !== replies.length
        || replies.some(reply => !Number.isSafeInteger(reply?.id) || reply.id < 1
        || typeof reply.answer !== 'string' || !reply.answer.trim() || reply.answer.length > 4000)) {
      throw problem(400, 'Enter one valid answer per question.');
    }
    await database.transaction(async run => {
      const orderedReplies = [...replies].sort((a, b) => a.id - b.id);
      for (const { id, answer } of orderedReplies) {
        const result = await run('UPDATE questions SET answer = ?, approved_at = UTC_TIMESTAMP() WHERE id = ? AND event_id = ? AND approved_at IS NULL',
          [answer.trim(), id, req.params.id]);
        if (!result.affectedRows) throw problem(409, 'A question has already been answered or is unavailable.');
      }
    });
    res.json({ sent: replies.length });
  }, organizers));
}
