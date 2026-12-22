import { useState } from 'react';
import ConsentDetails from './ConsentDetails.jsx';
import { askForLocation, useSharing } from './sharing.jsx';
import { explain } from './supabase.js';

export default function SharingSwitch({ group, me, others, onChange }) {
  const { groups, start, stop } = useSharing();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const on = groups.some((g) => g.id === group.id);

  async function act(work) {
    setBusy(true);
    setError('');
    try {
      await work();
      setAsking(false);
    } catch (e) {
      // Location errors are already written for people; database errors need explaining.
      setError(e.code ? explain(e) : e.message);
    } finally {
      setBusy(false);
      onChange();
    }
  }
  const agree = () => act(async () => {
    await askForLocation();
    await start(group.id);
  });

  return (
    <>
      <h2>Your location</h2>
      {on ? (
        <>
          <p>You are sharing with {group.name}.</p>
          <button className="button quiet" disabled={busy} onClick={() => act(() => stop([group.id]))}>Stop sharing with {group.name}</button>
        </>
      ) : me.is_child && !me.guardian_consent_at ? (
        <p>A parent needs to agree before you can share. Ask an admin of this group to open it and allow sharing for you.</p>
      ) : !asking ? (
        <>
          <p>You are not sharing with {group.name}.</p>
          <button className="button" onClick={() => setAsking(true)}>Share my location</button>
        </>
      ) : (
        <div className="consent">
          <h3>Before you share with {group.name}</h3>
          <ConsentDetails others={others} />
          <div className="actions">
            <button className="button" disabled={busy} onClick={agree}>{busy ? 'Finding your location…' : 'I agree, start sharing'}</button>
            <button className="button quiet" disabled={busy} onClick={() => { setAsking(false); setError(''); }}>Not now</button>
          </div>
        </div>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
    </>
  );
}
