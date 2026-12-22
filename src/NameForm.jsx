import { Field, Form } from './Form.jsx';
import { supabase } from './supabase.js';

// Changes the signed-in person's own name. The database refuses anyone else's.
export default function NameForm({ userId, name, onSaved, onChange, autoFocus, children }) {
  async function save(values) {
    const result = await supabase.from('profiles').update({ display_name: values.name.trim() }).eq('id', userId);
    if (!result.error) await onSaved();
    return result;
  }
  return (
    <Form action="Save name" busyText="Saving…" onSubmit={save}>
      <Field label="Your name" name="name" defaultValue={name} onChange={onChange} autoFocus={autoFocus} autoComplete="name" maxLength={60} pattern=".*\S.*" hint="Everyone in your groups sees this name." />
      {children}
    </Form>
  );
}
