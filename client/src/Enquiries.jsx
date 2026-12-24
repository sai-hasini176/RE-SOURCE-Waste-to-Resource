import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { Alert, Empty, Header, Loading } from './ui.jsx';

const TONE = { open: 'badge-warn', accepted: 'badge-ok', declined: 'badge-danger', closed: '' };

export const LABELS = { open: 'Waiting for the supplier', accepted: 'Accepted', declined: 'Declined', closed: 'Closed' };

function Thread({ enquiry: e, onChange }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function act(path, body, method, form) {
    setBusy(true); setError('');
    try { onChange((await api(`/enquiries/${e.id}${path}`, body, method)).enquiry); form?.reset(); }
    catch (err) { setError(err.message); }
    setBusy(false);
  }
  const button = (status, text) => <button disabled={busy} className={status === 'accepted' ? 'btn-alt' : 'link'} type="button" onClick={() => act('', { status }, 'PATCH')}>{text}</button>;
  const live = e.status === 'open' || e.status === 'accepted';
  return <li className="card">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 break-words"><Link className="hover:underline" to={'/listings/' + e.listingId}>{e.title}</Link></h2><span className={`badge ${TONE[e.status]}`}>{LABELS[e.status]}</span></div>
    <p className="text-sm text-muted">{e.role === 'buyer' ? 'To supplier' : 'From buyer'} {e.with}</p>
    <ul className="mt-3 space-y-2">{e.messages.map((m, i) =>
      <li key={i} className={`rounded-xl border border-line p-3 ${m.mine ? 'ml-6 bg-mist sm:ml-16' : 'mr-6 bg-white sm:mr-16'}`}>
        <p className="text-xs text-muted">{m.mine ? 'You' : e.with}, {new Date(m.at).toLocaleString('en-IN')}</p>
        <p className="whitespace-pre-wrap break-words">{m.text}</p></li>)}</ul>
    <details className="mt-3 text-sm text-muted"><summary>History</summary>
      {e.history.map((h, i) => <p key={i}>{h.status === 'open' ? 'Sent' : LABELS[h.status]} by {h.mine ? 'you' : e.with}, {new Date(h.at).toLocaleString('en-IN')}</p>)}</details>
    <Alert className="mt-3">{error}</Alert>
    {live && <form className="mt-3" onSubmit={ev => { ev.preventDefault(); act('/messages', Object.fromEntries(new FormData(ev.target)), 'POST', ev.target); }}>
      <label className="label">Reply<textarea className="field" name="message" required minLength="2" maxLength="1000" /></label>
      <div className="mt-2 flex flex-wrap items-center gap-4"><button className="btn" disabled={busy}>Send reply</button>
        {e.status === 'open' && e.role === 'supplier' && <>{button('accepted', 'Accept')}{button('declined', 'Decline')}</>}
        {button('closed', 'Close enquiry')}</div>
    </form>}
  </li>;
}

export default function Enquiries() {
  const [items, setItems] = useState(), [error, setError] = useState('');
  useEffect(() => { api('/enquiries').then(d => setItems(d.enquiries)).catch(e => setError(e.message)); }, []);
  const change = next => setItems(list => list.map(e => e.id === next.id ? next : e));
  return <>
    <Header title="Enquiries">Conversations between buyers and suppliers about listings.</Header>
    {error ? <Alert>{error}</Alert> : !items ? <Loading />
      : items.length === 0 ? <Empty title="No enquiries yet" to="/market" action="Find a material">Message a supplier from any listing.</Empty>
      : <ul className="space-y-4">{items.map(e => <Thread key={e.id} enquiry={e} onChange={change} />)}</ul>}
  </>;
}
