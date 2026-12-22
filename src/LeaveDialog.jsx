import { useEffect, useRef, useState } from 'react';

// Shown when the only admin leaves. `others` is in the order people joined.
export default function LeaveDialog({ group, others, busy, error, onLeave, onClose }) {
  const dialog = useRef(null);
  const [chosen, setChosen] = useState(null);
  const first = others.find((p) => !p.is_child) ?? others[0];

  useEffect(() => dialog.current.showModal(), []);

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="leave-title" onClose={onClose}>
      <h2 id="leave-title">Who should be the new admin?</h2>
      <p>You are the only admin of {group.name}. If you do not choose, {first.display_name} takes over.</p>
      <fieldset>
        <legend className="hidden">New admin</legend>
        {others.map((p) => (
          <label key={p.user_id} className="check">
            <input type="radio" name="new-admin" checked={p.user_id === (chosen ?? first.user_id)} onChange={() => setChosen(p.user_id)} />
            <span>{p.display_name}{p.is_child && <span className="tag">Child</span>}{p === first && <small>Joined first{first !== others[0] && ' (adults)'}</small>}</span>
          </label>
        ))}
      </fieldset>
      <p>When you leave, your location history in this group is deleted.</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button" disabled={busy} onClick={() => onLeave(chosen)}>{busy ? 'Leaving…' : 'Leave group'}</button>
        <button className="button quiet" disabled={busy} onClick={() => dialog.current.close()}>Stay</button>
      </div>
    </dialog>
  );
}
