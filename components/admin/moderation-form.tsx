"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

export function ModerationForm({ resource, id, action }: {
  resource: "users" | "listings" | "reports"; id: string; action: "restrict" | "restore" | "review"
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState({ error: false, message: "" })
  const target = resource === "users" ? "account" : "listing"
  const label = action === "review" ? "Mark reviewed" : `${action === "restrict" ? "Restrict" : "Restore"} ${target}`

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const reason = new FormData(form).get("reason")
    setPending(true)
    try {
      const response = await fetch(`/api/admin/${resource}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, reason }),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      form.reset()
      setFeedback({ error: false, message: "Decision recorded." })
      router.refresh()
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : "Couldn’t save the decision." })
    } finally { setPending(false) }
  }

  return <form className="listing-form admin-action" onSubmit={submit}>
    <label className="field"><span>Reason for decision</span><textarea name="reason" rows={2} minLength={5} maxLength={2000} required /></label>
    <button className={`action ${action === "restrict" ? "action-outline" : "action-primary"}`} disabled={pending}>{pending ? "Saving…" : label}</button>
    {feedback.message && <p className={feedback.error ? "form-error" : "muted-copy"} role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
  </form>
}
