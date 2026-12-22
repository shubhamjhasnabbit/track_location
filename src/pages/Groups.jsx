import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Avatar from '../Avatar.jsx';
import { KINDS } from '../config.js';
import { colorFor } from '../people.js';
import { explain, supabase } from '../supabase.js';
import { run, useLoad } from '../useLoad.js';

export default function Groups() {
  const { user } = useAuth();
  const { data, error, reload } = useLoad(useCallback(async () => {
    const [mine, groups] = await Promise.all([
      run(supabase.from('group_members').select('group_id, role, status').eq('user_id', user.id)),
      run(supabase.from('groups').select('*').order('name')),
    ]);
    return {
      groups: groups.map((g) => ({ ...g, role: mine.find((m) => m.group_id === g.id)?.role })),
      waiting: mine.filter((m) => m.status === 'pending'),
    };
  }, [user.id]));
  const [actionError, setActionError] = useState('');

  async function cancel(groupId) {
    const { error } = await supabase.rpc('remove_member', { p_group: groupId, p_user: user.id });
    setActionError(error ? explain(error) : '');
    reload();
  }

  return (
    <section className="page narrow">
      <h1>My groups</h1>
      {(error || actionError) && <p className="notice error" role="alert">{error || actionError}</p>}
      {!data && !error && <p role="status">Loading…</p>}
      {data && (
        <>
          {data.groups.length === 0 && data.waiting.length === 0 && (
            <p>You are not in a group yet. Create one for your family or friends, or join with the code someone sent you.</p>
          )}
          {data.waiting.length > 0 && (
            <ul className="list">
              {data.waiting.map((m) => (
                <li key={m.group_id} className="row">
                  <span>You asked to join a group. An admin needs to approve you.</span>
                  <button className="link" onClick={() => cancel(m.group_id)}>Cancel request</button>
                </li>
              ))}
            </ul>
          )}
          {Object.entries(KINDS).map(([kind, title]) => {
            const groups = data.groups.filter((g) => (g.kind ?? 'family') === kind);
            return groups.length > 0 && (
              <div key={kind}>
                <h2>{title}</h2>
                <ul className="list tiles">
                  {groups.map((g) => (
                    <li key={g.id}>
                      <Link to={`/groups/${g.id}`} className="row">
                        <span className="person"><Avatar name={g.name} color={colorFor(kind === 'family' ? 0 : 1)} /><strong>{g.name}</strong></span>
                        {g.role === 'admin' && <span className="tag">Admin</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <Link to="/groups/new" className="button">Create or join a group</Link>
        </>
      )}
    </section>
  );
}
