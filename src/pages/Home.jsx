import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { HISTORY_DAYS } from '../config.js';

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
          <h1>Know where your people are, without calling everyone.</h1>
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
        <svg className="rings" viewBox="0 0 320 320" role="img" aria-label="Four people around one circle">
          <circle cx="160" cy="160" r="112" />
          <circle cx="160" cy="160" r="56" />
          <g className="pins">
            <circle cx="160" cy="48" r="22" /><circle cx="272" cy="160" r="22" />
            <circle cx="104" cy="257" r="22" /><circle cx="110" cy="136" r="22" />
          </g>
        </svg>
      </section>
      <section className="promises">
        <h2>Sharing on your terms</h2>
        <dl>
          {promises.map(([title, text]) => (
            <div key={title}><dt>{title}</dt><dd>{text}</dd></div>
          ))}
        </dl>
      </section>
    </>
  );
}
