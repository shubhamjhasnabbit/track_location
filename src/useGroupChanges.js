import { useEffect } from 'react';
import { supabase } from './supabase.js';

// Live changes in a group. Supabase checks the privacy rules before sending each one.
//   onMove(position)   someone's new position, straight from the message
//   onGone(userId)     someone stopped sharing
//   onPositions()      load all positions again
//   onMembers()        load the people again
export function useGroupChanges(groupId, { onMove, onGone, onPositions, onMembers }) {
  useEffect(() => {
    const filter = `group_id=eq.${groupId}`;
    const changes = (event, table) => ({ event, schema: 'public', table, ...(event !== 'DELETE' && { filter }) });
    // Supabase cannot filter deletes, so check the group here.
    const mine = (callback) => (change) => { if (change.old.group_id === groupId) callback(change.old); };
    const channel = supabase.channel(`group-${crypto.randomUUID()}`)
      .on('postgres_changes', changes('INSERT', 'live_positions'), (change) => onMove(change.new))
      .on('postgres_changes', changes('UPDATE', 'live_positions'), (change) => onMove(change.new))
      .on('postgres_changes', changes('DELETE', 'live_positions'), mine((old) => onGone(old.user_id)))
      .on('postgres_changes', changes('INSERT', 'group_members'), onMembers)
      .on('postgres_changes', changes('UPDATE', 'group_members'), onMembers)
      .on('postgres_changes', changes('DELETE', 'group_members'), mine(onMembers));
    // Also runs after a reconnect, to catch anything missed.
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') { onPositions(); onMembers(); } });
    // A slower backup in case live updates are cut off.
    const backup = setInterval(() => { if (!document.hidden) onPositions(); }, 30_000);
    return () => {
      clearInterval(backup);
      supabase.removeChannel(channel);
    };
  }, [groupId, onMove, onGone, onPositions, onMembers]);
}
