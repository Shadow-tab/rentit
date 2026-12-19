export default function Loading() {
  return (
    <main className="shell inner-page" aria-busy="true">
      <h1 className="sr-only">Loading listing</h1>
      <div className="skeleton skeleton-heading" />
      <div className="detail-layout" aria-hidden="true">
        <div className="skeleton skeleton-gallery" /><div className="skeleton skeleton-listing" />
      </div>
    </main>
  )
}
