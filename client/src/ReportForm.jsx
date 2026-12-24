import { useState } from 'react';
import { api, REPORT_REASONS } from './api.js';
import { Alert, Done } from './ui.jsx';

export default function ReportForm({ listing }) {
  const [error, setError] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  if (sent) return <Done>Report sent. An administrator will review it.</Done>;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await api(`/listings/${listing.id}/reports`, Object.fromEntries(new FormData(e.target))); setSent(true); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <details className="px-1">
    <summary className="text-sm text-muted underline">Report this listing</summary>
    <form onSubmit={submit} className="card mt-3 space-y-3">
      <label className="label">What is wrong?<select className="field" name="reason" required defaultValue=""><option value="" disabled>Choose…</option>{Object.entries(REPORT_REASONS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      <label className="label">Details (optional)<textarea className="field" name="details" maxLength="500" /></label>
      <Alert>{error}</Alert>
      <button className="btn-danger" disabled={busy}>Send report</button>
    </form>
  </details>;
}
