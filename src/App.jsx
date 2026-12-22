import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { SignedIn, SignedOut, useAuth } from './auth.jsx';
import { APP_NAME } from './config.js';
import ForgotPassword from './pages/ForgotPassword.jsx';
import { Lights, Snow } from './Festive.jsx';
import Icon from './Icon.jsx';
import Group from './pages/Group.jsx';
import Groups from './pages/Groups.jsx';
import Home from './pages/Home.jsx';
import Join from './pages/Join.jsx';
import Login from './pages/Login.jsx';
import NewGroup from './pages/NewGroup.jsx';
import NotReady from './pages/NotReady.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Settings from './pages/Settings.jsx';
import Signup from './pages/Signup.jsx';
import SharingBanner from './SharingBanner.jsx';
import { supabase } from './supabase.js';

export default function App() {
  const { user } = useAuth();
  return (
    <div className="shell">
      <Snow />
      <SharingBanner />
      <header className="bar">
        <Link to="/" className="brand">
          <img src="/icon.svg" alt="" width="32" height="32" />
          {APP_NAME}
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end><Icon name="home" />Home</NavLink>
          {user ? (
            <>
              <NavLink to="/groups"><Icon name="groups" />My groups</NavLink>
              <NavLink to="/settings"><Icon name="settings" />Settings</NavLink>
            </>
          ) : (
            <>
              <NavLink to="/login"><Icon name="login" />Log in</NavLink>
              <NavLink to="/signup"><Icon name="signup" />Create account</NavLink>
            </>
          )}
        </nav>
      </header>
      <Lights />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          {supabase && (
            <>
              <Route path="/signup" element={<SignedOut><Signup /></SignedOut>} />
              <Route path="/login" element={<SignedOut><Login /></SignedOut>} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/groups" element={<SignedIn><Groups /></SignedIn>} />
              <Route path="/groups/new" element={<SignedIn><NewGroup /></SignedIn>} />
              <Route path="/groups/:groupId" element={<SignedIn><Group /></SignedIn>} />
              <Route path="/join/:code" element={<Join />} />
              <Route path="/settings" element={<SignedIn><Settings /></SignedIn>} />
            </>
          )}
          <Route path="*" element={supabase
            ? <NotReady title="Page not found" text="Check the link, or go back to the home page." />
            : <NotReady title="Accounts are not set up yet" text="The site is missing its Supabase settings." />} />
        </Routes>
      </main>
    </div>
  );
}
