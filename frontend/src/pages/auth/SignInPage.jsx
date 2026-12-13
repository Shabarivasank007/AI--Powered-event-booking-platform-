import React, { useState } from 'react';
import { api } from '../../api/client.js';
import artwork from '../../../login_pic.png';
import './sign-in.css';

export default function SignInPage({ onAuthenticated }) {
  const [register, setRegister] = useState(false);
  const [role, setRole] = useState('attendee');
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      onAuthenticated(await api('/auth/' + (register ? 'register' : 'login'), { method: 'POST', body }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function changeMode() {
    setRegister(current => !current);
    setVisiblePassword(false);
    setError('');
  }

  return <main className="evento-signin" aria-labelledby="sign-in-title">
    <div className="evento-signin-art" aria-hidden="true">
      <img src={artwork} alt="" fetchPriority="high" />
    </div>
    <div className="evento-signin-content">
      <header className="evento-signin-header">
        <a className="evento-signin-brand" href="#home" aria-label="Evento home">evento<span>.</span></a>
        <a className="evento-signin-back" href="#home"><span aria-hidden="true">←</span> Back to home</a>
      </header>
      <section className="evento-signin-panel">
        <h1 id="sign-in-title">{register ? 'Create your account' : 'Welcome back'}</h1>
        <p>{register ? 'Get started with Evento.' : 'Sign in to explore events and manage your tickets.'}</p>
        <form className="evento-signin-form" onSubmit={submit}>
          <label>Email address<input required name="email" type="email" autoComplete="email" placeholder="you@example.com" /></label>
          <div className="evento-password">
            <label htmlFor="evento-password">Password</label>
            <div className="evento-password-field">
              <input id="evento-password" required name="password" type={visiblePassword ? 'text' : 'password'}
                minLength={register ? 8 : undefined} maxLength={128}
                autoComplete={register ? 'new-password' : 'current-password'} />
              <button className="quiet" type="button" aria-label={visiblePassword ? 'Hide password' : 'Show password'}
                onClick={() => setVisiblePassword(current => !current)}>{visiblePassword ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          {register && <label>Account type
            <select name="role" value={role} onChange={event => setRole(event.target.value)}>
              <option value="attendee">Attendee</option><option value="organizer">Organizer</option><option value="admin">Admin</option>
            </select>
          </label>}
          {register && role !== 'attendee' && <label>Setup code
            <input key={role} name="signupCode" type="password" autoComplete="off" maxLength={256} required />
          </label>}
          {error && <p role="alert" className="error">{error}</p>}
          <button className="evento-signin-submit" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            {!busy && <span aria-hidden="true">→</span>}
          </button>
        </form>
        {!register && <div className="evento-google-area">
          <div className="evento-signin-divider"><span>or</span></div>
          <button type="button" className="evento-google" disabled aria-describedby="evento-google-note">
            <span className="evento-google-mark" aria-hidden="true">G</span> Continue with Google
          </button>
          <p className="evento-google-note" id="evento-google-note">Google sign-in preview</p>
        </div>}
        <p className="evento-signin-switch">{register ? 'Already have an account?' : 'New to Evento?'}{' '}
          <button className="quiet" type="button" disabled={busy} onClick={changeMode}>
            {register ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </div>
  </main>;
}
