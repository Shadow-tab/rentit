export const depositModes = ["SIMULATED", "DIRECT_ARRANGEMENT"] as const
export const issueCategories = ["Condition", "Missing accessories", "Handover", "Deposit", "Other"] as const
export type DepositMode = typeof depositModes[number]

export function rentalPrice(start: string, end: string, rate: number, deposit: number, feeBps: number) {
  const days = (Date.parse(end) - Date.parse(start)) / 86400000
  const subtotal = rate * days
  const fee = Math.round(subtotal * feeBps / 10000)
  return { days, rate, subtotal, deposit, fee, total: subtotal + fee + deposit, final: subtotal + fee }
}
