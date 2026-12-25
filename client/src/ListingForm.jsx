import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Suggestion from './Suggestion.jsx';
import { imageUrl, api, shrinkPhoto, CONDITIONS, STATUSES, SUPPLY, UNITS, SELLER_ROLES } from './api.js';
import { Alert, Empty, Loading } from './ui.jsx';

const MAX_PHOTOS = 5;

export default function ListingForm({ categories, user }) {
  const { id } = useParams(), go = useNavigate();
  const [listing, setListing] = useState(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    setListing(undefined); setError('');
    if (id) api('/listings/' + id).then(d => setListing(d.listing)).catch(e => setError(e.message));
  }, [id, user?.id]);

  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/login" />;
  if (!SELLER_ROLES.includes(user.role)) return <Empty title="Only supplier accounts can create listings" to="/market" action="Browse the marketplace" />;
  if (id && !listing) return error ? <Alert>{error}</Alert> : <Loading />;
  if (id && !listing.mine) return <Empty title="You can only edit your own listings" to="/dashboard" action="Go to your dashboard" />;
  const old = listing ?? {};

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const form = new FormData(e.target);
    const files = form.getAll('photos').filter(f => f.size);
    const data = Object.fromEntries(['title', 'description', 'category', 'unit', 'condition', 'status', 'city', 'state', 'supply', 'specs'].map(k => [k, form.get(k)]));
    Object.assign(data, { quantity: Number(form.get('quantity')), price: Number(form.get('price')), pickup: form.has('pickup'), delivery: form.has('delivery'), bulk: form.has('bulk') });
    try {
      if (files.length + (old.images?.length ?? 0) > MAX_PHOTOS) throw new Error(`A listing can have at most ${MAX_PHOTOS} photos`);
      const photos = [];
      for (const f of files) photos.push(await shrinkPhoto(f)); // fail before anything is saved
      const saved = (await api(id ? '/listings/' + id : '/listings', data, id ? 'PUT' : 'POST')).listing;
      let note;
      try { for (const p of photos) await api(`/listings/${saved.id}/images`, p); }
      catch (err) { note = `The listing was saved, but a photo was not uploaded: ${err.message}. Use Edit to try again.`; }
      go('/listings/' + saved.id, { state: { note } });
    } catch (err) { setError(err.message); setBusy(false); }
  }
  async function removePhoto(image) {
    try { await api(`/listings/${id}/images/${image}`, undefined, 'DELETE'); setListing(l => ({ ...l, images: l.images.filter(i => i !== image) })); }
    catch (e) { setError(e.message); }
  }

  const input = (label, name, props) => <label className="label">{label}<input className="field" name={name} defaultValue={old[name]} required {...props} /></label>;
  const select = (label, name, options, fallback) => <label className="label">{label}
    <select className="field" name={name} required defaultValue={old[name] ?? fallback}>{fallback === '' && <option value="">Choose…</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;

  return <form key={id ?? 'new'} onSubmit={submit} className="mx-auto max-w-2xl space-y-4">
    <h1>{id ? 'Edit listing' : 'New listing'}</h1>
    <p className="note note-warn">Hazardous or regulated material (batteries, chemicals, medical or electronic waste and similar) isn’t allowed.</p>
    <div className="card space-y-4">
    <h2>The material</h2>
    {input('Title', 'title', { minLength: 5, maxLength: 100 })}
    <label className="label">Description (at least 20 characters)<textarea className="field" name="description" rows="5" required minLength="20" maxLength="2000" defaultValue={old.description} /></label>
    <Suggestion categories={categories} />
    {/* remount once categories arrive so the saved choice is selected */}
    <div key={categories.length}>{select('Category', 'category', categories.map(c => [c.slug, c.name]), '')}</div>
    </div>
    <div className="card space-y-4">
    <h2>Quantity and price</h2>
    <div className="grid grid-cols-2 gap-3">{input('Quantity', 'quantity', { type: 'number', min: 0.001, step: 'any' })}{select('Unit', 'unit', UNITS.map(u => [u, u]), 'kg')}</div>
    {input('Price for the whole lot in ₹ (0 if free)', 'price', { type: 'number', min: 0, step: 'any' })}
    {select('How often', 'supply', Object.entries(SUPPLY), 'once')}
    <p className="text-sm text-muted">For weekly or monthly supply, give the quantity and price for each delivery.</p>
    <label className="check"><input type="checkbox" name="bulk" defaultChecked={old.bulk} />This is a bulk lot</label>
    <label className="label">Specifications (optional: grade, size, moisture, packing)<textarea className="field" name="specs" rows="3" maxLength="500" defaultValue={old.specs} /></label>
    {select('Condition', 'condition', Object.entries(CONDITIONS), '')}
    {select('Availability', 'status', Object.entries(STATUSES), 'available')}
    </div>
    <div className="card space-y-4">
    <h2>Location, handover and photos</h2>
    <div className="grid gap-3 sm:grid-cols-2">{input('City or town', 'city', { minLength: 2, maxLength: 60 })}{input('State', 'state', { minLength: 2, maxLength: 60 })}</div>
    <p className="text-sm text-muted">Everyone can see this. Don’t put your address or phone number anywhere in the listing.</p>
    <fieldset className="flex flex-wrap gap-x-6 gap-y-2"><legend className="mb-1 text-sm font-semibold">Handover</legend>
      <label className="check"><input type="checkbox" name="pickup" defaultChecked={old.pickup ?? true} />Buyer picks up</label>
      <label className="check"><input type="checkbox" name="delivery" defaultChecked={old.delivery} />I can deliver</label></fieldset>
    {old.images?.length > 0 && <div className="grid grid-cols-3 gap-3">{old.images.map((image, i) =>
      <div key={image}><img src={imageUrl(image)} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
        <button type="button" className="mt-1 text-sm font-semibold text-danger underline" onClick={() => removePhoto(image)}>Remove photo {i + 1}</button></div>)}</div>}
    <label className="label">Add photos (up to {MAX_PHOTOS})<input className="field" type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple /></label>
    </div>
    <Alert>{error}</Alert>
    <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save listing'}</button>
  </form>;
}
