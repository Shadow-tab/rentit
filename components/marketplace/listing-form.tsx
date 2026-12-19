"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent } from "react"
import type { CatalogOptions } from "@/lib/marketplace/catalog"
import { demoPhotos, listingFields, type DraftFields } from "@/lib/marketplace/owner-input"
import { rupees, todayInKarachi } from "@/lib/marketplace/presentation"
import { Button } from "@/components/ui/button"
import { OwnerLocation } from "./owner-location"
import { ownerPost } from "./owner-request"

const steps = ["Equipment", "Location & photos", "Price & rules", "Preview"]

export function ListingForm({ groups, places, companies, initial, record, uploads }: CatalogOptions & {
  companies: { id: string; name: string }[]
  initial?: DraftFields
  record?: { id: string; kind: "draft" | "listing" }
  uploads: boolean
}) {
  const router = useRouter()
  const heading = useRef<HTMLHeadingElement>(null)
  const [step, setStep] = useState(0)
  const [draftId, setDraftId] = useState(record?.kind === "draft" ? record.id : undefined)
  const [fields, update] = useState<DraftFields>({ accessories: "", rentalRules: "", fulfillment: "PICKUP", ...initial })
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState({ error: false, text: "" })
  const editing = record?.kind === "listing"

  function patch(partial: DraftFields) {
    update((current) => ({ ...current, ...partial }))
  }

  function navigate(index: number) {
    setStep(index)
    requestAnimationFrame(() => heading.current?.focus())
  }

  async function save(draft: boolean) {
    if (!draft && !listingFields.safeParse(fields).success) {
      setFeedback({ error: true, text: "Complete the equipment, location, daily rate and refundable deposit before saving." })
      return
    }
    setPending(true)
    setFeedback({ error: false, text: "" })
    try {
      const result = editing
        ? await ownerPost(`/api/owner/listing/${record.id}/save`, fields)
        : draftId ? await ownerPost(`/api/owner/draft/${draftId}/${draft ? "save" : "publish"}`, fields)
          : await ownerPost("/api/listings", { intent: draft ? "draft" : "publish", data: fields })
      if (draft) {
        setDraftId(result.id)
        window.history.replaceState(null, "", `/owner/listings/${result.id}`)
        setFeedback({ error: false, text: "Draft saved." })
      } else {
        router.push(`/owner/listings/${result.id}?saved=1`)
        router.refresh()
      }
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Couldn’t save your changes." })
    } finally { setPending(false) }
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step < steps.length - 1) navigate(step + 1)
    else void save(false)
  }

  const chosen = fields.demoPhotos ?? []
  const place = places.find(({ id }) => id === fields.neighborhoodId)
  const category = groups.find(({ id }) => id === fields.categoryId)
  const company = companies.find(({ id }) => id === fields.businessId)
  return <form onSubmit={advance} className="panel listing-form" aria-busy={pending}>
    <ol className="owner-steps" aria-label="Listing progress">
      {steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}>{index + 1}. {label}</li>)}
    </ol>
    <h2 ref={heading} tabIndex={-1}>{steps[step]}</h2>
    {step === 0 && <>
      <label className="field"><span>Item title</span><input required minLength={3} maxLength={160} value={fields.title ?? ""} onChange={(event) => patch({ title: event.target.value })} /></label>
      <div className="form-row">
        <div className="field"><label htmlFor="owner-category">Category</label><select id="owner-category" required value={fields.categoryId ?? ""} onChange={(event) => patch({ categoryId: event.target.value || undefined })}>
          <option value="">Choose a category</option>{groups.filter((group) => group.enabled).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select></div>
        <div className="field"><label htmlFor="owner-condition">Condition</label><select id="owner-condition" required value={fields.condition ?? ""} onChange={(event) => patch({ condition: event.target.value as DraftFields["condition"] || undefined })}>
          <option value="">Select condition</option><option>Like new</option><option>Good</option><option>Fair</option>
        </select></div>
      </div>
      <label className="field"><span>Description</span><textarea required rows={4} minLength={10} maxLength={2000} value={fields.description ?? ""} onChange={(event) => patch({ description: event.target.value })} /></label>
      <label className="field"><span>Included accessories</span><textarea rows={2} maxLength={1000} value={fields.accessories ?? ""} onChange={(event) => patch({ accessories: event.target.value })} /></label>
    </>}
    {step === 1 && <>
      <OwnerLocation places={places} cityId={fields.cityId} neighborhoodId={fields.neighborhoodId}
        onChange={(cityId, neighborhoodId) => patch({ cityId, neighborhoodId })} />
      <div className="field"><label htmlFor="owner-business">List as</label><select id="owner-business" value={fields.businessId ?? ""} onChange={(event) => patch({ businessId: event.target.value || undefined })}>
        <option value="">Individual</option>{companies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></div>
      <label className="field"><span>Public owner display name</span><input required maxLength={80} value={fields.publicOwnerName ?? ""} onChange={(event) => patch({ publicOwnerName: event.target.value })} /></label>
      <p className="muted-copy">Only share your city and neighborhood. Keep addresses, contact details and identity documents private.</p>
      {uploads ? <p className="muted-copy">Add public product photos in listing management after publishing.</p> : <fieldset>
        <legend>Local demonstration photos</legend>
        <p className="muted-copy">Photo uploads are unavailable on this environment. Choose up to five sample images.</p>
        <div className="owner-photos">
          {demoPhotos.map((name) => <label key={name}>
            <Image src={`/equipment/${name}.webp`} width={84} height={84} alt="" />
            <span><input type="checkbox" checked={chosen.includes(name)} disabled={!chosen.includes(name) && chosen.length >= 5}
              onChange={(event) => patch({ demoPhotos: event.target.checked ? [...chosen, name] : chosen.filter((item) => item !== name) })} /> {name}</span>
          </label>)}
        </div>
      </fieldset>}
    </>}
    {step === 2 && <>
      <div className="form-row">
        <MoneyField label="Daily rate (PKR)" minor={fields.dailyRateMinor} change={(dailyRateMinor) => patch({ dailyRateMinor })} />
        <MoneyField label="Refundable deposit (PKR)" minor={fields.depositMinor} change={(depositMinor) => patch({ depositMinor })} />
      </div>
      <div className="field"><label htmlFor="owner-fulfillment">Handover preference</label><select id="owner-fulfillment" value={fields.fulfillment} onChange={(event) => patch({ fulfillment: event.target.value as DraftFields["fulfillment"] })}>
        <option value="PICKUP">Pickup</option><option value="DELIVERY">Delivery by arrangement</option><option value="BOTH">Pickup or delivery</option>
      </select></div>
      <label className="field"><span>Rental rules</span><textarea rows={3} maxLength={1500} value={fields.rentalRules ?? ""} onChange={(event) => patch({ rentalRules: event.target.value })} /></label>
      {!editing && <fieldset className="listing-form">
        <legend>Initial unavailable dates (optional)</legend>
        <div className="form-row">
          <label className="field"><span>First unavailable date</span><input type="date" min={todayInKarachi()} value={fields.blockedFrom ?? ""} onChange={(event) => patch({ blockedFrom: event.target.value || undefined })} /></label>
          <label className="field"><span>Available again on</span><input type="date" min={fields.blockedFrom ?? todayInKarachi()} value={fields.blockedUntil ?? ""} onChange={(event) => patch({ blockedUntil: event.target.value || undefined })} /></label>
        </div>
      </fieldset>}
      <p className="muted-copy">Manage additional blocked dates after publishing. Existing reservations stay in place.</p>
    </>}
    {step === 3 && <section className="panel owner-preview" aria-label="Listing preview">
      {chosen[0] && <Image src={`/equipment/${chosen[0]}.webp`} alt="Demonstration equipment" width={180} height={180} />}
      <h3>{fields.title}</h3><p>{category?.name} · {place?.name}, {place?.city}</p>
      <p>{fields.description}</p><p>{fields.condition} · {company?.name ?? fields.publicOwnerName}</p>
      <p>{rupees(fields.dailyRateMinor ?? 0)} per day · {rupees(fields.depositMinor ?? 0)} refundable deposit</p>
    </section>}
    {feedback.text && <p className={feedback.error ? "form-error" : "success-banner"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    <div className="owner-actions">
      {step > 0 && <Button type="button" className="min-h-11 px-4" variant="outline" onClick={() => navigate(step - 1)} disabled={pending}>Previous</Button>}
      {!editing && <Button type="button" className="min-h-11 px-4" variant="outline" onClick={() => save(true)} disabled={pending}>Save draft</Button>}
      <button className="action action-primary" disabled={pending}>{pending ? "Saving…" : step < 3 ? "Next" : editing ? "Save changes" : "Publish listing"}</button>
      <Link className="text-action" href="/owner">Owner dashboard</Link>
    </div>
  </form>
}

function MoneyField({ label, minor, change }: { label: string; minor?: number; change: (value?: number) => void }) {
  return <label className="field"><span>{label}</span>
    <input type="number" required step=".01" min=".01" max="21474836.47" defaultValue={minor === undefined ? "" : minor / 100}
      onChange={(event) => change(event.target.value ? Math.round(event.target.valueAsNumber * 100) : undefined)} />
  </label>
}
