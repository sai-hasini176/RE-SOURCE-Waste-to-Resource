import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, REPORT_REASONS } from './api.js';
import { Alert, Header, Loading } from './ui.jsx';

const Reason = ({ label, action, onSubmit, busy }) =>
  <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.target).get('reason')); }}>
    <label className="label min-w-0 grow break-words">{label}<input className="field" name="reason" required minLength="5" maxLength="300" /></label>
    <button className="btn-danger" disabled={busy}>{action}</button>
  </form>;

const ACTIONS = { 'user.suspended': 'Account suspended', 'user.restored': 'Account restored', 'listing.hidden': 'Listing hidden', 'listing.restored': 'Listing restored', 'report.dismissed': 'Report dismissed', 'password.reset': 'Password reset', 'login.locked': 'Account locked', 'user.made_admin': 'Made administrator' };

export default function Admin() {
  const [data, setData] = useState(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = () => Promise.all([api('/admin/reports'), api('/admin/listings'), api('/admin/users'), api('/admin/audit')])
    .then(([r, l, u, a]) => setData({ reports: r.reports, listings: l.listings, users: u.users, audit: a.entries })).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  async function patch(path, body) {
    setError(''); setBusy(true);
    try { await api(path, body, 'PATCH'); await load(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  }
  // names for the ids in the log, where they are among the records already loaded
  const nameOf = id => data.users.find(u => u.id === id)?.email ?? data.listings.find(l => l.id === id)?.title ?? `ID ending ${id.slice(-6)}`;
  const suspend = (id, reason) => patch('/admin/users/' + id, { reason });
  return <>
    <Header title="Moderation">Review reports, listings and accounts.</Header>
    <Alert className="mb-4">{error}</Alert>
    {!data ? !error && <Loading /> : <>
      <nav aria-label="Sections" className="flex flex-wrap gap-2">{[['reports', `Open reports (${data.reports.length})`], ['listings', 'Listings'], ['accounts', 'Accounts'], ['audit', 'Audit log']].map(([id, t]) => <a key={id} className="btn-alt" href={'#' + id}>{t}</a>)}</nav>
      <h2 id="reports" className="mt-8 scroll-mt-24">Open reports</h2>
      <p className="mt-1">The newest 100. Hiding the listing or suspending its owner resolves a report.</p>
      {!data.reports.length ? <p className="card mt-3 text-muted">No open reports.</p> : <ul className="card mt-3 divide-y divide-line">{data.reports.map(r => <li key={r.id} className="py-4">
        <Link className="font-semibold break-words underline" to={`/listings/${r.listingId}`}>{r.title}</Link>
        <p className="text-sm break-words text-muted">{REPORT_REASONS[r.reason]}. Listed by {r.owner}, reported by {r.reporter}.</p>
        {r.details && <p className="whitespace-pre-wrap break-words">{r.details}</p>}
        <button className="btn-alt mt-2" disabled={busy} aria-label={`Dismiss report on ${r.title}`} onClick={() => patch('/admin/reports/' + r.id, { status: 'dismissed' })}>Dismiss</button>
        {r.ownerId && !r.ownerSuspended && <Reason busy={busy} label={`Reason for suspending ${r.owner} (they see it)`} action="Suspend account" onSubmit={v => suspend(r.ownerId, v)} />}
      </li>)}</ul>}

      <h2 id="listings" className="mt-10 scroll-mt-24">Listings</h2>
      <p className="mt-1">The newest 100. Hiding a listing also closes its open enquiries.</p>
      <ul className="card mt-3 divide-y divide-line">{data.listings.map(l => <li key={l.id} className="py-4">
        <Link className="font-semibold break-words underline" to={`/listings/${l.id}`}>{l.title}</Link>
        <p className="text-sm break-words text-muted">By {l.supplier}{l.ownerSuspended && ' (account suspended)'}</p>
        {l.hiddenReason
          ? <><p className="break-words">Hidden: {l.hiddenReason}</p><button className="btn mt-2" disabled={busy} aria-label={`Restore ${l.title}`} onClick={() => patch('/admin/listings/' + l.id, { reason: '' })}>Restore</button></>
          : <Reason busy={busy} label={`Reason for hiding ${l.title} (the supplier sees it)`} action="Hide" onSubmit={v => patch('/admin/listings/' + l.id, { reason: v })} />}
      </li>)}</ul>

      <h2 id="accounts" className="mt-10 scroll-mt-24">Accounts</h2>
      <p className="mt-1">The newest 100. Suspending signs the person out, removes their listings from public view and closes their open enquiries.</p>
      <ul className="card mt-3 divide-y divide-line">{data.users.map(u => <li key={u.id} className="py-4">
        <p className="font-semibold break-words">{u.name}</p>
        <p className="text-sm break-all text-muted">{u.email}, {u.role}</p>
        {u.role === 'admin' ? null : u.suspendedReason
          ? <><p className="break-words">Suspended: {u.suspendedReason}</p><button className="btn mt-2" disabled={busy} aria-label={`Restore account ${u.email}`} onClick={() => suspend(u.id, '')}>Restore account</button></>
          : <Reason busy={busy} label={`Reason for suspending ${u.name} (they see it)`} action="Suspend" onSubmit={v => suspend(u.id, v)} />}
      </li>)}</ul>

      <h2 id="audit" className="mt-10 scroll-mt-24">Audit log</h2>
      <p className="mt-1">The newest 200 security actions.</p>
      {!data.audit.length ? <p className="card mt-3 text-muted">Nothing recorded yet.</p> : <div className="card mt-3 overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="text-muted"><tr>{['When', 'Action', 'By', 'On', 'Reason'].map(h => <th key={h} className="py-2 pr-4 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{data.audit.map(a => <tr key={a.id} className="border-t border-line align-top">
          <td className="py-2 pr-4 whitespace-nowrap">{new Date(a.at).toLocaleString('en-IN')}</td><td className="py-2 pr-4">{ACTIONS[a.action] ?? a.action}</td>
          <td className="py-2 pr-4">{a.actor ? nameOf(a.actor) : 'System'}</td><td className="py-2 pr-4">{nameOf(a.target)}</td><td className="py-2 break-words">{a.reason}</td></tr>)}</tbody></table></div>}
    </>}
  </>;
}
