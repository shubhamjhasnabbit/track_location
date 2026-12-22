import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Avatar from '../Avatar.jsx';
import { HISTORY_DAYS, isChristmas } from '../config.js';
import { colorFor } from '../people.js';

const promises = [
  ['You choose', 'Nobody sees your location until you turn sharing on. You choose separately for each group.'],
  ['You always know', 'A banner stays on screen the whole time you are sharing, with a button to stop.'],
  ['Only your group', 'Each group is private. An admin approves every person who joins.'],
  ['It does not last', `Location history is deleted after ${HISTORY_DAYS} days.`],
];

export default function Home() {
  const { user } = useAuth();
  return (
    <>
      <section className="hero">
        <div>
          {isChristmas && <p className="greeting">Merry Christmas</p>}
          <h1>{isChristmas ? 'See who is on the way home for Christmas.' : 'Know where your people are, without calling everyone.'}</h1>
          <p>Make a private group for your family, or for friends on a trip, and see each other on one live map.</p>
          <div className="actions">
            {user ? (
              <Link to="/groups" className="button">Open my groups</Link>
            ) : (
              <>
                <Link to="/signup" className="button">Create account</Link>
                <Link to="/login" className="button quiet">Log in</Link>
              </>
            )}
          </div>
        </div>
        <Preview />
      </section>
      <section className="promises">
        <h2>Sharing on your terms</h2>
        <dl>
          {promises.map(([title, text]) => (
            <div key={title} className="card"><dt>{title}</dt><dd>{text}</dd></div>
          ))}
        </dl>
      </section>
    </>
  );
}

// A drawing of the map with made-up people.
function Preview() {
  return (
    <div className="preview" role="img" aria-label="Example map with three people heading to the same house">
      <svg viewBox="0 0 420 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="420" height="380" fill="var(--land)" />
        <path d="M-10 60C80 40 110 130 60 190S20 330-10 340z" fill="var(--park)" />
        <path d="M300-10c10 60 60 80 130 70V-10z" fill="var(--water)" />
        <g fill="none" stroke="var(--road)" strokeLinecap="round">
          <path strokeWidth="16" d="M-20 250C90 230 170 260 220 210S330 120 440 130" />
          <path strokeWidth="11" d="M120-10C130 90 200 140 220 210S250 330 240 400M320 145c10 80 40 150 110 190" />
        </g>
        <path className="route" d="M96 238c60-4 92-4 124-28M130 95c16 52 68 75 90 115M345 235c-20-40-22-62-25-88-40 14-72 38-100 63" />
        <g transform="translate(220 205)">
          <circle r="25" fill="var(--card)" stroke="var(--button)" strokeWidth="3" />
          <path d="M-12 1 0-10 12 1M-8-2v12H8V-2" fill="none" stroke="var(--button)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      {[['Maa', 23, 62], ['Ravi', 31, 25], ['Neha', 82, 61]].map(([name, x, y], i) => (
        <div key={name} className="pin" style={{ left: `${x}%`, top: `${y}%`, '--c': colorFor(i) }} aria-hidden="true">
          <div className="badge"><Avatar name={name} color={colorFor(i)} /><span>{name}</span></div>
          <b className="stem" /><b className="dot" />
        </div>
      ))}
    </div>
  );
}
