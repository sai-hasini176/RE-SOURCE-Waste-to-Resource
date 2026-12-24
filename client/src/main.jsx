import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import './styles.css';
import { api } from './api.js';
import Market from './Market.jsx';
import ListingPage from './ListingPage.jsx';
import ListingForm from './ListingForm.jsx';
import Dashboard from './Dashboard.jsx';
import Enquiries from './Enquiries.jsx';
import Needs from './Needs.jsx';
import Admin from './Admin.jsx';
import Matches from './Matches.jsx';
import Home from './Home.jsx';
import { Forgot, Reset, Verify, AuthShell } from './Account.jsx';
import { Alert, Empty, Loading, Mark } from './ui.jsx';

const ROLES = { supplier: 'I have waste to give or sell', buyer: 'I buy materials for my business', industrial: 'I run a factory or processing unit', entrepreneur: 'I’m looking for a business idea' };
function AuthForm({ register, onUser }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), go = useNavigate();
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onUser((await api(register ? '/auth/register' : '/auth/login', Object.fromEntries(new FormData(e.target)))).user); go('/dashboard'); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <AuthShell title={register ? 'Create your account' : 'Sign in to RE:SOURCE'}>
    <form onSubmit={submit} className="space-y-4">
      {register && <label className="label">Name<input className="field" name="name" required minLength="2" autoComplete="name" /></label>}
      <label className="label">Email<input className="field" name="email" type="email" required autoComplete="email" /></label>
      <label className="label">Password{register && ' (at least 10 characters)'}<input className="field" name="password" type="password" required minLength={register ? 10 : 1} maxLength="72" autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {register && <fieldset><legend className="text-sm font-semibold">What brings you here?</legend>{Object.entries(ROLES).map(([v, t]) =>
        <label key={v} className="mt-2 flex cursor-pointer gap-3 rounded-lg border border-line bg-white p-3 transition-colors hover:border-sage has-checked:border-leaf has-checked:bg-mist"><input type="radio" name="role" value={v} required />{t}</label>)}</fieldset>}
      <Alert>{error}</Alert>
      {!register && <p className="text-sm"><Link className="link" to="/forgot">Forgot your password?</Link></p>}
      <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      <p className="text-center text-sm text-muted">{register ? 'Already registered? ' : 'New here? '}<Link className="link" to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
    </form>
  </AuthShell>;
}

const LINKS = [['/market', 'Marketplace'], ['/industrial', 'Industrial'], ['/matches', 'Match']];

function Nav({ user, onLogout }) {
  const [open, setOpen] = useState(false), { pathname } = useLocation();
  // close the phone menu and start each new page at the top
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return <header className="sticky top-0 z-20 bg-forest text-white">
    <nav aria-label="Main" className="wrap flex flex-wrap items-center gap-1 py-3">
      <Link to="/" className="mr-auto flex items-center gap-2 text-xl font-extrabold tracking-tight"><Mark className="size-6 text-sage" />RE:SOURCE</Link>
      <button type="button" className="rounded-md border border-white/30 px-3 py-1.5 text-sm font-semibold md:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
      <div id="menu" className={`${open ? 'flex' : 'hidden'} w-full flex-col gap-1 pt-2 md:flex md:w-auto md:flex-row md:items-center md:pt-0`}>
        {LINKS.map(([to, t]) => <NavLink key={to} to={to} className="nav-link">{t}</NavLink>)}
        {user ? <>
          <NavLink to="/dashboard" className="nav-link">Dashboard</NavLink>
          {user.role === 'admin' && <NavLink to="/admin" className="nav-link">Admin</NavLink>}
          <button type="button" onClick={onLogout} className="nav-link text-left">Sign out</button>
        </> : <>
          <NavLink to="/login" className="nav-link">Sign in</NavLink>
          <Link to="/register" className="rounded-md bg-ivory px-4 py-2 font-semibold text-forest transition-colors hover:bg-white">Register</Link>
        </>}
      </div>
    </nav>
  </header>;
}

const Footer = () => <footer className="border-t border-line bg-white">
  <div className="wrap flex flex-wrap items-start justify-between gap-6 py-8 text-sm">
    <div><p className="flex items-center gap-2 text-lg font-extrabold text-forest"><Mark className="size-5 text-leaf" />RE:SOURCE</p>
      <p className="mt-1 text-muted">Waste to Resource. Reimagined.</p></div>
    <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">{LINKS.map(([to, t]) => <Link key={to} to={to} className="text-muted hover:text-forest">{t}</Link>)}</nav>
    <p className="w-full text-muted">Listing details come from suppliers and are not verified by RE:SOURCE. Hazardous and regulated materials are not allowed.</p>
  </div>
</footer>;

// Each page fades in once; the home page sets its own full-width sections
function Page({ children }) {
  const { pathname } = useLocation();
  return pathname === '/' ? children : <div key={pathname} className="wrap enter py-8 sm:py-12">{children}</div>;
}

function App() {
  const [user, setUser] = useState(undefined), [error, setError] = useState('');
  useEffect(() => { api('/auth/me').then(d => setUser(d.user)).catch(() => setUser(null)); }, []);
  const [categories, setCategories] = useState([]);
  useEffect(() => { api('/categories').then(d => setCategories(d.categories)).catch(e => setError(e.message)); }, []);
  const logout = () => api('/auth/logout', {}).then(() => { setUser(null); setError(''); }).catch(e => setError(e.message));
  return <BrowserRouter>
    <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-white focus:p-3">Skip to content</a>
    <div className="flex min-h-screen flex-col">
    <Nav user={user} onLogout={logout} />
    <main id="content" className="flex-1">
      {error && <div className="wrap pt-4"><Alert>{error}</Alert></div>}
      <Page>
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/login" element={<AuthForm key="in" onUser={setUser} />} />
        <Route path="/register" element={<AuthForm key="up" register onUser={setUser} />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset onReset={() => setUser(null)} />} />
        <Route path="/verify" element={<Verify onVerified={() => setUser(u => u && { ...u, emailVerified: true })} />} />
        <Route path="/dashboard" element={user === undefined ? <Loading /> : user ? <Dashboard user={user} roles={ROLES} /> : <Navigate to="/login" />} />
        <Route path="/enquiries" element={user === undefined ? <Loading /> : user ? <Enquiries /> : <Navigate to="/login" />} />
        <Route path="/needs" element={user === undefined ? <Loading /> : user ? <Needs categories={categories} user={user} /> : <Navigate to="/login" />} />
        <Route path="/admin" element={user === undefined ? <Loading /> : user?.role === 'admin' ? <Admin /> : <Navigate to="/" />} />
        <Route path="/market" element={<Market key="all" categories={categories} />} />
        <Route path="/industrial" element={<Market key="industrial" categories={categories} industrial />} />
        <Route path="/matches" element={<Matches categories={categories} user={user} />} />
        <Route path="/listings/new" element={<ListingForm key="new" categories={categories} user={user} />} />
        <Route path="/listings/:id" element={<ListingPage categories={categories} user={user} />} />
        <Route path="/listings/:id/edit" element={<ListingForm key="edit" categories={categories} user={user} />} />
        <Route path="*" element={<Empty title="Page not found" to="/" action="Go to the home page" />} />
      </Routes>
      </Page>
    </main>
    <Footer />
    </div>
  </BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
