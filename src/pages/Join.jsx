import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { explain, supabase } from '../supabase.js';
import { run, useLoad } from '../useLoad.js';

export default function Join() {
  const { session } = useAuth();
  const { code } = useParams();
  if (session === undefined) return <p className="page" role="status">Loading…</p>;
  if (session) return <Invitation code={code} user={session.user} />;
  const state = { from: `/join/${encodeURIComponent(code)}` };
  return (
    <section className="page narrow">
      <h1>You have been invited to a private group</h1>
      <p>Create an account to see who is in it. Joining does not share your location. You choose that later.</p>
      <div className="actions">
        <Link to="/signup" state={state} className="button">Create account</Link>
        <Link to="/login" state={state} className="button quiet">Log in</Link>
      </div>
    </section>
  );
}

function Invitation({ code, user }) {
  const navigate = useNavigate();
  const { data: invite, error } = useLoad(useCallback(
    async () => {
      const [preview, mine] = await Promise.all([
        run(supabase.rpc('preview_invite', { p_code: code })),
        supabase.rpc('my_invite_status', { p_code: code }), // only a shortcut, so an error here is ignored
      ]);
      return { ...preview[0], mine: mine.data?.[0] };
    }, [code]));
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [joinError, setJoinError] = useState('');

  async function accept() {
    setBusy(true);
    setJoinError('');
    try {
      const groupId = await run(supabase.rpc('request_join', { p_code: code }));
      const me = await run(supabase.from('group_members').select('status').eq('group_id', groupId).eq('user_id', user.id).single());
      if (me.status === 'active') navigate(`/groups/${groupId}`, { replace: true });
      else setAsked(true);
    } catch (e) {
      setJoinError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  if (invite?.mine?.status === 'active') return <Navigate to={`/groups/${invite.mine.group_id}`} replace />;
  if (asked || invite?.mine?.status === 'pending') {
    return (
      <section className="page narrow">
        <h1>Request sent</h1>
        <p>An admin of <strong>{invite.group_name}</strong> needs to approve you. Tell them you have asked to join.</p>
        <Link to="/groups" className="button">Go to my groups</Link>
      </section>
    );
  }
  if (!invite) {
    return (
      <section className="page narrow">
        <h1>Join a group</h1>
        {error ? (
          <>
            <p className="notice error" role="alert">{error}</p>
            <p>Ask the person who invited you for a new link.</p>
          </>
        ) : <p role="status">Checking the invite…</p>}
      </section>
    );
  }
  return (
    <section className="page narrow">
      <h1>Join {invite.group_name}?</h1>
      <h2>In this group</h2>
      <ul className="list">{invite.member_names.map((name, i) => <li key={i} className="row">{name}</li>)}</ul>
      <p>Joining does not share your location. You choose that later, and can stop at any time.</p>
      {joinError && <p className="notice error" role="alert">{joinError}</p>}
      <div className="actions">
        <button className="button" disabled={busy} onClick={accept}>{busy ? 'Sending…' : 'Ask to join'}</button>
        <Link to="/groups" className="button quiet">Not now</Link>
      </div>
      <p>You are logged in as <strong>{user.email}</strong>. Not the right account? Log out in <Link to="/settings">Settings</Link>, then open the invite again.</p>
    </section>
  );
}
