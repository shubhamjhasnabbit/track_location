import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { APP_NAME } from './config.js';
import Home from './pages/Home.jsx';
import NotReady from './pages/NotReady.jsx';

export default function App() {
  return (
    <div className="shell">
      <header className="bar">
        <Link to="/" className="brand">
          <img src="/icon.svg" alt="" width="32" height="32" />
          {APP_NAME}
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/groups">My groups</NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/signup" element={<NotReady title="Create your account" />} />
          <Route path="/login" element={<NotReady title="Log in" />} />
          <Route path="/groups" element={<NotReady title="My groups" />} />
          <Route path="/settings" element={<NotReady title="Settings" />} />
          <Route path="*" element={<NotReady title="Page not found" text="Check the link, or go back to the home page." />} />
        </Routes>
      </main>
    </div>
  );
}
