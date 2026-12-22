import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { Field, Form } from '../Form.jsx';
import { useSharing } from '../sharing.jsx';
import { explain, supabase } from '../supabase.js';

export default function Settings() {
  const { user } = useAuth();
  const { groups, sending, stop } = useSharing();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let current = true;
    supabase.from('profiles').select('display_name, is_child').eq('id', user.id).single()
      .then(({ data, error }) => {
        if (!current) return;
        if (error) setError(explain(error));
        else setProfile(data);
      });
    return () => { current = false; };
  }, [user.id]);

  async function saveName({ name }) {
    setSaved(false);
    const result = await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', user.id);
    if (!result.error) setSaved(true);
    return result;
  }

  async function logOut() {
    // If this device was sharing, take the marker off the map. Log out even if that fails.
    if (sending) await stop(groups.map((g) => g.id)).catch(() => {});
    // "local" signs out this device only, not the person's other devices.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) setError(explain(error));
  }

  return (
    <section className="page narrow">
      <h1>Settings</h1>
      {profile && (
        <Form action="Save name" busyText="Saving…" onSubmit={saveName}>
          <Field label="Your name" name="name" defaultValue={profile.display_name} onChange={() => setSaved(false)} autoComplete="name" maxLength={60} pattern=".*\S.*" hint="Your family sees this on the map." />
          {saved && <p className="notice" role="status">Name saved.</p>}
        </Form>
      )}
      {!profile && !error && <p role="status">Loading…</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <h2>Account</h2>
      <p>Logged in as <strong>{user.email}</strong>{profile?.is_child && ' (child account)'}</p>
      <button className="button quiet" onClick={logOut}>Log out</button>
    </section>
  );
}
