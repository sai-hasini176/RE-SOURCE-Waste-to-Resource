import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { Alert, Done } from './ui.jsx';

export default function EnquiryForm({ listing, user }) {
  const [error, setError] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  if (listing.status === 'sold') return <p>This listing has been sold.</p>;
  if (!user) return <p><Link className="link" to="/login">Sign in</Link> to contact the supplier.</p>;
  if (sent) return <Done>Enquiry sent. <Link className="link" to="/enquiries">View your enquiries</Link></Done>;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await api(`/listings/${listing.id}/enquiries`, Object.fromEntries(new FormData(e.target))); setSent(true); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <form onSubmit={submit} >
    <label className="label">Message to the supplier<textarea className="field" name="message" required minLength="2" maxLength="1000" /></label>
    <Alert className="mt-2">{error}</Alert>
    <button className="btn mt-3 w-full" disabled={busy}>{busy ? 'Sending…' : 'Send enquiry'}</button>
  </form>;
}
