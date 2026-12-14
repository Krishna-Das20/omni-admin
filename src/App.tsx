import { NavLink, Navigate, Route, Routes } from 'react-router';
import logo from './omni-logo.svg';
import { AnnouncementPage } from './screens/AnnouncementPage';
import { Announcements } from './screens/Announcements';
import { EventPage } from './screens/EventPage';
import { Events } from './screens/Events';
import { SignIn } from './screens/SignIn';
import { Societies } from './screens/Societies';
import { SponsorPage } from './screens/SponsorPage';
import { Sponsors } from './screens/Sponsors';
import { useSession } from './session';
import { Button } from './ui';

export function App() {
  const { me, signOut } = useSession();
  if (!me) return <SignIn />;
  const isAdmin = me.role === 'admin';
  return (
    <div className="app">
      <header className="top">
        <img src={logo} alt="Omni" width="96" height="33" />
        {/* A society admin has one screen, so there is nothing to switch. */}
        {isAdmin && (
          <nav aria-label="Main">
            <NavLink to="/announcements">Announcements</NavLink>
            <NavLink to="/events">Events</NavLink>
            <NavLink to="/sponsors">Sponsors</NavLink>
            <NavLink to="/societies">Societies</NavLink>
          </nav>
        )}
        <div className="who">
          <p>
            <strong>{me.society?.name ?? 'Omni admin'}</strong>
            <span>{me.email}</span>
          </p>
          <Button look="quiet" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/announcements/:id" element={<AnnouncementPage />} />
          {isAdmin && (
            <>
              <Route path="/events" element={<Events />} />
              <Route path="/events/:id" element={<EventPage />} />
              <Route path="/sponsors" element={<Sponsors />} />
              <Route path="/sponsors/:id" element={<SponsorPage />} />
              <Route path="/societies" element={<Societies />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/announcements" replace />} />
        </Routes>
      </main>
    </div>
  );
}
