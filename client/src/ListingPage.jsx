import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import EnquiryForm from './EnquiryForm.jsx';
import ReportForm from './ReportForm.jsx';
import { Alert, Loading, Mark } from './ui.jsx';
import { imageUrl, api, price, CONDITIONS, STATUSES, SUPPLY } from './api.js';

export default function ListingPage({ categories, user }) {
  const { id } = useParams(), go = useNavigate(), note = useLocation().state?.note;
  const [listing, setListing] = useState(), [error, setError] = useState('');
  useEffect(() => {
    setListing(undefined); setError('');
    api('/listings/' + id).then(d => setListing(d.listing)).catch(e => setError(e.message));
  }, [id, user?.id]);
  async function remove() {
    if (!window.confirm('Delete this listing and its photos? This cannot be undone.')) return;
    try { await api('/listings/' + id, undefined, 'DELETE'); go('/dashboard'); }
    catch (e) { setError(e.message); }
  }
  if (!listing) return error ? <Alert>{error}</Alert> : <Loading />;
  const l = listing;
  return <article>
    <Alert className="mb-4">{note}</Alert>
    <Alert className="mb-4">{error}</Alert>
    {l.hiddenReason && <p role="status" className="note note-error mb-4">Hidden from the public by an administrator: {l.hiddenReason}</p>}
    <p className="mb-4 text-sm"><Link className="link" to="/market">Back to the marketplace</Link></p>
    <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="min-w-0 space-y-6">
        {l.images.length > 0 ? <div className="grid gap-3 sm:grid-cols-2">{l.images.map((image, i) =>
          <img key={image} src={imageUrl(image)} alt={`${l.title}, photo ${i + 1}`} className={`max-h-[28rem] w-full rounded-2xl border border-line object-cover ${i === 0 ? 'sm:col-span-2' : ''}`} />)}</div>
          : <div className="grid aspect-2/1 place-items-center rounded-2xl bg-mist text-muted"><span className="text-center"><Mark className="mx-auto size-10 text-sage" />No photo</span></div>}
        <section className="card">
          <h2>About this material</h2>
          <p className="mt-2 whitespace-pre-wrap break-words">{l.description}</p>
          {l.specs && <><h3 className="mt-5">Specifications</h3><p className="mt-1 whitespace-pre-wrap break-words">{l.specs}</p></>}
        </section>
      </div>
      <div className="min-w-0 space-y-4">
        <section className="card">
          <span className={`badge ${l.status === 'available' ? 'badge-ok' : 'badge-warn'}`}>{STATUSES[l.status]}</span>
          <h1 className="mt-2 break-words">{l.title}</h1>
          <p className="mt-2 text-3xl font-extrabold text-leaf">{price(l.price)}</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 text-sm">
            {[['Category', categories.find(c => c.slug === l.category)?.name ?? l.category], ['Quantity', `${l.quantity} ${l.unit}`], ['Condition', CONDITIONS[l.condition]], ['Supply', SUPPLY[l.supply] + (l.bulk ? ', bulk lot' : '')],
              ['Area', `${l.city}, ${l.state}`], ['Handover', [l.pickup && 'Pickup', l.delivery && 'Delivery'].filter(Boolean).join(' or ')], ['Supplier', l.supplier]]
              .map(([k, v]) => <div key={k} className="col-span-2 grid grid-cols-subgrid border-t border-line py-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 font-semibold break-words">{v}</dd></div>)}
          </dl>
          {l.mine && <div className="mt-4 flex flex-wrap gap-3"><Link className="btn" to={`/listings/${l.id}/edit`}>Edit listing</Link><button type="button" onClick={remove} className="btn-danger">Delete</button></div>}
        </section>
        {!l.mine && <section className="card"><EnquiryForm key={l.id} listing={l} user={user} /></section>}
        {user && !l.mine && !l.hiddenReason && !l.ownerSuspended && <ReportForm key={'report-' + l.id} listing={l} />}
      </div>
    </div>
  </article>;
}
