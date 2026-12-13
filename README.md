# Evento

![Evento — AI-powered event booking](docs/images/evento-readme-hero.svg)

**Evento is a ticket booking app for attendees, organizers, and admins.** Attendees can describe the event they want in plain language. Organizers can turn one response into individual, reviewed answers for several attendees.

**[Explore the AI features](#what-makes-evento-different)** · **[Follow the demo](#demo-flow)** · **[See test coverage](#testing-and-verification)** · **[Run locally](#local-setup)**

## What makes Evento different

### Find events in your own words

> “Find music events on Wednesday under ₹5,000.”

Gemini extracts the category, date range, and budget. Express applies those filters to published, upcoming events in MySQL and returns the stored prices and availability. Attendees can also use the regular search filters.

### Help organizers answer many questions at once

> “Doors open at 5:30, and parking is behind the venue.”

AI groups similar attendee questions. The organizer writes one reply, and AI drafts separate answers linked to the original questions. The organizer reviews and approves the drafts before attendees see them. Questions the reply doesn’t address stay open.

The event FAQ can also reuse relevant, approved answers or organizer notes and show which source it used.

## Demo flow

The organizer submits an event for review. Once the admin publishes it, attendees can find and book it. Each row below shows what one role does.

![Three Evento workflows. Organizer adds event details, submits for approval, and answers questions. Admin reviews submissions, publishes or requests changes, and monitors bookings. Attendee finds an event, reserves seats, and downloads an e-ticket.](docs/images/evento-workflow.svg)

| Role | What they do |
| --- | --- |
| **Organizer** | Submit event details and make changes if requested. View upcoming events they organize and answer attendee questions. |
| **Admin** | Review and publish events or request changes. View the event schedule, booking details, and registered attendee and organizer directories. |
| **Attendee** | Browse or search published events, hold seats for up to two minutes, confirm demo payment, and download a PDF ticket. Check reminders on Explore and manage bookings from **My bookings**. |

If a hold expires or the attendee leaves checkout, the seats become available again. The payment step simulates confirmation without charging the attendee.

## Testing and verification

![Evento test inventory. Thirteen booking tests, one HTTP API test, one MySQL integration test, and ten AI service tests.](docs/images/evento-tests.svg)

**Last local run: 24 passed · 1 skipped.** The complete local suite contains 25 automated tests. The skipped MySQL test requires a disposable test database. The GitHub branch currently contains the initial booking tests, and the expanded suites below refer to the development checkout.

| Test file | What it covers |
| --- | --- |
| [Booking logic](backend/tests/bookings.test.js) | 13 tests for seat capacity, checkout holds, locked prices, confirmation retries, and cancellation. |
| `backend/tests/api.test.js` | 1 test covering registration, login, role permissions, admin directories, and AI search errors. |
| `backend/tests/mysql.test.js` | 1 test covering event approval, competing reservations for the last seat, hold expiry, booking privacy, search, and organizer replies. |
| `ai-service/tests/test_ai.py` | 10 tests for search filters, input limits, grouping, mapping drafts to questions, and FAQ citations. The model responses are mocked. |

From the repository root, run `npm --prefix backend test` for the backend tests. From `ai-service/`, activate its virtual environment and run `python -m unittest discover -s tests -v`. These commands can run without a Gemini key. Run `npm --prefix frontend run build` from the root to check the frontend build.

For the MySQL integration test, use a fresh disposable `event_booking_test` database on a separate loopback MySQL 8 instance. Set `BOOKING_TEST_MYSQL_PORT` and the applicable `BOOKING_TEST_MYSQL_USER`, `BOOKING_TEST_MYSQL_PASSWORD`, and `BOOKING_TEST_MYSQL_PUBLIC_KEY_FILE` variables. Then run `node --test tests/mysql.test.js` from `backend/`.

<details>
<summary><strong>TDD example and e-ticket checklist</strong></summary>

For a checkout expiry change, **red** is a failing test that shows a second attendee cannot claim an expired hold. **Green** is implementing the rule so the test passes. **Refactor** is cleaning up the code and rerunning the booking suite. The existing MySQL regression test simulates expiry by moving the hold timestamp into the past.

For the e-ticket check, book an event and download the PDF from the confirmation screen and again from **My bookings**. Compare the reference, attendee, event time, venue, quantity, and total. Verify that another attendee cannot see the booking and that the download action disappears after cancellation.

</details>

## How the app fits together

![Two-column overview of Evento’s application stack and the AI tools used during development.](docs/images/evento-tech-and-ai.svg)

- **[React and Vite](frontend/)** render the three role interfaces, checkout, and downloadable e-ticket.
- **[Node.js and Express](backend/)** handle sign-in, permissions, approvals, bookings, and requests to the AI service.
- **[MySQL](backend/sql/schema.sql)** stores accounts, events, seat holds, bookings, and questions.
- **[Python, FastAPI, and LangChain](ai-service/)** use Gemini to interpret searches and draft answers. Express remains responsible for access control and storing records.

## Local setup

Use Node.js 18 or later, Python 3.10 or later, and MySQL 8. Open separate terminals for the frontend, backend, and optional AI service.

1. In MySQL Workbench or the MySQL CLI, run `CREATE DATABASE IF NOT EXISTS event_booking CHARACTER SET utf8mb4;` and select that database. Run [backend/sql/schema.sql](backend/sql/schema.sql) against it. Configure a database account that can read and write the app's tables.
2. In `backend/`, copy `.env.example` to `.env`. Set the MySQL details and a random `JWT_SECRET`. You can generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Run `npm ci` and `npm start`. The API listens on port 3000.
3. In `frontend/`, run `npm ci` and `npm run dev -- --strictPort`. Open `http://localhost:5173`. Copy `.env.example` to `.env` only if you need a different API URL.
4. To enable AI, enter `ai-service/`, create a virtual environment with `python -m venv .venv`, activate it, and run `python -m pip install -r requirements.txt`. Copy `.env.example` to `.env`, set `GEMINI_API_KEY` in that file, and run `python -m uvicorn main:app --host 127.0.0.1 --port 8000`. The default model is `gemini-3.5-flash-lite`, configurable via `AI_MODEL`. Manual search, booking, and organizer replies work with Express and MySQL alone.

For the three-role demo, set different random values for `ORGANIZER_SIGNUP_CODE` and `ADMIN_SIGNUP_CODE` in `backend/.env` and restart Express. In **Create an account**, select Organizer or Admin and enter the matching setup code along with a new email and a password you choose. Attendee accounts require no setup code. Leave a code blank to disable signup for its role. To add sample events, register `organizer@example.test` and `admin@example.test` with their matching roles, then run [backend/sql/seed.sql](backend/sql/seed.sql) in the demo database.

## How I used AI during development

I used Codex and Perplexity for research, Claude Code for design and test-case analysis, and Codex and Antigravity to organize the project. Claude and OpenCode helped refine the workflows. I used Google AI Studio and Codex to iterate on the interface, and Codex helped write and run automated tests for booking rules and role permissions.

The assessment's original AI chat exports belong in `prompts/`.
