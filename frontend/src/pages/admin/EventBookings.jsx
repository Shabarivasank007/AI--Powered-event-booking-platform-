import React, { useEffect, useState } from 'react';
import { date, money } from '../attendee/Attendee.jsx';

export default function EventBookings({ event, request }) {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    request('/events/' + event.id + '/bookings').then(
      result => { if (current) setBookings(result); },
      failure => { if (current) setError(failure.message); },
    );
    return () => { current = false; };
  }, [event.id, request]);

  const confirmed = bookings?.filter(booking => booking.status === 'confirmed') ?? [];

  return <section className="event-bookings stack" aria-label={'Bookings for ' + event.name}>
    <h3>Event bookings</h3>
    {error ? <p className="error" role="alert">{error}</p> : !bookings ? <p role="status">Loading bookings…</p>
      : bookings.length === 0 ? <p>No bookings for this event yet.</p> : <>
        <dl className="booking-totals">
          <div><dt>Confirmed bookings</dt><dd>{confirmed.length}</dd></div>
          <div><dt>Confirmed tickets</dt><dd>{confirmed.reduce((total, booking) => total + booking.tickets, 0)}</dd></div>
          <div><dt>Cancelled bookings</dt><dd>{bookings.length - confirmed.length}</dd></div>
        </dl>
        <div className="booking-table-wrap" tabIndex={0} role="region" aria-label="Booking details">
          <table className="booking-table">
            <caption className="sr-only">Bookings for {event.name}</caption>
            <thead><tr>
              <th scope="col">Booking ID</th><th scope="col">Attendee</th><th scope="col">Tickets</th>
              <th scope="col">Total</th><th scope="col">Status</th><th scope="col">Booked on</th>
            </tr></thead>
            <tbody>{bookings.map(booking => <tr key={booking.id}>
              <th scope="row">#{booking.id}</th>
              <td>{booking.attendee_name && <strong>{booking.attendee_name}</strong>}
                <span>{booking.attendee_email}</span></td>
              <td>{booking.tickets}</td><td>{money(booking.total_cents)}</td>
              <td><span className={'booking-status ' + booking.status}>{booking.status}</span></td>
              <td>{date(booking.booked_at)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
  </section>;
}
