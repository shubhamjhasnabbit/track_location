import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './auth.jsx';
import { metresBetween } from './geo.js';
import { supabase } from './supabase.js';
import { run, useLoad } from './useLoad.js';

const MOVING_GAP = 3_000; // while moving, one update every 3 seconds
const STILL_GAP = 15_000; // GPS wobbles when standing still, so send less often
const MOVED = 5; // metres
const CHECK_EVERY = 60_000; // when standing still, confirm the position every minute
const TOO_OLD = 30_000; // the server stamps the time, so never send an old position

const SharingContext = createContext(null);
export const useSharing = () => useContext(SharingContext);

export function SharingProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  // Sharing is on or off for the person, but only the device they chose sends its position.
  const deviceKey = `sharing-device-${userId}`;
  const [thisDevice, setThisDevice] = useState(false);
  const [status, setStatus] = useState('finding'); // finding | on | blocked | offline

  const { data, reload } = useLoad(useCallback(async () => {
    if (!userId) return [];
    const [mine, groups] = await Promise.all([
      run(supabase.from('group_members').select('group_id').eq('user_id', userId).is('sharing', true)),
      run(supabase.from('groups').select('id, name').order('name')),
    ]);
    return groups.filter((g) => mine.some((m) => m.group_id === g.id));
  }, [userId]));
  const groups = data ?? [];

  useEffect(() => setThisDevice(!!userId && localStorage.getItem(deviceKey) === 'yes'), [userId, deviceKey]);

  function chooseDevice(on) {
    if (on) localStorage.setItem(deviceKey, 'yes');
    else localStorage.removeItem(deviceKey);
    setThisDevice(on);
  }

  const sending = !!userId && thisDevice && groups.length > 0;
  useEffect(() => {
    if (!sending) return;
    return sendPosition({ onStatus: setStatus, onNobody: reload });
  }, [sending, reload]);

  async function start(groupId) {
    await run(supabase.rpc('set_sharing', { p_group: groupId, p_on: true }));
    chooseDevice(true);
    await reload();
  }

  async function stop(groupIds) {
    // Stop this device first, so nothing more is sent even if the internet is down.
    if (groups.every((g) => groupIds.includes(g.id))) chooseDevice(false);
    try {
      await Promise.all(groupIds.map((id) => run(supabase.rpc('set_sharing', { p_group: id, p_on: false }))));
    } finally {
      await reload();
    }
  }

  return (
    <SharingContext.Provider value={{ groups, sending, status, start, stop, reload }}>
      {children}
    </SharingContext.Provider>
  );
}

// Resolves once the person allows location, or throws a message to show them.
export function askForLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share your location.'));
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(e.code === e.PERMISSION_DENIED
      ? 'Location is blocked. Allow location for this site in your browser settings, then try again.'
      : 'Could not find your location. Check that location is turned on, then try again.')),
    { enableHighAccuracy: true, timeout: 30_000, maximumAge: 60_000 });
  });
}

// Sends this device's position until the returned function is called.
function sendPosition({ onStatus, onNobody }) {
  const options = { enableHighAccuracy: true, timeout: 30_000 };
  let stopped = false;
  let busy = false;
  let lastSent = 0;
  let next = null;
  let sentFrom = null;

  async function send() {
    if (stopped || busy || !next) return;
    const { coords, at } = next;
    const here = { lat: coords.latitude, lng: coords.longitude };
    const moving = !sentFrom || metresBetween(sentFrom, here) > MOVED;
    if (Date.now() - lastSent < (moving ? MOVING_GAP : STILL_GAP)) return;
    next = null;
    if (Date.now() - at > TOO_OLD) return;
    busy = true;
    lastSent = Date.now();
    try {
      const count = await run(supabase.rpc('share_location', {
        p_lat: coords.latitude, p_lng: coords.longitude, p_accuracy: coords.accuracy,
      }));
      if (stopped) return;
      sentFrom = here;
      onStatus('on');
      if (count === 0) onNobody(); // sharing was turned off on another device
    } catch {
      if (!stopped) onStatus('offline');
    } finally {
      busy = false;
    }
  }
  function found({ coords }) {
    next = { coords, at: Date.now() };
    send();
  }
  function failed(e) {
    next = null;
    if (!stopped) onStatus(e.code === e.PERMISSION_DENIED ? 'blocked' : 'finding');
  }
  const check = () => navigator.geolocation.getCurrentPosition(found, failed, options);
  // A phone that goes to sleep stops sending, so keep its screen on while sharing.
  // Not every browser can, and the phone may refuse on low battery.
  let wakeLock = null;
  async function stayAwake() {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (stopped) lock?.release();
      else wakeLock = lock;
    } catch { /* sharing still works, but the screen may turn off */ }
  }
  const onVisible = () => {
    if (document.hidden) return;
    check();
    stayAwake(); // the browser lets go of the screen whenever the page is hidden
  };

  onStatus('finding');
  stayAwake();
  const watch = navigator.geolocation.watchPosition(found, failed, options);
  const sendTimer = setInterval(send, 500);
  const checkTimer = setInterval(check, CHECK_EVERY);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    wakeLock?.release();
    navigator.geolocation.clearWatch(watch);
    clearInterval(sendTimer);
    clearInterval(checkTimer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
