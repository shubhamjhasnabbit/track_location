import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Field, Form } from '../Form.jsx';
import { supabase } from '../supabase.js';

// Opening the emailed link signs the person in, so they can set a new password.
export default function ResetPassword() {
  const { session } = useAuth();
  const [done, setDone] = useState(false);

  async function save({ password }) {
    const result = await supabase.auth.updateUser({ password });
    if (!result.error) setDone(true);
    return result;
  }

  if (session === undefined) return <p className="page" role="status">Loading…</p>;
  return (
    <section className="page narrow">
      <h1>Choose a new password</h1>
      {done ? (
        <>
          <p role="status">Your new password is saved.</p>
          <Link to="/groups" className="button">Go to my groups</Link>
        </>
      ) : session ? (
        <Form action="Save password" busyText="Saving…" onSubmit={save}>
          <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." />
        </Form>
      ) : (
        <>
          <p>This link has expired or was already used.</p>
          <Link to="/forgot-password" className="button">Get a new link</Link>
        </>
      )}
    </section>
  );
}
