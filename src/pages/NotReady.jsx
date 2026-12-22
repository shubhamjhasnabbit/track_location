import { Link } from 'react-router-dom';

export default function NotReady({ title, text = 'We are still building this page.' }) {
  return (
    <section className="page">
      <h1>{title}</h1>
      <p>{text}</p>
      <Link to="/" className="button quiet">Back to home</Link>
    </section>
  );
}
