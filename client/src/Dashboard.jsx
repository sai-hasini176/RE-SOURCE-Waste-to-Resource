import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, SELLER_ROLES, STATUSES } from './api.js';
import ListingCard from './ListingCard.jsx';
import { VerifyNotice } from './Account.jsx';
import { LABELS } from './Enquiries.jsx';
import { Alert, Empty, Header, Loading } from './ui.jsx';

export default function Dashboard({ user, roles }) {
  const seller = SELLER_ROLES.includes(user.role);
  const [listings, setListings] = useState(), [enquiries, setEnquiries] = useState(), [needs, setNeeds] = useState(), [error, setError] = useState('');
  useEffect(() => {
    const fail = e => setError(e.message);
    if (seller) api('/my/listings').then(d => setListings(d.listings)).catch(fail);
    api('/enquiries').then(d => setEnquiries(d.enquiries)).catch(fail);
    api('/needs').then(d => setNeeds(d.needs)).catch(fail);
  }, [seller]);

  const count = (list, test = () => true) => list ? list.filter(test).length : '…';
  const stats = [
    ...(seller ? [['Your listings', count(listings), '#your-listings'], [STATUSES.available, count(listings, l => l.status === 'available'), '#your-listings']] : []),
    ['Open enquiries', count(enquiries, e => e.status === 'open'), '/enquiries'],
    ['Accepted enquiries', count(enquiries, e => e.status === 'accepted'), '/enquiries'],
    ...(seller ? [] : [['Saved needs', count(needs), '/needs']]),
  ];
  const at = e => [...e.messages.map(m => m.at), ...e.history.map(h => h.at)].map(t => new Date(t).getTime()).reduce((a, b) => Math.max(a, b), 0);
  const recent = [...enquiries ?? []].sort((a, b) => at(b) - at(a)).slice(0, 4);
  const actions = [...(seller ? [['/listings/new', 'New listing']] : []), ['/market', 'Browse the marketplace'], ['/matches', 'Find matching material'], ['/needs', 'Saved needs'], ['/enquiries', 'Your enquiries'], ...(user.role === 'admin' ? [['/admin', 'Moderation']] : [])];

  return <>
    <Header title={`Hello, ${user.name}`}>{user.role === 'admin' ? 'You are signed in as an administrator.' : roles[user.role]}</Header>
    {user.emailVerified === false && <VerifyNotice />}
    <Alert className="mb-4">{error}</Alert>
    <ul className={`grid grid-cols-2 gap-3 ${stats.length > 3 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>{stats.map(([label, n, to]) => <li key={label}>
      <a href={to} className="lift block h-full rounded-2xl border border-line bg-white p-4"><span className="block text-3xl font-extrabold text-leaf">{n}</span><span className="text-sm text-muted">{label}</span></a></li>)}</ul>

    <div className="mt-6 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
      <section className="card min-w-0">
        <h2>Recent enquiry activity</h2>
        {!enquiries ? <p className="mt-3 text-muted">Loading…</p> : !recent.length ? <p className="mt-3 text-muted">No enquiries yet.</p> :
          <ul className="mt-2 divide-y divide-line">{recent.map(e => <li key={e.id} className="flex flex-wrap items-center gap-2 py-3">
            <Link className="link mr-auto min-w-0 break-words" to="/enquiries">{e.title}</Link><span className="badge">{LABELS[e.status]}</span>
            <span className="w-full text-sm text-muted">{e.role === 'buyer' ? 'To' : 'From'} {e.with}, {new Date(at(e)).toLocaleDateString('en-IN')}</span></li>)}</ul>}
      </section>
      <div className="space-y-4">
        <section className="card"><h2>Quick actions</h2>
          <div className="mt-3 grid gap-2">{actions.map(([to, t], i) => <Link key={to} className={i === 0 ? 'btn' : 'btn-alt'} to={to}>{t}</Link>)}</div></section>
        <section className="card"><h2>Your account</h2>
          <dl className="mt-3 space-y-2 text-sm"><div><dt className="text-muted">Email</dt><dd className="font-semibold break-all">{user.email}</dd></div>
            <div><dt className="text-muted">Email status</dt><dd className="font-semibold">{user.emailVerified === false ? 'Not confirmed' : 'Confirmed'}</dd></div></dl>
          <p className="mt-3 text-sm"><Link className="link" to="/forgot">Reset your password</Link></p></section>
      </div>
    </div>

    {seller && <section id="your-listings" className="mt-10 scroll-mt-24">
      <h2>Your listings</h2>
      <div className="mt-4">{!listings ? <Loading cards={3} /> : !listings.length ? <Empty title="You haven’t listed anything yet" to="/listings/new" action="New listing">Add your first material so buyers can find it.</Empty> :
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{listings.map(l => <ListingCard key={l.id} listing={l} />)}</div>}</div>
    </section>}
  </>;
}
