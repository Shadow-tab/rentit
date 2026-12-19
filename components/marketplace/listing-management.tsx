"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { ownerPost } from "./owner-request"

type Range = { startDate: string; endDate: string }

export function ListingManagement({ id, state, blocks, reservations, images, today, uploads }: {
  id: string; state: string; today: string; uploads: boolean
  blocks: (Range & { id: string })[]; reservations: Range[]; images: { id: string; alt: string }[]
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState({ error: false, text: "" })
  const archived = state === "ARCHIVED"

  async function run(action: string, data: unknown, reset?: () => void) {
    setPending(true)
    setFeedback({ error: false, text: "" })
    try {
      await ownerPost(`/api/owner/listing/${id}/${action}`, data)
      reset?.()
      setFeedback({ error: false, text: "Changes saved." })
      router.refresh()
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Couldn’t save changes." })
    } finally { setPending(false) }
  }

  function block(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    void run("availability", { action: "block", ...Object.fromEntries(new FormData(form)) }, () => form.reset())
  }

  return <section className="panel owner-controls" aria-label="Listing management">
    <h2>Manage listing</h2>
    <p className="muted-copy">Status: {state.toLowerCase()}</p>
    <div className="owner-actions">
      <Link className="action action-outline" href={`/listings/${id}${state === "PUBLISHED" ? "" : "?preview=1"}`}>Preview listing</Link>
      {!archived && <>
        <Button variant="outline" className="min-h-11 px-4" disabled={pending} onClick={() => run("state", { state: state === "PUBLISHED" ? "PAUSED" : "PUBLISHED" })}>{state === "PUBLISHED" ? "Pause listing" : "Publish listing"}</Button>
        <Button variant="destructive" className="min-h-11 px-4" disabled={pending} onClick={() => {
          if (window.confirm("Archive this listing? It will stay in your records and can’t be reopened.")) void run("state", { state: "ARCHIVED" })
        }}>Archive listing</Button>
      </>}
    </div>
    {feedback.text && <p className={feedback.error ? "form-error" : "success-banner"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    <h3>Availability</h3>
    <p className="muted-copy">Choose the first day the item is unavailable and the day it becomes available again.</p>
    {!archived && <form onSubmit={block} className="listing-form">
      <div className="form-row">
        <label className="field"><span>First unavailable date</span><input type="date" name="startDate" min={today} required /></label>
        <label className="field"><span>Available again on</span><input type="date" name="endDate" min={today} required /></label>
      </div>
      <button className="action action-outline" disabled={pending}>Block dates</button>
    </form>}
    <ul className="owner-rows">{blocks.map((item) => <li key={item.id}>
      <span>{item.startDate} to {item.endDate} · Owner block</span>
      {!archived && <Button variant="outline" disabled={pending} onClick={() => run("availability", { action: "remove", blockId: item.id })}>Remove block</Button>}
    </li>)}
    {reservations.map(({ startDate, endDate }) => <li key={`${startDate}/${endDate}`}>{startDate} to {endDate} · Reserved</li>)}</ul>
    <h3>Listing photos</h3>
    {uploads && !archived ? <form className="listing-form" onSubmit={(event) => {
      event.preventDefault()
      const form = event.currentTarget
      void run("upload", new FormData(form), () => form.reset())
    }}>
      <label className="field"><span>Public equipment photo (JPEG, PNG or WebP)</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
      <p className="muted-copy">Use product photos only. Keep documents and private evidence out of listing photos.</p>
      <button className="action action-outline" disabled={pending}>Upload photo</button>
    </form> : <p className="muted-copy">{archived ? "Archived photos are read-only." : "Uploads are unavailable. Select demonstration photos in Edit listing."}</p>}
    <ul className="owner-rows">{images.map(({ id: imageId, alt }, index) => <li key={imageId}>
      <span>Photo {index + 1}{alt && ` · ${alt}`}</span>
      {!archived && <Button variant="outline" disabled={pending} onClick={() => run("remove-image", { imageId })}>Remove photo {index + 1}</Button>}
    </li>)}</ul>
  </section>
}
