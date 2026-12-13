import React, { useEffect, useState } from 'react';
import PageIntro from '../../components/PageIntro.jsx';

const columns = {
  users: [
    ['confirmed_bookings', 'Confirmed bookings'],
    ['confirmed_tickets', 'Confirmed tickets'],
    ['cancelled_bookings', 'Cancelled bookings']
  ],
  organizers: [
    ['submitted_events', 'Events submitted'],
    ['published_events', 'Published'],
    ['pending_events', 'Pending review'],
    ['changes_requested', 'Changes requested']
  ]
};

export default function Accounts({ directory, request }) {
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const title = directory === 'users' ? 'Users' : 'Organizers';

  useEffect(() => {
    let active = true;
    request('/admin/' + directory).then(
      result => { if (active) setAccounts(result); },
      failure => { if (active) setError(failure.message); }
    );
    return () => { active = false; };
  }, [directory, request]);

  return <section className="stack">
    <PageIntro variant="directory" title={title} description={directory === 'users'
      ? 'View attendee accounts and booking activity.'
      : 'View organizer accounts and event activity.'} />
    {accounts && <p>{accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</p>}
    {error ? <p className="error" role="alert">{error}</p> : !accounts ? <p role="status">Loading {title.toLowerCase()}…</p>
      : accounts.length === 0 ? <p className="panel">No {title.toLowerCase()} have registered yet.</p> : (
        <div className="booking-table-wrap" tabIndex={0} role="region" aria-label={title + ' accounts'}>
          <table className="booking-table">
            <caption className="sr-only">{title} registered in Event Booking</caption>
            <thead><tr>
              <th scope="col">Account ID</th><th scope="col">Email</th>
              {columns[directory].map(([key, label]) => <th scope="col" key={key}>{label}</th>)}
            </tr></thead>
            <tbody>{accounts.map(account => <tr key={account.id}>
              <th scope="row">#{account.id}</th>
              <td className="account-email">{account.email}</td>
              {columns[directory].map(([key]) => <td key={key}>{account[key]}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      )}
  </section>;
}
