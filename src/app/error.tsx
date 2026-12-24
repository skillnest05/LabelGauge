'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="wrap narrow stack page">
      <h1>This page did not load</h1>
      <p>Saved checks may not be available right now. Checking a label still works.</p>
      <button type="button" className="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
