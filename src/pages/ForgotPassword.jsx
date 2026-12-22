import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Field, Form } from '../Form.jsx';
import { supabase } from '../supabase.js';

export default function ForgotPassword() {
  const [sentTo, setSentTo] = useState('');

  async function send({ email }) {
    const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    if (!result.error) setSentTo(email);
    return result;
  }

  return (
    <section className="page narrow">
      <h1>Reset your password</h1>
      {sentTo ? (
        <p role="status">If <strong>{sentTo}</strong> has an account, we sent it a link. Open it to choose a new password.</p>
      ) : (
        <Form action="Email me a link" busyText="Sending…" onSubmit={send}>
          <Field label="Email" name="email" type="email" autoComplete="email" />
        </Form>
      )}
      <p><Link to="/login">Back to log in</Link></p>
    </section>
  );
}
