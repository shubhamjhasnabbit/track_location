const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayAndClock = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const STALE_AFTER = 5 * 60_000; // a sharing device reports at least every minute

export function updatedText(isoTime, now) {
  const time = new Date(isoTime);
  const minutes = Math.floor((now - time) / 60_000);
  const seconds = Math.floor((now - time) / 1000);
  if (seconds < 20) return `Live now, ${clock.format(time)}`;
  if (minutes < 1) return `Updated ${seconds} sec ago, ${clock.format(time)}`;
  if (minutes < 60) return `Updated ${minutes} min ago, ${clock.format(time)}`;
  if (minutes < 12 * 60) return `Updated ${Math.floor(minutes / 60)} h ago, ${clock.format(time)}`;
  return `Updated ${dayAndClock.format(time)}`;
}
