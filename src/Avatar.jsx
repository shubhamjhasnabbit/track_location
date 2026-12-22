import { initialOf } from './people.js';

export default function Avatar({ name, color }) {
  return <i className="avatar" style={{ '--c': color }} aria-hidden="true">{initialOf(name)}</i>;
}
