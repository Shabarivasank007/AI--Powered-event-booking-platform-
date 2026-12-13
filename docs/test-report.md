# Evento test report

Run on 13 December 2026 against the submission code, including the [search-date refactor](https://github.com/Shabarivasank007/AI--Powered-event-booking-platform-/commit/b30f86f).

| Check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Booking rules | 13 | 0 | 0 |
| Express HTTP API | 1 | 0 | 0 |
| MySQL integration | 1 | 0 | 0 |
| Python AI service | 10 | 0 | 0 |
| **Total** | **25** | **0** | **0** |

The Vite production build also passed. The MySQL suite ran on a disposable MySQL 8 instance. It verified event approval, simultaneous attempts to hold the last seat, hold expiry, booking visibility, cancellation, and the organizer reply workflow. AI tests used mocked model responses.

## Reproduce the checks

- From the root, run `npm --prefix backend test`. To include the MySQL integration case, configure a disposable database as described in the [README](../README.md#testing-and-verification).
- From `ai-service/`, activate its virtual environment and run `python -m unittest discover -s tests -v`.
- From the root, run `npm --prefix frontend run build`.

## Browser checks

The public home and sign-in screens were opened and captured from the running application. Live Gemini responses and the e-ticket download checklist are still to be verified for this submission run.
