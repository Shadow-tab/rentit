import { Brand } from "@/components/brand"

export function RentitLoader() {
  return (
    <div className="rentit-loader" role="status" aria-label="Loading Rent!t">
      <div className="loader-tools" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="loader-aperture">
          <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m24 3-9 15m27-5-17 1m18 22-9-15M24 45l9-15M6 35l17-1M5 12l9 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="m17 14 13 0 7 10-7 10H17l-6-10Z" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        <svg viewBox="0 0 48 48" className="loader-chuck">
          <path d="m24 3 17 10v22L24 45 7 35V13Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 8v9m14 15-9-5M10 32l9-5" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          <circle cx="24" cy="24" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
      <div className="loader-mark" aria-hidden="true"><Brand /></div>
    </div>
  )
}
