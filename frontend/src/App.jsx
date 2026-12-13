import React, { useState } from 'react';
import { api } from './api/client.js';
import { Events, Bookings } from './pages/attendee/Attendee.jsx';
import Manage from './pages/organizer/Manage.jsx';
import Accounts from './pages/admin/Accounts.jsx';
import EventoHome from './pages/home/EventoHome.jsx';
import SignInPage from './pages/auth/SignInPage.jsx';
import ExploreBackdrop from './pages/attendee/ExploreBackdrop.jsx';

const adminSections = [
  ['events', 'Events & bookings'],
  ['users', 'Users'],
  ['organizers', 'Organizers']
];

function readSession() {
  try { return JSON.parse(sessionStorage.getItem('event-session')); }
  catch { return null; }
}

function isSignInPage() {
  return window.location.hash === '#sign-in';
}

function LoadingIndicator({ pending }) {
  return <div className="evento-loading-status" role="status">
    {pending > 0 && <div className="evento-loading-pill">
      <span className="evento-loading-dot" aria-hidden="true" />
      Loading…
    </div>}
  </div>;
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [page, setPage] = useState('events');
  const [showSignIn, setShowSignIn] = useState(isSignInPage);
  const [backgroundPaused, setBackgroundPaused] = useState(false);
  const [pending, setPending] = useState(0);
  const admin = session?.user.role === 'admin';
  const explore = !admin && page === 'events';
  const request = React.useCallback(async (path, options = {}) => {
    setPending(count => count + 1);
    try {
      return await api(path, { ...options, token: session?.token });
    } finally {
      setPending(count => count - 1);
    }
  }, [session?.token]);
  React.useEffect(() => {
    function syncPublicPage() {
      const signInPage = isSignInPage();
      setShowSignIn(signInPage);
      if (signInPage || window.location.hash === '#home') {
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      }
    }
    window.addEventListener('hashchange', syncPublicPage);
    return () => window.removeEventListener('hashchange', syncPublicPage);
  }, []);
  React.useEffect(() => {
    if (session) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [page, session]);

  function save(value) {
    setSession(value);
    setPage('events');
    if (value) sessionStorage.setItem('event-session', JSON.stringify(value));
    else sessionStorage.removeItem('event-session');
    setShowSignIn(false);
    if (['#home', '#evento-home', '#discover', '#sign-in'].includes(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }

  if (!session) return <>
    <LoadingIndicator pending={pending} />
    {showSignIn ? <SignInPage request={request} onAuthenticated={save} /> : <EventoHome />}
  </>;

  return <>
    <LoadingIndicator pending={pending} />
    {explore && <ExploreBackdrop paused={backgroundPaused} />}
    <header className={'topbar' + (explore ? ' explore-topbar' : '')}>
      <a className="wordmark" href="#" aria-label="Evento home" onClick={() => setPage('events')}>evento<span>.</span></a>
      <nav aria-label="Main navigation">
        {admin ? adminSections.map(([id, label]) => <button key={id}
          className={page === id ? 'active' : 'quiet'} aria-current={page === id ? 'page' : undefined}
          onClick={() => setPage(id)}>{label}</button>) : <>
          <button className={page === 'events' ? 'active' : 'quiet'} aria-current={page === 'events' ? 'page' : undefined} onClick={() => setPage('events')}>Explore</button>
          <button className={page === 'bookings' ? 'active' : 'quiet'} aria-current={page === 'bookings' ? 'page' : undefined} onClick={() => setPage('bookings')}>My bookings</button>
          {session.user.role === 'organizer' && <button className={page === 'manage' ? 'active' : 'quiet'} aria-current={page === 'manage' ? 'page' : undefined} onClick={() => setPage('manage')}>Organizer</button>}
        </>}
        {explore && <button type="button" className="quiet explore-motion-toggle"
          onClick={() => setBackgroundPaused(paused => !paused)}>
          {backgroundPaused ? 'Play background' : 'Pause background'}
        </button>}
        <button className="quiet" onClick={() => save(null)}>Sign out</button>
      </nav>
    </header>
    <main className={'shell workspace-page' + (explore ? ' explore-workspace' : '')} key={page}>
      {admin ? (
        page === 'events' ? <Manage request={request} role={session.user.role} />
          : <Accounts key={page} directory={page} request={request} />
      ) : page === 'manage' ? <Manage request={request} role={session.user.role} /> : page === 'bookings' ? <Bookings request={request} /> : <Events request={request} email={session.user.email} onViewBookings={() => setPage('bookings')} />}
    </main>
  </>;
}
