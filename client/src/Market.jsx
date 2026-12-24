import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, CONDITIONS, SUPPLY } from './api.js';
import ListingCard from './ListingCard.jsx';
import { Alert, Empty, Header, Loading } from './ui.jsx';

export default function Market({ categories, industrial }) {
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(), [error, setError] = useState('');
  const query = new URLSearchParams([...params, ...(industrial ? [['industrial', '1']] : [])]).toString();
  useEffect(() => {
    let current = true; // ignore answers to older searches
    setResult(undefined); setError('');
    api('/listings?' + query).then(d => current && setResult(d)).catch(e => current && setError(e.message));
    return () => { current = false; };
  }, [query]);
  function search(e) {
    e.preventDefault();
    setParams(Object.fromEntries([...new FormData(e.target)].filter(([, v]) => v)));
  }
  const goTo = page => setParams({ ...Object.fromEntries(params), page });
  const value = k => params.get(k) ?? '';
  const [open, setOpen] = useState(false); // filters are folded away on phones
  const filtered = [...params.keys()].some(k => k !== 'page');
  return <>
    <Header title={industrial ? 'Industrial exchange' : 'Marketplace'} action={<Link className="btn-alt" to="/matches">Find matching material</Link>}>
      {industrial ? 'Bulk lots and weekly or monthly supply.' : 'Materials listed by suppliers, ready for a second use.'}</Header>
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_1fr]">
    <div>
    <button type="button" className="btn-alt w-full lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide filters' : 'Search and filter'}</button>
    <form key={query + categories.length} onSubmit={search} className={`card ${open ? 'mt-3 grid' : 'hidden'} gap-3 sm:grid-cols-2 lg:mt-0 lg:grid lg:grid-cols-1`}>
      <label className="label sm:col-span-2 lg:col-span-1">Search<input className="field" type="search" name="q" maxLength="80" defaultValue={value('q')} /></label>
      <label className="label">Category<select className="field" name="category" defaultValue={value('category')}><option value="">All</option>{categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
      <label className="label">How often<select className="field" name="supply" defaultValue={value('supply')}><option value="">Any</option>{Object.entries(SUPPLY).filter(([v]) => !industrial || v !== 'once').map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      <label className="label">Condition<select className="field" name="condition" defaultValue={value('condition')}><option value="">Any</option>{Object.entries(CONDITIONS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      <label className="label">City<input className="field" name="city" maxLength="60" defaultValue={value('city')} /></label>
      <label className="label">Highest price (₹)<input className="field" name="maxPrice" type="number" min="0" step="any" defaultValue={value('maxPrice')} /></label>
      <label className="label">Sort by<select className="field" name="sort" defaultValue={value('sort')}><option value="">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label>
      <label className="check self-end py-2"><input type="checkbox" name="free" value="1" defaultChecked={!!value('free')} />Free only</label>
      <button className="btn sm:col-span-2 lg:col-span-1">Search</button>
      {filtered && <button type="button" className="link text-sm" onClick={() => setParams({})}>Clear filters</button>}
    </form>
    </div>
    <div className="min-w-0" aria-live="polite">
      {error ? <Alert>{error}</Alert> : !result ? <Loading cards={6} /> : <>
        <p className="text-sm text-muted">{result.total} {result.total === 1 ? 'listing' : 'listings'}</p>
        {result.total === 0 && <div className="mt-3"><Empty title="Nothing matches yet">Try fewer filters, or check back later.</Empty></div>}
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{result.listings.map(l => <ListingCard key={l.id} listing={l} />)}</div>
        {result.pages > 1 && <nav aria-label="Pages" className="mt-6 flex items-center gap-4">
          <button className="btn-alt" disabled={result.page <= 1} onClick={() => goTo(result.page - 1)}>Previous</button>
          <span>Page {result.page} of {result.pages}</span>
          <button className="btn-alt" disabled={result.page >= result.pages} onClick={() => goTo(result.page + 1)}>Next</button>
        </nav>}
      </>}
    </div>
    </div>
  </>;
}
