import { useState } from 'react';
import { useSharing } from './sharing.jsx';

const names = new Intl.ListFormat(undefined, { type: 'conjunction' });

// Shown on every page for as long as the person is sharing.
export default function SharingBanner() {
  const { groups, sending, status, stop } = useSharing();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (groups.length === 0) return null;

  const who = names.format(groups.map((g) => g.name));
  const text = failed ? `This device stopped sending, but ${who} may still see your last location. Try again.`
    : !sending ? `Sharing with ${who} is on from another device.`
    : status === 'on' ? `You are sharing your location with ${who}.`
    : status === 'blocked' ? `Sharing with ${who} is on, but your browser is blocking location.`
    : status === 'offline' ? `Sharing with ${who} is on, but your location is not getting through. Still trying.`
    : `Sharing with ${who} is on. Finding your location…`;

  async function stopAll() {
    setBusy(true);
    try {
      await stop(groups.map((g) => g.id));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="banner" role="status">
      <span>{text}</span>
      <button disabled={busy} onClick={stopAll}>{busy ? 'Stopping…' : 'Stop sharing'}</button>
    </div>
  );
}
