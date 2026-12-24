import { Link } from 'react-router-dom';
import { Mark } from './ui.jsx';

const LOOPS = [['Coconut husks', 'Coir rope and growing media'], ['Old newspapers', 'Paper packaging'], ['Textile scraps', 'Bags and accessories'], ['Rice husk', 'Fuel briquettes']];
const STEPS = [
  ['List what you no longer need', 'Add photos, quantity, condition, area and price, or mark it free.'],
  ['Find what you can use', 'Search the marketplace, or describe your need and compare scored matches.'],
  ['Talk and agree', 'Send an enquiry. The supplier can reply, accept or decline it.'],
];
const FEATURES = [
  ['Material suggestions', 'Get a suggested category and possible uses while you write a listing. Each result says whether it came from AI or from keyword rules.'],
  ['Matching you can read', 'Every score lists its reasons: quantity, budget, condition, area, handover and availability.'],
  ['Industrial exchange', 'Bulk lots and weekly or monthly supply for factories and processing units.'],
  ['Saved needs', 'Buyers save a search. Suppliers see the demand without seeing the buyer’s name or budget.'],
  ['Enquiries in one place', 'Messages and status for each listing stay together.'],
  ['Moderation', 'Users can report listings. Administrators can hide listings and suspend accounts.'],
];

export default function Home({ user }) {
  return <>
    <section className="bg-forest text-white">
      <div className="wrap grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.15fr_1fr]">
        <div className="enter">
          <h1 className="text-5xl leading-[1.05] text-white sm:text-6xl">Waste to Resource. Reimagined.</h1>
          <p className="mt-6 max-w-xl text-lg text-white/85">RE:SOURCE connects the people and businesses who generate waste with those who can reuse or repurpose it.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn border-ivory bg-ivory text-forest hover:border-white hover:bg-white" to={user ? '/dashboard' : '/register'}>{user ? 'Go to your dashboard' : 'Create your account'}</Link>
            <Link className="btn border-white/40 bg-transparent hover:border-white hover:bg-white/10" to="/market">Browse the marketplace</Link>
          </div>
        </div>
        <div className="enter rounded-3xl bg-ivory p-5 text-ink sm:p-6">
          <h2 className="text-lg">What one business discards, another can use</h2>
          <ul className="mt-4 space-y-3">{LOOPS.map(([from, to]) => <li key={from} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-line bg-white p-3 text-sm sm:text-base">
            <span className="text-muted">{from}</span><Mark className="size-5 text-sage" /><span className="font-semibold text-leaf"><span className="sr-only">can become </span>{to}</span></li>)}</ul>
          <p className="mt-3 text-xs text-muted">Examples of possible reuse, not current listings.</p>
        </div>
      </div>
    </section>

    <section className="wrap py-14 sm:py-20">
      <h2>How an exchange happens</h2>
      <ol className="mt-6 grid gap-4 md:grid-cols-3">{STEPS.map(([t, d], i) => <li key={t} className="border-t-4 border-sage pt-4">
        <span className="text-3xl font-extrabold text-leaf" aria-hidden="true">{i + 1}</span>
        <h3 className="mt-2 text-lg">{t}</h3><p className="mt-1 text-muted">{d}</p></li>)}</ol>
    </section>

    <section className="bg-mist py-14 sm:py-20">
      <div className="wrap">
        <h2>What the platform does</h2>
        <dl className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map(([t, d]) => <div key={t} className="border-t border-sage py-5">
          <dt className="text-lg font-semibold text-forest">{t}</dt><dd className="mt-1 text-muted">{d}</dd></div>)}</dl>
      </div>
    </section>

    <section className="wrap py-14 text-center sm:py-20">
      <h2>Have something to pass on, or looking for material?</h2>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link className="btn" to={user ? '/dashboard' : '/register'}>{user ? 'Go to your dashboard' : 'Create your account'}</Link>
        <Link className="btn-alt" to="/matches">Find matching material</Link>
      </div>
    </section>
  </>;
}
