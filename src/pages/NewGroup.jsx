import { useNavigate } from 'react-router-dom';
import { Field, Form } from '../Form.jsx';
import { KINDS } from '../config.js';
import { supabase } from '../supabase.js';

export default function NewGroup() {
  const navigate = useNavigate();

  async function create({ name, kind }) {
    const result = await supabase.rpc('create_group', { p_name: name, ...(kind !== 'family' && { p_kind: kind }) });
    if (!result.error) navigate(`/groups/${result.data}`, { replace: true });
    return result;
  }

  // Accepts the code on its own, or the whole invite link pasted in.
  function join({ code }) {
    navigate(`/join/${encodeURIComponent(code.trim().replace(/^.*\/join\//, ''))}`);
  }

  return (
    <section className="page narrow">
      <h1>Create or join a group</h1>
      <h2>Create a group</h2>
      <p>You become its admin, so you decide who joins.</p>
      <Form action="Create group" busyText="Creating…" onSubmit={create}>
        <fieldset className="choice">
          <legend>Who is it for?</legend>
          {Object.entries(KINDS).map(([kind, title]) => (
            <label key={kind} className="check">
              <input type="radio" name="kind" value={kind} defaultChecked={kind === 'family'} />
              <span>{title}<small>{kind === 'family' ? 'See that everyone is safe, day to day.' : 'Find each other on a trip or a day out.'}</small></span>
            </label>
          ))}
        </fieldset>
        <Field label="Group name" name="name" maxLength={60} pattern=".*\S.*" />
      </Form>
      <h2>Join a group</h2>
      <Form action="Continue" busyText="Opening…" onSubmit={join}>
        <Field label="Invite code or link" name="code" autoComplete="off" autoCapitalize="characters" pattern=".*\S.*" />
      </Form>
    </section>
  );
}
