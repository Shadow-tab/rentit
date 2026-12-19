"use client"

import Link from "next/link"

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="shell inner-page">
      <div className="empty-panel" role="alert">
        <h1>This page couldn’t load</h1><p>Try again in a moment or go back to the marketplace.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={retry} className="action action-primary">Try again</button>
          <Link href="/" className="action action-outline">Go home</Link>
        </div>
      </div>
    </main>
  )
}
