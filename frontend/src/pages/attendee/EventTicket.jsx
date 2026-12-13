import React, { useEffect, useRef, useState } from 'react';
import { makeTicketPdf, ticketDate, ticketReference, ticketTotal } from './ticket-pdf.js';
import './event-ticket.css';

export function EventTicket({ ticket }) {
  return <article className="evento-ticket" aria-label="Confirmed e-ticket">
    <header className="ticket-masthead"><strong>evento<span>.</span></strong><span>E-ticket</span></header>
    <div className="ticket-body">
      <div className="ticket-main">
        <h3>{ticket.eventName}</h3>
        <dl className="ticket-details">
          <div><dt>When</dt><dd>{ticketDate(ticket.startsAt)}</dd></div>
          <div><dt>Venue</dt><dd>{ticket.venue || 'See event details'}</dd></div>
          <div><dt>Attendee</dt><dd>{ticket.attendeeName || 'Booking holder'}</dd></div>
        </dl>
      </div>
      <div className="ticket-stub">
        <dl className="ticket-details">
          <div><dt>Booking reference</dt><dd className="ticket-reference">{ticketReference(ticket.id)}</dd></div>
          <div><dt>Admission</dt><dd>{ticket.tickets} {ticket.tickets === 1 ? 'ticket' : 'tickets'}</dd></div>
          <div><dt>Booking total</dt><dd>{ticketTotal(ticket.totalCents)}</dd></div>
        </dl>
        <span className="booking-status">Confirmed</span>
      </div>
    </div>
    <footer className="ticket-footer">Show this ticket at the venue.</footer>
  </article>;
}

export function TicketDownload({ ticket }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    setBusy(true);
    setError('');
    try {
      const pdf = await makeTicketPdf(ticket);
      pdf.save('Evento-' + ticketReference(ticket.id) + '.pdf');
    } catch {
      setError('Could not download the ticket. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="ticket-download">
    <button type="button" disabled={busy} onClick={download}>{busy ? 'Preparing ticket…' : 'Download ticket PDF'}</button>
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

export function TicketDialog({ ticket, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);

  return <dialog className="checkout ticket-dialog panel" ref={dialog} aria-labelledby="ticket-dialog-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="stack">
      <div className="section-heading">
        <h2 id="ticket-dialog-title">Your e-ticket</h2>
        <button type="button" className="quiet" aria-label="Close ticket" onClick={onClose}>✕</button>
      </div>
      <EventTicket ticket={ticket} />
      <TicketDownload ticket={ticket} />
    </div>
  </dialog>;
}
