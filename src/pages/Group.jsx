import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Invites from '../Invites.jsx';
import Avatar from '../Avatar.jsx';
import { KINDS } from '../config.js';
import LeaveDialog from '../LeaveDialog.jsx';
import NameForm from '../NameForm.jsx';
import OneMap from '../OneMap.jsx';
import { colorFor } from '../people.js';
import SharingSwitch from '../SharingSwitch.jsx';
import { useSharing } from '../sharing.jsx';
import { explain, supabase } from '../supabase.js';
import { useGroupChanges } from '../useGroupChanges.js';
import { run, useLoad } from '../useLoad.js';

const LiveMap = lazy(() => import('../LiveMap.jsx'));

export default function Group() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const sharing = useSharing();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [group, members] = await Promise.all([
      run(supabase.from('groups').select('*').eq('id', groupId).maybeSingle()),
      run(supabase.from('group_members').select('user_id, role, status, sharing, guardian_consent_at').eq('group_id', groupId).order('created_at')),
    ]);
    if (!group) return { group: null };
    const profiles = await run(supabase.from('profiles').select('id, display_name, is_child').in('id', members.map((m) => m.user_id)));
    return { group, people: members.map((m, i) => ({ ...m, color: colorFor(i), ...profiles.find((p) => p.id === m.user_id) })) };
  }, [groupId]));
  const { data: positions, error: mapError, reload: reloadPositions, patch: patchPositions } = useLoad(useCallback(() => run(
    supabase.from('live_positions').select('user_id, lat, lng, accuracy, recorded_at').eq('group_id', groupId),
  ), [groupId]));
  const { reload: reloadSharing } = sharing;
  useGroupChanges(groupId, {
    onMove: useCallback((position) => patchPositions((all) => [...all.filter((p) => p.user_id !== position.user_id), position]), [patchPositions]),
    onGone: useCallback((userId) => patchPositions((all) => all.filter((p) => p.user_id !== userId)), [patchPositions]),
    onPositions: reloadPositions,
    onMembers: useCallback(() => {
      reload();
      reloadSharing(); // my own sharing may have been stopped by a parent, or from another device
    }, [reload, reloadSharing]),
  });
  const onMap = useMemo(() => (data?.people ?? []).flatMap((person) => {
    const position = positions?.find((p) => p.user_id === person.user_id);
    return position ? [{ ...person, ...position }] : [];
  }), [data, positions]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [choosingAdmin, setChoosingAdmin] = useState(false);

  // Runs one database action, then shows the up-to-date list. Returns true if it worked.
  async function act(fn, args) {
    setBusy(true);
    const { error } = await supabase.rpc(fn, { p_group: groupId, ...args });
    setActionError(error ? explain(error) : '');
    const left = !error && (fn === 'leave_group' || args.p_user === user.id && fn === 'remove_member');
    if (left) {
      sharing.reload();
      navigate('/groups', { replace: true });
      return;
    }
    await reload();
    setBusy(false);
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
  const me = active.find((p) => p.user_id === user.id);
  const kind = data.group.kind ?? 'family';
  const otherKind = kind === 'family' ? 'friends' : 'family';
  const isAdmin = me?.role === 'admin';

  async function remove(person) {
    if (window.confirm(`Remove ${person.display_name} from ${data.group.name}? Their location history in this group is deleted.`)) {
      await act('remove_member', { p_user: person.user_id });
    }
  }
  async function allowChild(child) {
    if (window.confirm(`Do you agree, as a parent, that ${child.display_name} may share their location with everyone in ${data.group.name}? ${child.display_name} still turns sharing on, and can stop at any time.`)) {
      await act('confirm_child_consent', { p_child: child.user_id });
    }
  }
  async function disallowChild(child) {
    if (window.confirm(`Stop allowing ${child.display_name} to share with ${data.group.name}? Their sharing stops now.`)) {
      await act('withdraw_child_consent', { p_child: child.user_id });
    }
  }
  async function leave() {
    const others = active.filter((p) => p !== me);
    if (isAdmin && others.length > 0 && !others.some((p) => p.role === 'admin')) {
      setActionError('');
      setChoosingAdmin(true);
      return;
    }
    const question = others.length === 0
      ? `Leave ${data.group.name}? You are the last member, so the group is deleted.`
      : `Leave ${data.group.name}? Your location history in this group is deleted.`;
    if (window.confirm(question)) await act('remove_member', { p_user: user.id });
  }

  return (
    <section className="page">
      <header className="group-head">
        <h1>{data.group.name}</h1>
        <span className="tag">{KINDS[kind]} group</span>
      </header>
      {(actionError || error) && <p className="notice error" role="alert">{actionError || error}</p>}
      <div className="group-grid">
        <div className="group-map">
          {mapError && <p className="notice error" role="alert">{mapError}</p>}
          {onMap.length > 0 ? (
            <Suspense fallback={<p role="status">Loading map…</p>}>
              <LiveMap key={groupId} people={onMap} myId={user.id} />
            </Suspense>
          ) : positions && <div className="card empty"><h2>Nobody is sharing right now</h2><p>The map appears when someone starts.</p></div>}
        </div>
        <div className="group-side">
          {isAdmin && waiting.length > 0 && (
            <div className="card">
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
            </div>
          )}
          {me && <div className="card"><SharingSwitch group={data.group} me={me} others={active.filter((p) => p !== me)} onChange={reload} /></div>}
          {me && <div className="card"><OneMap group={data.group} me={me} people={active} onMapCount={onMap.length} onChange={reload} /></div>}
          <div className="card">
            <h2>People</h2>
            <ul className="list">
              {active.map((p) => (
                <li key={p.user_id} className="row">
                  <Person person={p} you={p.user_id === user.id} />
                  {p === me && !editingName && <button className="link" onClick={() => setEditingName(true)}>Edit name</button>}
                  {p === me && editingName && (
                    <div className="full">
                      <NameForm userId={user.id} name={p.display_name} autoFocus onSaved={async () => { await reload(); setEditingName(false); }} />
                      <button className="link" onClick={() => setEditingName(false)}>Cancel</button>
                    </div>
                  )}
                  {isAdmin && p.user_id !== user.id && (
                    <span className="actions tight">
                      {p.is_child && !p.guardian_consent_at && !me.is_child && (
                        <button className="link" disabled={busy} onClick={() => allowChild(p)}>Allow sharing</button>
                      )}
                      {p.is_child && p.guardian_consent_at && !me.is_child && (
                        <button className="link" disabled={busy} onClick={() => disallowChild(p)}>Stop allowing sharing</button>
                      )}
                      <button className="link" disabled={busy} onClick={() => act('set_role', { p_user: p.user_id, p_role: p.role === 'admin' ? 'member' : 'admin' })}>
                        {p.role === 'admin' ? 'Remove as admin' : 'Make admin'}
                      </button>
                      <button className="link" disabled={busy} onClick={() => remove(p)}>Remove</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {isAdmin && <div className="card"><Invites group={data.group} /></div>}
          <div className="card">
            {isAdmin && (
              <>
                <h2>Group type</h2>
                <p>This is a {kind} group. The type changes the wording and where it is listed, not who can see what.</p>
                <button className="button quiet" disabled={busy} onClick={() => act('set_group_kind', { p_kind: otherKind })}>Change to {otherKind} group</button>
              </>
            )}

            <h2>Leave group</h2>
            <button className="button quiet" disabled={busy} onClick={leave}>Leave {data.group.name}</button>
            {choosingAdmin && active.length > 1 && (
              <LeaveDialog
                group={data.group}
                others={active.filter((p) => p !== me)}
                busy={busy}
                error={actionError}
                onLeave={(newAdmin) => act('leave_group', { p_new_admin: newAdmin })}
                onClose={() => setChoosingAdmin(false)}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Person({ person, you }) {
  return (
    <span className="person">
      <Avatar name={person.display_name} color={person.color} />
      <strong>{person.display_name}</strong>{you && ' (you)'}
      {person.role === 'admin' && <span className="tag">Admin</span>}
      {person.is_child && <span className="tag">Child</span>}
      {person.sharing && <span className="tag on">Sharing</span>}
    </span>
  );
}
