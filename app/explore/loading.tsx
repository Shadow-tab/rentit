export default function Loading() {
  return (
    <main className="shell inner-page" aria-busy="true">
      <h1 className="sr-only">Loading rentals</h1>
      <div className="skeleton skeleton-heading" />
      <div className="listing-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton skeleton-listing" />)}
      </div>
    </main>
  )
}
