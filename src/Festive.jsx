import { isChristmas } from './config.js';

// Decoration only: hidden from screen readers, and still for people who turn motion off.
export function Snow() {
  if (!isChristmas) return null;
  return (
    <div className="snow" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 37 + 5) % 100}%`,
          '--size': `${4 + (i * 7) % 6}px`,
          '--time': `${11 + (i * 5) % 9}s`,
          '--delay': `${-((i * 3.7) % 20)}s`,
          '--drift': `${((i * 29) % 80) - 40}px`,
        }} />
      ))}
    </div>
  );
}

export function Lights() {
  if (!isChristmas) return null;
  return (
    <div className="lights" aria-hidden="true">
      {Array.from({ length: 44 }, (_, i) => (
        <svg key={i} viewBox="0 0 56 30" width="56" height="30">
          <path d="M0 2Q28 16 56 2" fill="none" stroke="var(--wire)" strokeWidth="1.5" />
          <rect x="25.5" y="7" width="5" height="5" rx="1" fill="var(--wire)" />
          <path className={`bulb b${i % 4}`} d="M28 11c4 3 5 7 3.5 11-1 2.500-6 2.500-7 0C23 18 24 14 28 11z" />
        </svg>
      ))}
    </div>
  );
}
