import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createApp } from './app.js';
import { createDatabase } from './db/pool.js';
import { ensureBookingDetails } from './db/booking-details.js';

const database = createDatabase({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME ?? 'event_booking',
  serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_FILE
    ? await readFile(process.env.DB_SERVER_PUBLIC_KEY_FILE, 'utf8')
    : undefined
});
await ensureBookingDetails(database);
const port = Number(process.env.PORT ?? 3000);
createApp({
  database, secret: process.env.JWT_SECRET,
  signupCodes: {
    organizer: process.env.ORGANIZER_SIGNUP_CODE,
    admin: process.env.ADMIN_SIGNUP_CODE
  },
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  aiUrl: process.env.AI_URL ?? 'http://127.0.0.1:8000'
}).listen(port, () => console.log('Booking API listening on port ' + port));
