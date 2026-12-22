import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Invites from '../Invites.jsx';
import { explain, supabase } from '../supabase.js';
import { run, useLoad } from '../useLoad.js';

export default function Group() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [group, members] = await Promise.all([
      run(supabase.from('groups').select('id, name').eq('id', groupId).maybeSingle()),
      run(supabase.from('group_members').select('user_id, role, status').eq('group_id', groupId).order('created_at')),
    ]);
    if (!group) return { group: null };
    const profiles = await run(supabase.from('profiles').select('id, display_name, is_child').in('id', members.map((m) => m.user_id)));
    return { group, people: members.map((m) => ({ ...m, ...profiles.find((p) => p.id === m.user_id) })) };
  }, [groupId]));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Runs one database action, then shows the up-to-date list. Returns true if it worked.
  async function act(fn, args) {
    setBusy(true);
    const { error } = await supabase.rpc(fn, { p_group: groupId, ...args });
    setActionError(error ? explain(error) : '');
    if (!error || fn !== 'remove_member' || args.p_user !== user.id) await reload();
    setBusy(false);
    return !error;
  }

  if (!data) {
    return <section className="page narrow">{error ? <p className="notice error" role="alert">{error}</p> : <p role="status">Loading…</p>}</section>;
  }
  if (!data.group) {
    return (
      <section className="page narrow">
        <h1>Group not found</h1>
        <p>It may have been deleted, or you are not a member.</p>
        <Link to="/groups" className="button">Go to my groups</Link>
      </section>
    );
  }

  const active = data.people.filter((p) => p.status === 'active');
  const waiting = data.people.filter((p) => p.status === 'pending');
  const isAdmin = active.some((p) => p.user_id === user.id && p.role === 'admin');

  async function remove(person) {
    if (window.confirm(`Remove ${person.display_name} from ${data.group.name}? Their location history in this group is deleted.`)) {
      await act('remove_member', { p_user: person.user_id });
    }
  }
  async function leave() {
    const question = active.length === 1
      ? `Leave ${data.group.name}? You are the last member, so the group is deleted.`
      : `Leave ${data.group.name}? Your location history in this group is deleted.`;
    if (window.confirm(question) && await act('remove_member', { p_user: user.id })) navigate('/groups', { replace: true });
  }

  return (
    <section className="page narrow">
      <h1>{data.group.name}</h1>
      {(actionError || error) && <p className="notice error" role="alert">{actionError || error}</p>}

      {isAdmin && waiting.length > 0 && (
        <>
          <h2>Waiting to join</h2>
          <p>Only approve people you know.</p>
          <ul className="list">
            {waiting.map((p) => (
              <li key={p.user_id} className="row">
                <Person person={p} />
                <span className="actions tight">
                  <button className="button small" disabled={busy} onClick={() => act('approve_member', { p_user: p.user_id })}>Approve</button>
                  <button className="link" disabled={busy} onClick={() => act('remove_member', { p_user: p.user_id })}>Decline</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>People</h2>
      <ul className="list">
        {active.map((p) => (
          <li key={p.user_id} className="row">
            <Person person={p} you={p.user_id === user.id} />
            {isAdmin && p.user_id !== user.id && (
              <span className="actions tight">
                <button className="link" disabled={busy} onClick={() => act('set_role', { p_user: p.user_id, p_role: p.role === 'admin' ? 'member' : 'admin' })}>
                  {p.role === 'admin' ? 'Remove as admin' : 'Make admin'}
                </button>
                <button className="link" disabled={busy} onClick={() => remove(p)}>Remove</button>
              </span>
            )}
          </li>
        ))}
      </ul>

      {isAdmin && <Invites group={data.group} />}

      <h2>Leave group</h2>
      <button className="button quiet" disabled={busy} onClick={leave}>Leave {data.group.name}</button>
    </section>
  );
}

function Person({ person, you }) {
  return (
    <span>
      <strong>{person.display_name}</strong>{you && ' (you)'}
      {person.role === 'admin' && <span className="tag">Admin</span>}
      {person.is_child && <span className="tag">Child</span>}
    </span>
  );
}
