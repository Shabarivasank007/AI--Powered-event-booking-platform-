import React, { useState } from 'react';
import './schedule-reminder.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

function dayKey(value) {
  const parts = Object.fromEntries(dateFormat.formatToParts(value).map(part => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join('-');
}

export default function ScheduleReminder({ items, attendee = false, onViewBookings }) {
  const [selected, setSelected] = useState('');
  const now = new Date();
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 86400000));
  const days = new Map();
  for (const item of [...items].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    const starts = new Date(item.starts_at);
    if (!Number.isFinite(starts.getTime())) continue;
    const key = dayKey(starts);
    if (attendee ? starts <= now : key < today) continue;
    const prefix = key === today ? 'Today · ' : key === tomorrow ? 'Tomorrow · ' : '';
    if (!days.has(key)) days.set(key, { label: prefix + dayFormat.format(starts), entries: [] });
    days.get(key).entries.push({ ...item, time: timeFormat.format(starts) });
  }
  if (attendee && !days.size) return null;
  const activeDate = days.has(selected) ? selected : '';
  const title = attendee ? 'Your upcoming bookings' : 'Event schedule';

  return <section className="schedule-reminder stack" aria-label={title}>
    <div className="section-heading">
      <div className="schedule-title"><span aria-hidden="true">◷</span><h2>{title}</h2></div>
      {attendee ? <button type="button" className="secondary" onClick={onViewBookings}>My bookings</button>
        : days.size > 0 && <label>Show date
          <select value={activeDate} onChange={event => setSelected(event.target.value)}>
            <option value="">All dates</option>
            {[...days].map(([key, group]) => <option key={key} value={key}>{group.label}</option>)}
          </select>
        </label>}
    </div>
    {!days.size && <p>No scheduled events today or later.</p>}
    {[...days].filter(([key]) => !activeDate || key === activeDate).map(([key, group]) => <div className="schedule-day" key={key}>
      <h3>{group.label}</h3>
      <ul>
        {group.entries.map(item => <li key={item.id}>
          <span className="schedule-time">{item.time}</span>
          <strong>{item.name}</strong>
          <span>{attendee ? [item.venue, 'Booking #' + item.id].filter(Boolean).join(' · ') : item.venue}</span>
        </li>)}
      </ul>
    </div>)}
  </section>;
}
