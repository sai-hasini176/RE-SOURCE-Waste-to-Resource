import { Link } from 'react-router-dom';

// Two arrows closing a loop
export const Mark = ({ className = 'size-7' }) => <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
  <path d="M6.5 14a10 10 0 0 1 17-5.5M23.5 3.5v5.5H18" /><path d="M25.5 18a10 10 0 0 1-17 5.5M8.5 28.5V23H14" />
</svg>;

export const Header = ({ title, children, action }) => <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
  <div className="min-w-0"><h1 className="break-words">{title}</h1>{children && <p className="mt-2 max-w-2xl text-muted">{children}</p>}</div>
  {action}
</div>;

export const Alert = ({ children, className = '' }) => children ? <p role="alert" className={`note note-error ${className}`}>{children}</p> : null;
export const Done = ({ children, className = '' }) => <p role="status" className={`note note-ok ${className}`}>{children}</p>;

export const Loading = ({ cards }) => <div role="status">
  <span className="sr-only">Loading…</span>
  {cards ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: cards }, (_, i) => <div key={i} className="skeleton h-64" />)}</div>
    : <div className="space-y-3"><div className="skeleton h-6 w-1/3" /><div className="skeleton h-28" /></div>}
</div>;

export const Empty = ({ title, children, to, action }) => <div className="rounded-2xl border border-dashed border-sage bg-white/60 px-6 py-10 text-center">
  <Mark className="mx-auto size-8 text-sage" />
  <p className="mt-3 font-semibold text-forest">{title}</p>
  {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p>}
  {to && <Link className="btn-alt mt-4" to={to}>{action}</Link>}
</div>;
