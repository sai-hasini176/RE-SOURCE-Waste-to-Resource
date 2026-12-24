import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, SELLER_ROLES } from './api.js';
import { Alert, Empty, Header, Loading } from './ui.jsx';

const area = n => [n.city, n.state].filter(Boolean).join(', ');

export default function Needs({ categories, user }) {
  const seller = SELLER_ROLES.includes(user.role);
  const [needs, setNeeds] = useState(), [demand, setDemand] = useState([]), [error, setError] = useState('');
  useEffect(() => {
    api('/needs').then(d => setNeeds(d.needs)).catch(e => setError(e.message));
    if (seller) api('/demand').then(d => setDemand(d.demand)).catch(e => setError(e.message));
  }, [seller]);
  const remove = id => api('/needs/' + id, undefined, 'DELETE').then(() => setNeeds(list => list.filter(n => n.id !== id))).catch(e => setError(e.message));
  return <>
    <Header title="Saved needs" action={<Link className="btn" to="/matches">New search</Link>}>Material searches you have saved.</Header>
    <Alert className="mb-4">{error}</Alert>
    {!needs ? <Loading /> : !needs.length ? <Empty title="Nothing saved yet" to="/matches" action="Search for a material">Run a search, then save it.</Empty>
      : <ul className="card divide-y divide-line">{needs.map(n => <li key={n.id} className="flex flex-wrap items-center gap-4 py-3">
        <Link className="link mr-auto min-w-0 break-words" to={'/matches?' + new URLSearchParams(Object.entries(n).filter(([k]) => k !== 'id'))}>
          {[categories.find(c => c.slug === n.category)?.name ?? n.category, n.keyword, n.quantity && `${n.quantity} ${n.unit}`, area(n)].filter(Boolean).join(', ')}</Link>
        <button type="button" className="btn-danger" onClick={() => remove(n.id)}>Delete</button></li>)}</ul>}
    {seller && <>
      <h2 className="mt-10">Buyers looking for what you list</h2>
      <p className="mt-2 text-sm text-muted">Buyers are anonymous here. They can contact you from your listing.</p>
      {!demand.length ? <p className="card mt-3 text-muted">No saved needs match your available listings yet.</p> : demand.map(d => <section key={d.listingId} className="card mt-4">
        <h3 className="font-semibold break-words"><Link to={'/listings/' + d.listingId}>{d.title}</Link></h3>
        <ul className="text-sm">{d.matches.map((m, i) => <li key={i}>{m.score}% match: wants {m.quantity ? `${m.quantity} ${m.unit}` : 'an unstated quantity'}{area(m) && ` near ${area(m)}`}</li>)}</ul></section>)}
    </>}
  </>;
}
