import React, { useEffect, useRef, useState } from 'react';
import { DiscoveryIntro, EventMedia } from './DiscoveryMedia.jsx';
import './discovery.css';
import PageIntro from '../../components/PageIntro.jsx';
import AiSearch from './AiSearch.jsx';
import ScheduleReminder from '../../components/ScheduleReminder.jsx';
import { EventTicket, TicketDialog, TicketDownload } from './EventTicket.jsx';

export const money = cents => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(cents / 100);
export const date = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function useAction() {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(work) {
    setError('');
    setNotice('');
    setBusy(true);
    try { await work(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return { run, error, notice, busy, setNotice };
}

export function Feedback({ action }) {
  return <>{action.error && <p className="error" role="alert">{action.error}</p>}
    {action.notice && <p className="notice" role="status">{action.notice}</p>}</>;
}

function Questions({ event, request }) {
  const action = useAction();
  const [questions, setQuestions] = useState([]);
  const [draft, setDraft] = useState('');
  const [faq, setFaq] = useState(null);
  const path = '/events/' + event.id + '/questions';
  const refresh = async () => setQuestions(await request(path));
  useEffect(() => { action.run(refresh); }, [path]);
  function ask(mode) {
    action.run(async () => {
      if (mode === 'faq') {
        setFaq(await request(path + '/faq', { method: 'POST', body: { question: draft.trim() } }));
      } else {
        await request(path, { method: 'POST', body: { question: draft.trim() } });
        setDraft('');
        setFaq(null);
        await refresh();
        action.setNotice('Question sent to the organizer.');
      }
    });
  }
  return <section className="stack event-questions">
    <h3>Event questions</h3>
    {event.notes && <p>{event.notes}</p>}
    <label>Your question<textarea rows="2" value={draft} maxLength={500} onChange={e => { setDraft(e.target.value); setFaq(null); }} /></label>
    <div className="actions">
      <button disabled={action.busy || !draft.trim()} onClick={() => ask('faq')}>Ask the FAQ assistant</button>
      <button className="secondary" disabled={action.busy || !draft.trim()} onClick={() => ask('organizer')}>Send to organizer</button>
    </div>
    {faq && <p className="notice">{faq.answer ? <>{faq.answer} <small>Source: {faq.source === 'organizer_notes' ? 'Organizer notes' : 'Approved organizer reply #' + faq.question_id}</small></> : 'The approved FAQ does not cover this question.'}</p>}
    <Feedback action={action} />
    {questions.map(item => <div className="question" key={item.id}><strong>{item.question}</strong><p>{item.answer || 'Awaiting organizer reply'}</p></div>)}
  </section>;
}

function Checkout({ event, hold, email, request, onClose }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const expiresAt = Date.parse(hold.expiresAt);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = remaining === 0;
  const clock = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');

  useEffect(() => {
    dialog.current.showModal();
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  async function pay(e) {
    e.preventDefault();
    if (submitting.current) return;
    if (Date.now() >= expiresAt) {
      setNow(Date.now());
      return;
    }
    const details = Object.fromEntries(new FormData(e.currentTarget));
    submitting.current = true;
    setProcessing(true);
    setError('');
    try {
      const [confirmed] = await Promise.all([
        request('/events/' + event.id + '/book', {
          method: 'POST', body: { ...details, tickets: hold.tickets, checkoutId: hold.checkoutId }
        }),
        new Promise(resolve => window.setTimeout(resolve, 650))
      ]);
      setReceipt({
        ...confirmed,
        eventName: event.name,
        startsAt: event.starts_at,
        venue: event.venue,
        attendeeName: details.attendeeName.trim()
      });
    } catch (failure) {
      setError(failure.message);
    } finally {
      submitting.current = false;
      setProcessing(false);
    }
  }

  return <dialog className={'checkout panel' + (receipt ? ' ticket-dialog' : '')} ref={dialog} aria-labelledby="checkout-title" onCancel={e => {
    e.preventDefault();
    if (!submitting.current) onClose(receipt);
  }}>
    {receipt ? <div className="checkout-success stack">
      <span className="checkout-check" aria-hidden="true">✓</span>
      <h2 id="checkout-title">Booking confirmed</h2>
      <EventTicket ticket={receipt} />
      <div className="actions ticket-actions">
        <TicketDownload ticket={receipt} />
        <button className="secondary" type="button" autoFocus onClick={() => onClose(receipt)}>Done</button>
      </div>
    </div> : <form className="stack" onSubmit={pay} aria-busy={processing}>
      <div className="section-heading"><h2 id="checkout-title">Book your tickets</h2>
        <button className="quiet" type="button" disabled={processing} onClick={() => onClose(null)} aria-label="Close checkout">✕</button>
      </div>
      <div className="checkout-summary"><strong>{event.name}</strong><span>{hold.tickets} {hold.tickets === 1 ? 'ticket' : 'tickets'} · {money(hold.totalCents)}</span></div>
      <div className={'checkout-hold' + (remaining <= 20 ? ' checkout-hold-urgent' : '')}>
        <span>{expired ? 'Seat hold expired' : 'Seats held for you'}</span>
        <span role="timer" aria-label={'Time remaining ' + clock}>{clock}</span>
      </div>
      <label>Full name<input name="attendeeName" autoComplete="name" required maxLength={100} disabled={processing || expired} /></label>
      <label>Email address<input name="attendeeEmail" type="email" autoComplete="email" defaultValue={email} required maxLength={254} disabled={processing || expired} /></label>
      <p className="checkout-note">Demo payment. No money is charged.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {expired && !processing ? <>
        <p role="status">Your seats are available to others again.</p>
        <button className="secondary" type="button" onClick={() => onClose(null)}>Back to event</button>
      </> : <button className="checkout-pay" type="submit" disabled={processing}>
        {processing ? <><span className="payment-spinner" aria-hidden="true" /> Confirming payment…</> : 'Pay ' + money(hold.totalCents)}
      </button>}
    </form>}
  </dialog>;
}

function EventCard({ event, request, email, onBooked, onAvailabilityChange, index }) {
  const [tickets, setTickets] = useState(1);
  const [open, setOpen] = useState(false);
  const [checkout, setCheckout] = useState(null);
  const checkoutAttempt = useRef(null);
  const reservation = useAction();
  const soldOut = event.seats_available < 1 || new Date(event.starts_at) <= new Date();
  const booked = Number(event.booked_attendees ?? 0);

  function reserve(e) {
    e.preventDefault();
    reservation.run(async () => {
      if (checkoutAttempt.current?.tickets !== tickets) {
        checkoutAttempt.current = { tickets, checkoutId: crypto.randomUUID() };
      }
      const hold = await request('/events/' + event.id + '/holds', {
        method: 'POST', body: checkoutAttempt.current
      });
      setCheckout({ ...hold, tickets });
    });
  }

  async function closeCheckout(receipt) {
    const hold = checkout;
    setCheckout(null);
    checkoutAttempt.current = null;
    if (receipt) {
      setTickets(1);
      onBooked(receipt, event.name);
      return;
    }
    await reservation.run(() => request('/events/' + event.id + '/holds/' + hold.checkoutId, { method: 'DELETE' }));
    onAvailabilityChange();
  }

  return <article className="panel event-card" style={{ '--event-index': Math.min(index, 5) }}>
    <EventMedia key={event.thumbnail} source={event.thumbnail} name={event.name}>
      <span className="booking-count">{booked} {booked === 1 ? 'person' : 'people'} booked</span>
    </EventMedia>
    <div className="card-body stack">
      <p className="category">{event.category}</p>
      <h3>{event.name}</h3>
      <p className="event-meta">{date(event.starts_at)} · {event.venue}</p>
      <p><strong>{money(event.price_cents)}</strong> per ticket · {event.seats_available} available</p>
      <form className="actions" onSubmit={reserve}>
        <label className="event-quantity">Tickets<input type="number" min="1" max={Math.max(event.seats_available, 1)} value={tickets} onChange={e => setTickets(Number(e.target.value))} disabled={soldOut || reservation.busy} required /></label>
        <button className="event-book-button" disabled={soldOut || reservation.busy}>
          {soldOut ? 'Booking unavailable' : reservation.busy ? 'Holding seats…' : 'Book · ' + money(event.price_cents * tickets)}
        </button>
      </form>
      <Feedback action={reservation} />
      {checkout && <Checkout event={event} hold={checkout} email={email} request={request} onClose={closeCheckout} />}
      <button className="secondary" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide questions' : 'View event Q&A'}</button>
      {open && <Questions request={request} event={event} />}
    </div>
  </article>;
}

export function Events({ request, email, onViewBookings }) {
  const action = useAction();
  const [events, setEvents] = useState([]);
  const [aiQuery, setAiQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [lookup, setLookup] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [reminders, setReminders] = useState([]);

  const fetchEvents = React.useCallback(filters => {
    const fields = Object.entries(filters ?? {}).filter(([, value]) => value != null);
    const query = fields.length ? '?' + new URLSearchParams(fields) : '';
    return request('/events/search' + query);
  }, [request]);
  const refreshReminders = React.useCallback(async () => {
    const bookings = await request('/bookings/me');
    setReminders(bookings.filter(booking => booking.status === 'confirmed'));
  }, [request]);

  async function refresh(filters = lookup) {
    setEvents(await fetchEvents(filters));
  }
  useEffect(() => { action.run(() => refresh(null)); }, [fetchEvents]);
  useEffect(() => { refreshReminders().catch(() => {}); }, [refreshReminders]);
  useEffect(() => {
    if (action.busy) return;
    let active = true;
    let pending = false;
    const timer = window.setInterval(async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const current = await fetchEvents(lookup);
        if (active) setEvents(current);
      } catch {
        // Keep the current list if a background refresh fails.
      } finally {
        pending = false;
      }
    }, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [action.busy, lookup, fetchEvents]);

  function bookingConfirmed(booking, eventName) {
    setReceipt({ ...booking, eventName });
    action.run(() => Promise.all([refresh(), refreshReminders()]));
  }
  async function searchWithAI(prompt) {
    setAiSearching(true);
    try {
      await action.run(async () => {
        const result = await request('/events/ai-search', { method: 'POST', body: { prompt } });
        setEvents(result.events);
        setLookup(result.filters);
        setAiQuery(prompt);
      });
    } finally {
      setAiSearching(false);
    }
  }

  function search(e) {
    e.preventDefault();
    const inputs = Object.fromEntries(new FormData(e.currentTarget));
    action.run(async () => {
      const selection = Object.fromEntries(Object.entries(inputs).filter(([, value]) => value !== ''));
      for (const field of ['min_price', 'max_price']) {
        if (field in selection) {
          selection[field + '_cents'] = Math.round(Number(selection[field]) * 100);
          delete selection[field];
        }
      }
      await refresh(selection);
      setLookup(selection);
      setAiQuery('');
    });
  }

  function clearSearch() {
    action.run(async () => {
      await refresh(null);
      setLookup(null);
      setAiQuery('');
    });
  }

  return <section className="stack discovery">
    <ScheduleReminder items={reminders} attendee onViewBookings={onViewBookings} />
    <DiscoveryIntro />
    <section className="stack discovery-search" id="event-search" aria-labelledby="upcoming-title">
      <div className="section-heading"><h2 id="upcoming-title">Upcoming events</h2>
        {!action.busy && !action.error && <p>{events.length} {events.length === 1 ? 'event' : 'events'}</p>}
      </div>
      <div className="discovery-results-layout">
        <div className="stack discovery-tools">
          <AiSearch busy={action.busy} searching={aiSearching} onSearch={searchWithAI} />
          <details className="panel event-filters">
            <summary>Filters</summary>
            <form className="actions filter-bar" onSubmit={search}>
              <label>Name<input name="name" /></label><label>Venue<input name="venue" /></label>
              <label>Category<input name="category" /></label><label>From<input type="date" name="from" /></label>
              <label>Before<input type="date" name="until" /></label>
              <label>Min price (₹)<input type="number" name="min_price" min="0" step="0.01" /></label>
              <label>Max price (₹)<input type="number" name="max_price" min="0" step="0.01" /></label>
              <button className="secondary" disabled={action.busy}>Filter</button>
              <button className="quiet" type="reset" disabled={action.busy} onClick={clearSearch}>Clear</button>
            </form>
          </details>
        </div>
        <div className="stack discovery-results">
          <Feedback action={action} />
          {aiQuery && <div className="ai-event-results">
            <p role="status">Showing results for <strong>“{aiQuery}”</strong></p>
            <button className="quiet" type="button" disabled={action.busy} onClick={clearSearch}>Clear AI results</button>
          </div>}
          {action.busy && <p role="status">{aiSearching ? 'Finding matching events…' : 'Loading events…'}</p>}
          {!action.busy && !events.length && !action.error && <p className="panel">No upcoming events match your search.</p>}
          <div className="grid-cards">{events.map((event, index) => <EventCard key={event.id} event={event} request={request}
            email={email} onBooked={bookingConfirmed} onAvailabilityChange={() => action.run(() => refresh())} index={index} />)}</div>
        </div>
      </div>
    </section>
    {receipt && <aside className="booking-toast">
      <div role="status"><strong>Booking confirmed</strong>
        <p>{receipt.eventName} · Booking #{receipt.id} · {money(receipt.totalCents)}</p></div>
      <div className="actions">
        <button className="secondary" onClick={onViewBookings}>My bookings</button>
        <button className="quiet" onClick={() => setReceipt(null)} aria-label="Dismiss confirmation">✕</button>
      </div>
    </aside>}
  </section>;
}

export function Bookings({ request }) {
  const action = useAction();
  const [bookings, setBookings] = useState([]);
  const [ticket, setTicket] = useState(null);
  const refresh = async () => setBookings(await request('/bookings/me'));
  useEffect(() => { action.run(refresh); }, [request]);

  return <section className="stack booking-history">
    <PageIntro title="My bookings" description="Review your tickets and manage upcoming bookings." />
    <Feedback action={action} />
    {!action.busy && !bookings.length && !action.error && <p>You haven’t booked any events yet.</p>}
    {bookings.map(booking => <article className="panel stack" key={booking.id}>
      <div className="section-heading">
        <h2>{booking.name}</h2><span className={'booking-status ' + booking.status}>{booking.status}</span>
      </div>
      <p>{date(booking.starts_at)}</p>
      <p>Booking #{booking.id} · {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · {money(booking.total_cents)}</p>
      {booking.attendee_name && <p>{booking.attendee_name} · {booking.attendee_email}</p>}
      {booking.status === 'confirmed' && <div className="actions">
        <button type="button" onClick={() => setTicket({
          id: booking.id, eventName: booking.name, startsAt: booking.starts_at, venue: booking.venue,
          attendeeName: booking.attendee_name, tickets: booking.tickets, totalCents: booking.total_cents
        })}>View e-ticket</button>
        {new Date(booking.starts_at) > new Date() &&
          <button className="secondary" disabled={action.busy} onClick={() => action.run(async () => {
            await request('/bookings/' + booking.id + '/cancel', { method: 'POST' });
            await refresh();
            action.setNotice('Booking cancelled.');
          })}>Cancel booking</button>}
      </div>}
    </article>)}
    {ticket && <TicketDialog ticket={ticket} onClose={() => setTicket(null)} />}
  </section>;
}
