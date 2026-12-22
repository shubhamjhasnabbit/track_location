import { Link, useLocation } from 'react-router-dom';
import { Field, Form } from '../Form.jsx';
import { linkFailed, supabase } from '../supabase.js';

export default function Login() {
  const { state } = useLocation();
  return (
    <section className="page narrow">
      <h1>Log in</h1>
      {linkFailed && <p className="notice error" role="alert">That email link has expired or was already used. Try logging in, or ask for a new link.</p>}
      <Form action="Log in" busyText="Logging in…" onSubmit={({ email, password }) => supabase.auth.signInWithPassword({ email, password })}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <p><Link to="/forgot-password">Forgot your password?</Link></p>
      <p>New here? <Link to="/signup" state={state}>Create account</Link></p>
    </section>
  );
}
