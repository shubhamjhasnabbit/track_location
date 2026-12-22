import { useState } from 'react';
import { explain } from './supabase.js';

export function Field({ label, hint, ...input }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input required {...input} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

// onSubmit gets the form values and returns a Supabase result ({ error }).
export function Form({ action, busyText, onSubmit, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = await onSubmit(values);
      if (result?.error) setError(explain(result.error));
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      {children}
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy ? busyText : action}</button>
    </form>
  );
}
