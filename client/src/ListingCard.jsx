import { Link } from 'react-router-dom';
import { Mark } from './ui.jsx';
import { imageUrl, price, STATUSES, SUPPLY } from './api.js';

export default function ListingCard({ listing: l }) {
  return <Link to={`/listings/${l.id}`} className="lift flex flex-col overflow-hidden rounded-2xl border border-line bg-white">
    {l.images[0]
      ? <img src={imageUrl(l.images[0])} alt="" loading="lazy" className="aspect-4/3 w-full object-cover" />
      : <div className="grid aspect-4/3 place-items-center bg-mist text-sm text-muted"><span className="text-center"><Mark className="mx-auto size-8 text-sage" />No photo</span></div>}
    <div className="p-4">
      <h2 className="text-base font-semibold break-words sm:text-lg">{l.title}</h2>
      <p className="mt-1 text-lg font-extrabold text-leaf">{price(l.price)}</p>
      <p className="text-sm text-muted">{l.quantity} {l.unit} in {l.city}, {l.state}</p>
      <p className="mt-3 flex flex-wrap gap-1.5">
        <span className={`badge ${l.status === 'available' ? 'badge-ok' : 'badge-warn'}`}>{STATUSES[l.status]}</span>
        {l.bulk && <span className="badge">Bulk lot</span>}{l.supply !== 'once' && <span className="badge">{SUPPLY[l.supply]}</span>}
      </p>
      {l.hiddenReason && <p className="mt-2"><span className="badge badge-danger">Hidden by an administrator</span></p>}
    </div>
  </Link>;
}
