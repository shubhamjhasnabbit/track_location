import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Field, Form } from '../Form.jsx';
import { supabase } from '../supabase.js';

export default function Signup() {
  const { state } = useLocation();
  const [sentTo, setSentTo] = useState('');

  async function signUp({ name, email, password, child }) {
    const result = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: name.trim(), is_child: child === 'on' },
        emailRedirectTo: window.location.origin + (state?.from ?? '/groups'),
      },
    });
    if (!result.error && !result.data.session) setSentTo(email);
    return result;
  }

  if (sentTo) {
    return (
      <section className="page narrow">
        <h1>Check your email</h1>
        <p>We sent a link to <strong>{sentTo}</strong>. Open it to finish creating your account.</p>
        <p>Nothing there? Look in spam. If you already have an account, <Link to="/login" state={state}>log in</Link>.</p>
      </section>
    );
  }

  return (
    <section className="page narrow">
      <h1>Create your account</h1>
      <Form action="Create account" busyText="Creating account…" onSubmit={signUp}>
        <Field label="Your name" name="name" autoComplete="name" maxLength={60} pattern=".*\S.*" hint="Everyone in your groups sees this name." />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters." />
        <label className="check">
          <input type="checkbox" name="child" />
          <span>This account is for a child<small>A parent sets it up, and must agree in the group before the child can share.</small></span>
        </label>
      </Form>
      <p>Already have an account? <Link to="/login" state={state}>Log in</Link></p>
    </section>
  );
}
