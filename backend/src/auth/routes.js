import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { problem } from '../bookings/service.js';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

function passwordMatches(password, hash) {
  const [salt, saved] = hash.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(saved, 'hex'));
}

function matchesSignupCode(code, expected) {
  if (!expected || typeof code !== 'string' || code.length > 256) return false;
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(code.trim()), digest(expected));
}

export function authRoutes(app, query, secret, route, signupCodes) {
  const session = ({ id, email, role }) => ({
    user: { id, email, role }, token: jwt.sign({ id }, secret, { expiresIn: '8h' })
  });
  app.post('/api/auth/register', route(async (req, res) => {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const { password, role = 'attendee', signupCode } = req.body;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw problem(400, 'Enter a valid email and a password of 8 to 128 characters.');
    }
    if (!['attendee', 'organizer', 'admin'].includes(role)) throw problem(400, 'Choose an account type.');
    if (role !== 'attendee' && !matchesSignupCode(signupCode, signupCodes[role])) {
      throw problem(403, 'Enter the setup code for that account type.');
    }
    const result = await query('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)', [email, hashPassword(password), role]);
    res.status(201).json(session({ id: result.insertId, email, role }));
  }));
  app.post('/api/auth/login', route(async (req, res) => {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const [user] = await query('SELECT * FROM users WHERE email = ?', [email]);
    const { password } = req.body;
    if (!user || typeof password !== 'string' || password.length > 128 || !passwordMatches(password, user.password_hash)) {
      throw problem(401, 'Email or password is incorrect.');
    }
    res.json(session(user));
  }));
}

export async function authenticate(req, query, secret) {
  const authorization = req.get('authorization') ?? '';
  let id;
  try {
    if (!authorization.startsWith('Bearer ')) throw new Error();
    ({ id } = jwt.verify(authorization.slice(7), secret, { algorithms: ['HS256'] }));
  } catch {
    throw problem(401, 'Sign in to continue.');
  }
  const [user] = await query('SELECT id, email, role FROM users WHERE id = ?', [id]);
  if (!user) throw problem(401, 'Sign in to continue.');
  return user;
}
