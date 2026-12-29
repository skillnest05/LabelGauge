import { Link } from '../components/link';

export default function NotFound() {
  return (
    <div className="wrap narrow stack page">
      <h1>There is nothing here</h1>
      <p>The address may be wrong, or a shared link has expired or been turned off.</p>
      <Link className="button" href="/check">
        Check a label
      </Link>
    </div>
  );
}
