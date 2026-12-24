import { useState } from 'react';
import { api, shrinkPhoto } from './api.js';
import { Alert } from './ui.jsx';

const toBase64 = blob => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(',')[1]); reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});

// Sits inside the listing form. Suggests only; the seller chooses whether to apply anything.
export default function Suggestion({ categories }) {
  const [result, setResult] = useState(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [form, setForm] = useState();
  async function ask(e) {
    const f = e.target.form; setForm(f); setBusy(true); setError(''); setResult(undefined);
    try {
      const data = new FormData(f);
      const body = { title: data.get('title'), description: data.get('description') };
      const photo = data.getAll('photos').find(p => p.size);
      if (photo) body.image = await toBase64(await shrinkPhoto(photo));
      setResult((await api('/identify', body)).suggestion);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }
  const name = slug => categories.find(c => c.slug === slug)?.name ?? slug;
  return <section className="rounded-xl border border-sage bg-mist p-4">
    <button type="button" className="btn-alt" onClick={ask} disabled={busy}>{busy ? 'Checking…' : 'Suggest category and uses'}</button>
    <p className="mt-2 text-sm text-muted">Uses your title, description and first chosen photo. Where AI is switched on, these are sent to an outside AI service.</p>
    <div aria-live="polite">
      <Alert className="mt-3">{error}</Alert>
      {result && <div className="enter mt-3 space-y-2 rounded-lg border border-line bg-white p-4">
        <p><span className={`badge ${result.ai ? 'badge-ok' : 'badge-warn'}`}>{result.ai ? 'AI result' : 'Demo rules'}</span></p>
        <p className="font-semibold">{result.ai ? 'AI suggestion. It can be wrong, so check it.' : 'Demo suggestion from keyword rules. This is not AI.'}</p>
        {result.notice && <p className="text-sm">{result.notice}</p>}
        <p className="text-sm">{result.photoUsed ? 'Your photo was examined.' : 'Photos were not examined.'}{result.confidence && ` Stated confidence: ${result.confidence}.`}</p>
        {result.hazards.length > 0 ? <p role="alert" className="note note-error">This looks like restricted material ({result.hazards.join(', ')}), which can’t be listed.</p> : <>
          {result.category ? <p>Category: {name(result.category)}{result.subtype && ` (${result.subtype})`}{' '}
            <button type="button" className="link" onClick={() => { form.elements.category.value = result.category; }}>Use this category</button></p>
            : <p>No category could be suggested.</p>}
          {result.reuse.length > 0 && <><p>Possible uses:</p><ul className="list-disc pl-5">{result.reuse.map(r => <li key={r}>{r}</li>)}</ul></>}
          {result.questions.length > 0 && <><p>Buyers may want to know (add the answers to your description):</p><ul className="list-disc pl-5">{result.questions.map(q => <li key={q}>{q}</li>)}</ul></>}
        </>}
      </div>}
    </div>
  </section>;
}
