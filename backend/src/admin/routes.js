import { problem } from '../bookings/service.js';

const accounts = new Map([
  ['users', `
    SELECT u.id, u.email,
      COUNT(CASE WHEN b.status = 'confirmed' THEN 1 END) AS confirmed_bookings,
      COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN b.tickets ELSE 0 END), 0) AS confirmed_tickets,
      COUNT(CASE WHEN b.status = 'cancelled' THEN 1 END) AS cancelled_bookings
    FROM users u
    LEFT JOIN bookings b ON b.user_id = u.id
    WHERE u.role = 'attendee'
    GROUP BY u.id, u.email
    ORDER BY u.id DESC
  `],
  ['organizers', `
    SELECT u.id, u.email,
      COUNT(e.id) AS submitted_events,
      COUNT(CASE WHEN e.status = 'published' THEN 1 END) AS published_events,
      COUNT(CASE WHEN e.status = 'pending' THEN 1 END) AS pending_events,
      COUNT(CASE WHEN e.status = 'changes_requested' THEN 1 END) AS changes_requested
    FROM users u
    LEFT JOIN events e ON e.organizer_id = u.id
    WHERE u.role = 'organizer'
    GROUP BY u.id, u.email
    ORDER BY u.id DESC
  `]
]);

export function adminRoutes(app, query, secured) {
  app.get('/api/admin/:directory', secured(async (req, res) => {
    const sql = accounts.get(req.params.directory);
    if (!sql) throw problem(404, 'Directory not found.');
    res.json(await query(sql));
  }, ['admin']));
}
