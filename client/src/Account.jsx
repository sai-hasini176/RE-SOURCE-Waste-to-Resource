import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { Alert, Done, Mark } from './ui.jsx';

export const AuthShell = ({ title, children }) => <div className="card mx-auto max-w-md">
  <Mark className="size-8 text-leaf" />
  <h1 className="mt-3 mb-5 text-2xl sm:text-3xl">{title}</h1>
  {children}
</div>;

// The token from an emailed link sits after # so it never reaches a server log
const linkToken = () => new URLSearchParams(window.location.hash.slice(1)).get('token');

function useSubmit(path, onDone) {
  const [error, setError] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  async function send(body) {
    setBusy(true); setError('');
    try { await api(path, body); setDone(true); onDone?.(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  }
  return { error, done, busy, send };
}
const fields = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

export function Forgot() {
  const { error, done, busy, send } = useSubmit('/auth/forgot');
  if (done) return <AuthShell title="Check your email"><Done>If that email has an account, a reset link is on its way. It works for one hour.</Done></AuthShell>;
  return <AuthShell title="Reset your password"><form onSubmit={e => send(fields(e))} className="space-y-4">
    <label className="block">Email<input className="field" name="email" type="email" required autoComplete="email" /></label>
    <Alert>{error}</Alert>
    <button className="btn w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
    <p className="text-center text-sm"><Link className="link" to="/login">Back to sign in</Link></p>
  </form></AuthShell>;
}

export function Reset({ onReset }) {
  const { error, done, busy, send } = useSubmit('/auth/reset', onReset);
  const token = linkToken();
  if (done) return <AuthShell title="Password changed"><Link className="btn w-full" to="/login">Sign in</Link></AuthShell>;
  if (!token) return <AuthShell title="Link needed"><p>This page needs the link from your email.</p><Link className="btn mt-4" to="/forgot">Get a new link</Link></AuthShell>;
  return <AuthShell title="Choose a new password"><form onSubmit={e => send({ ...fields(e), token })} className="space-y-4">
    <label className="block">New password (at least 10 characters)<input className="field" name="password" type="password" required minLength="10" maxLength="72" autoComplete="new-password" /></label>
    <Alert>{error}</Alert>
    <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
  </form></AuthShell>;
}

// A button, not automatic: some mail scanners open links, which would use them up
export function Verify({ onVerified }) {
  const { error, done, busy, send } = useSubmit('/auth/verify', onVerified);
  const token = linkToken();
  if (done) return <AuthShell title="Email confirmed"><Link className="btn w-full" to="/dashboard">Go to your dashboard</Link></AuthShell>;
  if (!token) return <AuthShell title="Link needed"><p>This page needs the link from your email.</p></AuthShell>;
  return <AuthShell title="Confirm your email"><div className="space-y-4">
    <Alert>{error}</Alert>
    <button className="btn" disabled={busy} onClick={() => send({ token })}>Confirm email</button>
  </div></AuthShell>;
}

export function VerifyNotice() {
  const { error, done, busy, send } = useSubmit('/auth/verify/request');
  return <div className="note note-warn mb-6">
    <p className="font-semibold">Your email address isn’t confirmed yet.</p>
    {done ? <p role="status">Link sent. It works for 24 hours.</p>
      : <button className="link mt-1" disabled={busy} onClick={() => send({})}>Send confirmation link</button>}
    <Alert>{error}</Alert>
  </div>;
}
