import { lazy, Suspense } from 'react';
import { NavLink, Route, Routes, Link } from 'react-router-dom';
import { useStore } from './stores/store';
import { needsBackupReminder } from './lib/listLogic';

const HomePage = lazy(() => import('./pages/HomePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const DetailPage = lazy(() => import('./pages/DetailPage'));
const ListsPage = lazy(() => import('./pages/ListsPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const SeasonalPage = lazy(() => import('./pages/SeasonalPage'));

const NAV = [
  { to: '/', label: 'Discover', end: true },
  { to: '/search', label: 'Search', end: false },
  { to: '/calendar', label: 'Calendar', end: false },
  { to: '/seasonal', label: 'Seasonal', end: false },
  { to: '/lists', label: 'My Lists', end: false },
  { to: '/dashboard', label: 'Dashboard', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

export default function App() {
  const entries = useStore((s) => s.entries);
  const lastExportAt = useStore((s) => s.settings.lastExportAt);
  const showReminder = needsBackupReminder(entries, lastExportAt);
  return (
    <div className="flex min-h-dvh flex-col bg-base-100 text-base-content">
      <header className="navbar sticky top-0 z-40 border-b border-base-300 bg-base-100/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-2">
          <Link to="/" className="btn btn-ghost text-lg font-bold">Dave's Anime Tracker</Link>
          <nav className="ml-auto hidden gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `btn btn-sm ${isActive ? 'btn-primary' : 'btn-ghost'}`}>{n.label}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-10">
        {showReminder && (
          <div role="alert" className="alert alert-warning alert-soft mb-5">
            <span>Your list ({entries.length} entries) lives only in this browser{lastExportAt ? ' and your last backup is over 30 days old' : ' and has never been backed up'}.</span>
            <Link to="/settings" className="btn btn-sm btn-warning">Export a backup</Link>
          </div>
        )}
        <Suspense fallback={<div className="space-y-3"><div className="skeleton h-8 w-1/3" /><div className="skeleton h-48 w-full" /></div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/anime/:id" element={<DetailPage />} />
            <Route path="/lists" element={<ListsPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/seasonal" element={<SeasonalPage />} />
            <Route path="*" element={<div className="py-16 text-center"><p className="text-2xl font-bold">Page not found</p><Link className="btn btn-primary mt-4" to="/">Back to Discover</Link></div>} />
          </Routes>
        </Suspense>
      </main>
      <footer className="border-t border-base-300 py-4 pb-24 text-center text-sm opacity-60 md:pb-4">
        Data from <a className="link" href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a> · Your lists never leave this browser
      </footer>
      <nav className="dock dock-sm fixed bottom-0 z-40 border-t border-base-300 bg-base-100 md:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => isActive ? 'dock-active' : ''}>
            <span className="dock-label">{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
