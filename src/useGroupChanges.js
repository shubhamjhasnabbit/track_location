import { useEffect } from 'react';
import { supabase } from './supabase.js';

// Calls back when people or positions in a group change. The callbacks reload from the
// database, so the privacy rules always decide what is shown.
export function useGroupChanges(groupId, onPositions, onMembers) {
  useEffect(() => {
    const channel = supabase.channel(`group-${crypto.randomUUID()}`);
    for (const [table, callback] of [['live_positions', onPositions], ['group_members', onMembers]]) {
      const filter = `group_id=eq.${groupId}`;
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, callback);
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, callback);
      // Supabase cannot filter deletes, so check the group here.
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (change) => {
        if (change.old.group_id === groupId) callback();
      });
    }
    // Also runs after a reconnect, to catch anything missed.
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') { onPositions(); onMembers(); } });
    // A slower backup in case live updates are cut off.
    const backup = setInterval(() => { if (!document.hidden) onPositions(); }, 60_000);
    return () => {
      clearInterval(backup);
      supabase.removeChannel(channel);
    };
  }, [groupId, onPositions, onMembers]);
}
