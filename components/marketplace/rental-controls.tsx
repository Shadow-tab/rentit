"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { issueCategories } from "@/lib/marketplace/rental-pricing"

type Props = {
  id: string; status: string; owner: boolean; selfVerified: boolean; bothVerified: boolean
  acknowledgements: string[]; caseExists: boolean; depositAcknowledged: boolean; simulated: boolean
}

export function RentalControls({ id, status, owner, selfVerified, bothVerified, acknowledgements, caseExists, depositAcknowledged, simulated }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState({ error: false, text: "" })
  const [damage, setDamage] = useState("")
  const [condition, setCondition] = useState(false)
  const [accessories, setAccessories] = useState(false)
  const [category, setCategory] = useState<(typeof issueCategories)[number]>("Condition")
  const [reason, setReason] = useState("")
  const root = `/api/bookings/${id}`

  async function send(path: string, body: unknown, method = "POST") {
    setBusy(true)
    setResult({ error: false, text: "" })
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      if (!response.ok) throw new Error((await response.json()).error)
      setResult({ error: false, text: "Action recorded." })
      router.refresh()
    } catch (error) {
      setResult({ error: true, text: error instanceof Error ? error.message : "Couldn’t record your action." })
    } finally { setBusy(false) }
  }

  const handover = status === "DEPOSIT_RECORDED" ? "PICKUP_ACK" : status === "PICKED_UP" ? "RETURN_ACK" : null
  const disputeAllowed = !caseExists && (["DEPOSIT_RECORDED", "PICKED_UP", "RETURNED"].includes(status) || status === "ACCEPTED" && depositAcknowledged)
  const simple = status === "REQUESTED" ? owner ? [["ACCEPTED", "Accept request"], ["REJECTED", "Reject request"]] : [["CANCELLED", "Cancel request"]]
    : status === "ACCEPTED" && !depositAcknowledged ? [["CANCELLED", "Cancel rental"]] : []
  function recordHandover(event: FormEvent) {
    event.preventDefault()
    void send(`${root}/workflow`, { action: handover, condition, accessories, damage })
  }

  return <section className="panel owner-controls">
    <h2>Next steps</h2>
    <div className="owner-actions">
      {simple.map(([target, label]) => <button key={target} className="action action-outline" disabled={busy}
        onClick={() => send(root, { status: target }, "PATCH")}>{label}</button>)}
    </div>
    {status === "ACCEPTED" && (acknowledgements.includes("DEPOSIT_ACK")
      ? <p className="muted-copy">Your deposit acknowledgement is recorded. Waiting for the other participant.</p>
      : <button className="action action-primary" disabled={busy} onClick={() => send(`${root}/workflow`, { action: "DEPOSIT_ACK" })}>
        {simulated ? "Acknowledge simulated deposit" : owner ? "Acknowledge direct receipt" : "Acknowledge direct deposit sent"}
      </button>)}
    {handover === "PICKUP_ACK" && !bothVerified && <>
      <p className="muted-copy">Pickup requires both participants to complete synthetic demo verification. No identity documents or NADRA lookup are used.</p>
      {!selfVerified && <button className="action action-outline" disabled={busy} onClick={() => send("/api/bookings/verification", { synthetic: true })}>Complete demo verification</button>}
      {selfVerified && <p className="muted-copy">Your demo verification is complete. Waiting for the other participant.</p>}
    </>}
    {handover && (acknowledgements.includes(handover) ? <p className="muted-copy">Your checklist is recorded. Waiting for the other participant.</p> : (handover !== "PICKUP_ACK" || bothVerified) &&
      <form className="listing-form" onSubmit={recordHandover}>
        <h3>{handover === "PICKUP_ACK" ? "Pickup checklist" : "Return checklist"}</h3>
        <label><input type="checkbox" required checked={condition} onChange={(event) => setCondition(event.target.checked)} /> Item condition checked</label>
        <label><input type="checkbox" required checked={accessories} onChange={(event) => setAccessories(event.target.checked)} /> Included accessories checked</label>
        <label className="field"><span>Existing damage or condition notes</span><textarea rows={3} maxLength={1000} value={damage} onChange={(event) => setDamage(event.target.value)} /></label>
        <button className="action action-primary" disabled={busy}>{handover === "PICKUP_ACK" ? "Confirm my pickup" : "Confirm my return"}</button>
      </form>)}
    {status === "RETURNED" && (acknowledgements.includes("RELEASE_ACK")
      ? <p className="muted-copy">Your deposit resolution acknowledgement is recorded. Waiting for the other participant.</p>
      : <button className="action action-primary" disabled={busy} onClick={() => send(`${root}/workflow`, { action: "RELEASE_ACK" })}>
        {simulated ? "Acknowledge simulated release" : "Acknowledge direct deposit return"}
      </button>)}
    {disputeAllowed && <details><summary>Report an issue</summary>
      <form className="listing-form" onSubmit={(event) => {
        event.preventDefault()
        void send(root, { status: "DISPUTED", category, reason }, "PATCH")
      }}>
        <div className="field"><label htmlFor="issue-type">Issue category</label><select id="issue-type" value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
          {issueCategories.map((item) => <option key={item}>{item}</option>)}
        </select></div>
        <label className="field"><span>Describe the issue</span><textarea rows={3} required minLength={3} maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button className="action action-outline" disabled={busy}>Open dispute</button>
      </form>
    </details>}
    {status === "DISPUTED" && <p className="availability-message">Deposit resolution is on hold while an administrator reviews the dispute.</p>}
    {["COMPLETED", "REJECTED", "CANCELLED"].includes(status) && <p className="muted-copy">This rental is closed.</p>}
    {result.text && <p className={result.error ? "form-error" : "success-banner"} role={result.error ? "alert" : "status"}>{result.text}</p>}
  </section>
}
