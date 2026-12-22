import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_NAME } from './config.js';
import ConsentDetails from './ConsentDetails.jsx';
import { askForLocation, useSharing } from './sharing.jsx';
import { explain, supabase } from './supabase.js';
import { run, useLoad } from './useLoad.js';

const ASK_LASTS = 24 * 60 * 60_000;

// The Concatenate button, and the popup it shows to everyone who is not sharing yet.
export default function OneMap({ group, me, people, onMapCount, onChange }) {
  const { groups } = useSharing();
  const sharing = me.sharing || groups.some((g) => g.id === group.id);
  const others = people.filter((p) => p !== me);
  const notSharing = people.filter((p) => !p.sharing);

  const { data: request, reload } = useLoad(useCallback(() => run(
    supabase.from('share_requests').select('requested_by, created_at').eq('group_id', group.id)
      .gt('created_at', new Date(Date.now() - ASK_LASTS).toISOString()).maybeSingle(),
  ), [group.id]));
  useEffect(() => {
    const change = { schema: 'public', table: 'share_requests', filter: `group_id=eq.${group.id}` };
    const channel = supabase.channel(`ask-${crypto.randomUUID()}`)
      .on('postgres_changes', { ...change, event: 'INSERT' }, reload)
      .on('postgres_changes', { ...change, event: 'UPDATE' }, reload)
      .subscribe((status) => { if (status === 'SUBSCRIBED') reload(); });
    return () => { supabase.removeChannel(channel); };
  }, [group.id, reload]);

  // Each request is shown once on a device, whatever the person answers.
  const answerKey = `share-request-${me.user_id}-${group.id}`;
  const [answered, setAnswered] = useState(() => localStorage.getItem(answerKey));
  const askedAt = request?.created_at;
  const answer = useCallback(() => {
    localStorage.setItem(answerKey, askedAt);
    setAnswered(askedAt);
  }, [answerKey, askedAt]);
  useEffect(() => { if (askedAt && sharing) answer(); }, [askedAt, sharing, answer]);

  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState('');
  async function ask() {
    setBusy(true);
    const { error } = await supabase.rpc('ask_to_share', { p_group: group.id });
    setError(error ? explain(error) : '');
    if (!error) setAsked(true);
    await reload();
    setBusy(false);
  }

  const mayShare = !me.is_child || me.guardian_consent_at;
  const message = `Open our group "${group.name}" on ${APP_NAME} and share your location, so we can all see each other on one map: ${window.location.origin}/groups/${group.id}`;
  const asker = people.find((p) => p.user_id === request?.requested_by);

  return (
    <>
      <h2>Everyone on one map</h2>
      <p>
        {onMapCount} of {people.length} {people.length === 1 ? 'person is' : 'people are'} on the map.
        {notSharing.length > 0 && ` Not sharing: ${notSharing.map((p) => (p === me ? 'you' : p.display_name)).join(', ')}.`}
      </p>
      {notSharing.length > 0 && (
        <>
          <p>Concatenate asks everyone who is not sharing to join the map. Each person decides for themselves.</p>
          <button className="button" disabled={busy} onClick={ask}>{busy ? 'Asking…' : 'Concatenate'}</button>
        </>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      {asked && others.some((p) => !p.sharing) && (
        <div className="notice spaced" role="status">
          <p>Asked. They see the popup when they have this group open. To bring them here now, send a message.</p>
          <a className="button small" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Tell them on WhatsApp</a>
        </div>
      )}
      {request && !sharing && mayShare && answered !== askedAt && (
        <Popup key={askedAt} group={group} others={others} asker={asker === me ? 'You' : asker?.display_name ?? 'Someone'} onAnswer={answer} onChange={onChange} />
      )}
    </>
  );
}

function Popup({ group, others, asker, onAnswer, onChange }) {
  const dialog = useRef(null);
  const { start } = useSharing();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => dialog.current.showModal(), []);

  async function agree() {
    setBusy(true);
    setError('');
    try {
      await askForLocation();
      await start(group.id);
      onAnswer();
      onChange();
    } catch (e) {
      setError(e.code ? explain(e) : e.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="dialog consent" aria-labelledby="ask-title" onClose={onAnswer}>
      <h2 id="ask-title">Join the map with {group.name}?</h2>
      <p>{asker} asked everyone to share their location, so you can all see each other on one map.</p>
      <ConsentDetails others={others} />
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button" disabled={busy} onClick={agree}>{busy ? 'Finding your location…' : 'I agree, start sharing'}</button>
        <button className="button quiet" disabled={busy} onClick={() => dialog.current.close()}>Not now</button>
      </div>
    </dialog>
  );
}
