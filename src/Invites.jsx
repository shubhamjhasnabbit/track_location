import { useCallback, useState } from 'react';
import { APP_NAME } from './config.js';
import { explain, supabase } from './supabase.js';
import { run, useLoad } from './useLoad.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Invites({ group }) {
  const kind = group.kind ?? 'family';
  const { data: invites, error, reload } = useLoad(useCallback(() => run(
    supabase.from('invites').select('id, code, expires_at').eq('group_id', group.id)
      .is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }),
  ), [group.id]));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState('');

  async function act(fn, args) {
    setBusy(true);
    const { error } = await supabase.rpc(fn, args);
    setActionError(error ? explain(error) : '');
    await reload();
    setBusy(false);
  }
  async function copy(link) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
    } catch {
      window.prompt('Copy this link:', link);
    }
  }

  return (
    <>
      <h2>Invite {kind}</h2>
      <p>Send a link to your {kind}. You approve each person before they join.</p>
      {(actionError || error) && <p className="notice error" role="alert">{actionError || error}</p>}
      {invites?.map((invite) => {
        const link = `${window.location.origin}/join/${invite.code}`;
        const message = `Join our ${kind} group "${group.name}" on ${APP_NAME}: ${link}`;
        return (
          <div key={invite.id} className="invite">
            <p>Code <strong className="code">{invite.code}</strong><small>Works until {day.format(new Date(invite.expires_at))}</small></p>
            <div className="actions tight">
              <a className="button small" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Invite on WhatsApp</a>
              <button className="button quiet small" onClick={() => copy(link)}>{copied === link ? 'Copied' : 'Copy link'}</button>
              <button className="link" disabled={busy} onClick={() => act('revoke_invite', { p_invite: invite.id })}>Cancel invite</button>
            </div>
          </div>
        );
      })}
      {invites?.length === 0 && (
        <button className="button" disabled={busy} onClick={() => act('create_invite', { p_group: group.id })}>Create invite link</button>
      )}
    </>
  );
}
