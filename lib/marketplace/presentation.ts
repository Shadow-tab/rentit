export const categoryLabels: Record<string, string> = {
  "photography-videography": "Cameras",
  "generators-power": "Power",
  "tools-machinery": "Tools",
  events: "Events",
  "catering-equipment": "Catering",
  electronics: "Electronics",
  "home-appliances": "Appliances",
  furniture: "Furniture",
  "sports-outdoors": "Outdoors",
}

export function rupees(minor: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: minor % 100 ? 2 : 0,
  }).format(minor / 100)
}

export function photoSource(url: string) {
  const demo = /^https:\/\/rentit-demo\.invalid\/equipment\/([a-z-]+\.webp)$/.exec(url)
  if (demo) return `/equipment/${demo[1]}`
  return url
}

export function todayInKarachi() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Karachi" }).format(new Date())
}
