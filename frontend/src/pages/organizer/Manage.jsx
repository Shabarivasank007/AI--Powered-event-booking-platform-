import React, { useEffect, useState } from 'react';
import { date, Feedback, money, useAction } from '../attendee/Attendee.jsx';
import EventBookings from '../admin/EventBookings.jsx';
import PageIntro from '../../components/PageIntro.jsx';
import ScheduleReminder from '../../components/ScheduleReminder.jsx';

function EventForm({ event, onSave, onClose, busy, organizer }) {
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    data.starts_at = new Date(data.starts_at).toISOString();
    data.price_cents = Math.round(Number(data.price) * 100);
    data.seats_available = Number(data.seats_available ?? event?.seats_available);
    onSave(data);
  }
  const localDate = event && new Date(new Date(event.starts_at).getTime()
    - new Date(event.starts_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return <form className="panel stack" onSubmit={submit}>
    <h2>{event ? 'Edit event' : 'New event'}</h2>
    <div className="form-grid">
      <label>Event code<input name="event_code" required maxLength={40} defaultValue={event?.event_code} /></label>
      <label>Name<input name="name" required maxLength={160} defaultValue={event?.name} /></label>
      <label>Venue<input name="venue" required maxLength={160} defaultValue={event?.venue} /></label>
      <label>Category<input name="category" required maxLength={80} defaultValue={event?.category} /></label>
      <label>Start date and time<input name="starts_at" type="datetime-local" required defaultValue={localDate} /></label>
      <label>Ticket price (₹)<input name="price" type="number" min="0" step="0.01" required defaultValue={event ? event.price_cents / 100 : undefined} /></label>
      {(!event || organizer) && <label>Seats available<input name="seats_available" type="number" min="0" required defaultValue={event?.seats_available} /></label>}
      <label>Image or video URL<input name="thumbnail" type="url" maxLength={500} defaultValue={event?.thumbnail} /></label>
    </div>
    <label>Attendee information<textarea name="notes" rows="3" maxLength={5000} defaultValue={event?.notes} /></label>
    <div className="actions"><button disabled={busy}>{organizer ? 'Submit for review' : 'Save event'}</button><button type="button" className="secondary" onClick={onClose}>Close</button></div>
  </form>;
}

function Inbox({ event, request }) {
  const action = useAction();
  const [pending, setPending] = useState([]);
  const [groups, setGroups] = useState([]);
  const [reply, setReply] = useState('');
  const [replies, setReplies] = useState([]);
  const path = '/events/' + event.id + '/questions';
  const refresh = async () => setPending(await request(path + '/pending'));
  const post = (suffix, body) => request(path + suffix, { method: 'POST', body });
  useEffect(() => { action.run(refresh); }, [path]);

  return <section className="panel stack">
    <h2>Questions for {event.name}</h2>
    <Feedback action={action} />
    {pending.length === 0 && <p>No open questions.</p>}
    {pending.map(item => <div className="question actions" key={item.id}><span>{item.question}</span><button className="secondary" disabled={action.busy} onClick={() =>
      setReplies(current => current.some(draft => draft.id === item.id) ? current : [...current, { ...item, answer: '' }])
    }>Reply manually</button></div>)}
    {pending.length > 0 && <>
      <button className="secondary" disabled={action.busy} onClick={() => action.run(async () => setGroups((await post('/group')).groups))}>Group similar questions</button>
      {groups.length > 0 && <ul>{groups.map(group => <li key={group.ids.join(',')}>{group.question} ({group.ids.length})</li>)}</ul>}
      <label>Combined reply<textarea rows="3" value={reply} maxLength={4000} onChange={e => setReply(e.target.value)} /></label>
      <button disabled={action.busy || !reply.trim()} onClick={() => action.run(async () => {
        const result = await post('/draft', { reply });
        setReplies(result.replies);
        if (!result.replies.length) action.setNotice('No individual replies could be drafted from that paragraph.');
      })}>Draft individual replies</button>
    </>}
    {replies.length > 0 && <form className="stack" onSubmit={e => {
      e.preventDefault();
      action.run(async () => {
        const result = await post('/approve', { replies: replies.map(({ id, answer }) => ({ id, answer })) });
        setReplies([]); setGroups([]); setReply('');
        await refresh();
        action.setNotice(result.sent + ' reply/replies sent.');
      });
    }}>
      <h3>Review replies before sending</h3>
      {replies.map(item => <div className="stack" key={item.id}><label>{item.question}<textarea required rows="3" maxLength={4000} value={item.answer} onChange={e => setReplies(items => items.map(draft => draft.id === item.id ? { ...draft, answer: e.target.value } : draft))} /></label>
      <button type="button" className="quiet" onClick={() => setReplies(items => items.filter(draft => draft.id !== item.id))}>Remove draft</button></div>)}
      <button disabled={action.busy}>Approve and send</button>
    </form>}
  </section>;
}

function AdminActions({ event, request, action, refresh }) {
  const path = '/events/' + event.id;
  async function post(suffix, body) {
    await request(path + suffix, { method: 'POST', body });
    await refresh();
  }
  return <div className="stack">
    {event.status === 'pending' && <form className="actions" onSubmit={e => {
      e.preventDefault();
      const note = new FormData(e.currentTarget).get('note');
      action.run(() => post('/review', { decision: 'changes_requested', note }));
    }}>
      <label>Reason for changes<input name="note" required maxLength={500} /></label>
      <button className="secondary" disabled={action.busy}>Request changes</button>
      <button type="button" disabled={action.busy} onClick={() => action.run(() => post('/review', { decision: 'published' }))}>Publish</button>
    </form>}
    <form className="actions" onSubmit={e => {
      e.preventDefault();
      const seats = Number(new FormData(e.currentTarget).get('seats'));
      action.run(() => post('/add-seats', { seats }));
    }}>
      <label>Additional seats<input name="seats" type="number" min="1" required /></label>
      <button className="secondary" disabled={action.busy}>Add seats</button>
      <button type="button" className="quiet" disabled={action.busy} onClick={() => {
        if (window.confirm('Archive this event and remove it from discovery?')) action.run(async () => {
          await request(path, { method: 'DELETE' });
          await refresh();
        });
      }}>Archive</button>
    </form>
  </div>;
}

export default function Manage({ request, role }) {
  const organizer = role === 'organizer';
  const action = useAction();
  const [events, setEvents] = useState([]);
  const [edit, setEdit] = useState(null);
  const [inbox, setInbox] = useState(null);
  const [bookingEvent, setBookingEvent] = useState(null);
  const refresh = async () => setEvents(await request('/events/manage'));
  useEffect(() => { action.run(refresh); }, [request]);

  function save(body) {
    action.run(async () => {
      const creating = !edit.id;
      const endpoint = creating ? '/events' + (organizer ? '/submissions' : '')
        : '/events/' + edit.id + (organizer ? '/submission' : '');
      await request(endpoint, { method: creating ? 'POST' : 'PUT', body });
      setEdit(null);
      await refresh();
      action.setNotice(organizer ? 'Event submitted for review.' : 'Event saved.');
    });
  }

  return <section className="stack manage-events">
    <PageIntro variant={organizer ? 'organizer' : 'management'}
      title={organizer ? 'Your events' : 'Events and bookings'}
      description={organizer ? 'Submit events, track reviews, and answer attendee questions.' : 'Review event submissions and check who has booked.'}>
      <button onClick={() => setEdit({})}>{organizer ? 'Submit an event' : 'Create event'}</button>
    </PageIntro>
    <ScheduleReminder items={events.filter(event => event.status === 'published')} />
    <Feedback action={action} />
    {edit && <EventForm key={edit.id || 'new'} event={edit.id ? edit : null} organizer={organizer} onSave={save} onClose={() => setEdit(null)} busy={action.busy} />}
    {events.map(event => <article className="panel stack" key={event.id}>
      <div className="section-heading"><h2>{event.name}</h2><span className="category">{event.status.replaceAll('_', ' ')}</span></div>
      <p>{event.event_code} · {event.venue} · {event.category} · {date(event.starts_at)} · {money(event.price_cents)} · {Math.max(0, event.seats_available - Number(event.held_seats ?? 0))} available
        {!organizer && Number(event.held_seats) > 0 && <> · {event.held_seats} held in checkout</>}
      </p>
      {event.organizer_email && <p>Organizer email: <a href={'mailto:' + event.organizer_email}>{event.organizer_email}</a></p>}
      {event.notes && <p>{event.notes}</p>}
      {event.review_note && <p className="notice">Review feedback: {event.review_note}</p>}
      <div className="actions">
        {(!organizer || ['pending', 'changes_requested'].includes(event.status)) && <button className="secondary" onClick={() => setEdit(event)}>Edit event</button>}
        <button className="secondary" onClick={() => setInbox(inbox === event.id ? null : event.id)}>{inbox === event.id ? 'Close questions' : 'Open questions'}</button>
        {!organizer && <button className="secondary" aria-expanded={bookingEvent === event.id}
          onClick={() => setBookingEvent(bookingEvent === event.id ? null : event.id)}>
          {bookingEvent === event.id ? 'Hide bookings' : 'View bookings'}
        </button>}
      </div>
      {!organizer && bookingEvent === event.id && <EventBookings event={event} request={request} />}
      {!organizer && <AdminActions event={event} request={request} action={action} refresh={refresh} />}
      {inbox === event.id && <Inbox event={event} request={request} />}
    </article>)}
    {!action.busy && !events.length && !action.error && <p>No events to manage yet.</p>}
  </section>;
}
