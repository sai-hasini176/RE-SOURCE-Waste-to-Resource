import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, CONDITIONS, UNITS } from './api.js';
import ListingCard from './ListingCard.jsx';
import { Alert, Empty, Header, Loading } from './ui.jsx';

export default function Matches({ categories, user }) {
  const [saved, setSaved] = useState('');
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(), [error, setError] = useState('');
  const query = params.toString();
  useEffect(() => {
    let current = true;
    setResult(undefined); setError(''); setSaved('');
    if (query) api('/matches?' + query).then(d => current && setResult(d)).catch(e => current && setError(e.message));
    return () => { current = false; };
  }, [query]);
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries([...new FormData(e.target)].filter(([, v]) => v));
    if (!data.quantity) delete data.unit;
    setParams(data);
  }
  const value = k => params.get(k) ?? '';
  const input = (label, name, props) => <label className="label">{label}<input className="field" name={name} defaultValue={value(name)} {...props} /></label>;
  const select = (label, name, options, empty) => <label className="label">{label}<select className="field" name={name} defaultValue={value(name)} required={name === 'category'}>
    <option value="">{empty}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  return <>
    <Header title="Find matching material">Only the category is required. Listings are scored by fixed rules (not AI) on what you fill in, plus whether they’re available.</Header>
    <form key={query + categories.length} onSubmit={submit} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {select('Category', 'category', categories.map(c => [c.slug, c.name]), 'Choose…')}
      {input('Material word, e.g. husk', 'keyword', { maxLength: 60 })}
      {input('Quantity needed', 'quantity', { type: 'number', min: 0.001, step: 'any' })}
      {select('Unit', 'unit', UNITS.map(u => [u, u]), 'Choose…')}
      {input('Budget for a lot (₹)', 'budget', { type: 'number', min: 0, step: 'any' })}
      {select('Condition', 'condition', Object.entries(CONDITIONS), 'Any')}
      {input('City or town', 'city', { maxLength: 60 })}
      {input('State', 'state', { maxLength: 60 })}
      {select('Handover', 'handover', [['pickup', 'I can pick up'], ['delivery', 'I need delivery']], 'Either')}
      <button className="btn sm:col-span-2 lg:col-span-3">Find matches</button>
    </form>
    {user && query && result && <p className="note note-ok mt-4" role="status">{saved || <><button type="button" className="link mr-1" onClick={() => api('/needs', Object.fromEntries(params)).then(() => setSaved('Saved. See it under Saved needs on your dashboard.')).catch(e => setSaved(e.message))}>Save this need</button> Suppliers can see the quantity and area, not your name or budget.</>}</p>}
    <div className="mt-8" aria-live="polite">
      {error ? <Alert>{error}</Alert> : !query ? null : !result ? <Loading /> : <>
        {!result.matches.length && <Empty title="No open listings in this category yet" to="/market" action="Browse the marketplace">Save this need so suppliers can see the demand.</Empty>}
        {result.matches.length > 0 && <p className="text-sm text-muted">Scores compare listing details with what you entered. Location is matched by city and state name, not distance. Supplier claims aren’t verified.</p>}
        {result.truncated && <p className="text-sm text-muted">Only the newest 500 listings in this category were scored.</p>}
        <ol className="mt-4 space-y-4">{result.matches.map(m => <li key={m.listing.id} className="card grid items-start gap-5 sm:grid-cols-[14rem_1fr]">
          <ListingCard listing={m.listing} />
          <div className="min-w-0"><p className="text-2xl font-extrabold text-leaf">{m.score}% match</p>
            <div className="mt-2 h-2 rounded-full bg-mist" aria-hidden="true"><div className="h-full rounded-full bg-leaf" style={{ width: `${m.score}%` }} /></div>
            <h3 className="mt-4 text-sm">Why this listing</h3>
            <ul className="mt-2 space-y-1.5 text-sm">{m.factors.map(f => <li key={f.name} className="flex gap-2">
              <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-extrabold ${f.fit === 1 ? 'bg-ok-soft text-leaf' : f.fit === 0 ? 'bg-danger-soft text-danger' : f.fit === null ? 'bg-mist text-muted' : 'bg-warn-soft text-warn'}`}>{f.fit === 1 ? '✓' : f.fit === 0 ? '✗' : f.fit === null ? '?' : '~'}</span>
              <span className="sr-only">{f.fit === 1 ? 'Meets: ' : f.fit === 0 ? 'Does not meet: ' : f.fit === null ? 'Not compared: ' : 'Partly meets: '}</span><span>{f.reason}</span></li>)}</ul>
          </div></li>)}</ol>
      </>}
    </div>
  </>;
}
