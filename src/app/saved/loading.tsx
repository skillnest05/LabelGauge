/** Shown at once, while the server looks up the account. */
export default function Loading() {
  return (
    <div className="wrap narrow stack page">
      <h1>Saved checks</h1>
      <p role="status">Opening…</p>
    </div>
  );
}
