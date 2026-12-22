import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabase.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // undefined while checking, null when signed out
  const [session, setSession] = useState(supabase ? undefined : null);

  useEffect(() => {
    if (!supabase) return;
    // Runs once straight away with the saved session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={{ session, user: session?.user ?? null }}>{children}</AuthContext.Provider>;
}

// Pages that need an account. After login the person returns to the page they wanted.
export function SignedIn({ children }) {
  const { session } = useAuth();
  const location = useLocation();
  if (session === undefined) return <p className="page" role="status">Loading…</p>;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

export function SignedOut({ children }) {
  const { session } = useAuth();
  const { state } = useLocation();
  if (session === undefined) return <p className="page" role="status">Loading…</p>;
  if (session) return <Navigate to={state?.from ?? '/groups'} replace />;
  return children;
}
