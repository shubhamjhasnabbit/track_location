import { HISTORY_DAYS } from './config.js';

// What a person agrees to. Shown every time before sharing starts.
export default function ConsentDetails({ others }) {
  return (
    <>
      <ul>
        <li><strong>Who sees it:</strong> {others.length ? others.map((p) => p.display_name).join(', ') : 'nobody else yet'}, and anyone an admin approves later.</li>
        <li><strong>What they see:</strong> where you are now, where you went while sharing, and the times.</li>
        <li><strong>How long:</strong> history is deleted after {HISTORY_DAYS} days.</li>
        <li><strong>When:</strong> only while {window.location.host} is open on this device. Your screen stays on while you share, which uses more battery.</li>
        <li><strong>Stopping:</strong> tap Stop sharing at the top of any page.</li>
      </ul>
      <p>Your browser will ask to use your location. Choose Allow.</p>
    </>
  );
}
