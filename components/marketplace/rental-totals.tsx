import { rupees } from "@/lib/marketplace/presentation"
import type { rentalPrice } from "@/lib/marketplace/rental-pricing"

export function RentalTotals({ price }: { price: ReturnType<typeof rentalPrice> }) {
  const entries = [
    ["Rental duration", `${price.days} ${price.days === 1 ? "day" : "days"}`],
    ["Daily rate", rupees(price.rate)],
    ["Rental subtotal", rupees(price.subtotal)],
    ["Refundable deposit", rupees(price.deposit)],
    ["Service fee", rupees(price.fee)],
    ["Total commitment", rupees(price.total)],
    ["Expense after full deposit refund", rupees(price.final)],
  ]
  return <dl className="rental-totals">{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
