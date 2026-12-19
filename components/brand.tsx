export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <svg className="brand" viewBox={compact ? "0 0 58 45" : "0 0 161 45"} role="img" aria-label="Rent!t">
      <path fill="currentColor" fillRule="evenodd" d="M3 6h14c9 0 14 5 14 12 0 5-3 9-7 11l9 10H22l-8-9h-3v9H3zm8 7v10h6c4 0 6-2 6-5s-2-5-6-5z" />
      {!compact && <path fill="currentColor" fillRule="evenodd" d="M47 14c8 0 13 6 13 13v3H42c1 3 3 4 6 4 3 0 5-1 8-3l3 5c-3 3-7 4-12 4-8 0-14-5-14-13 0-7 6-13 14-13zm-5 11h10c0-3-2-5-5-5s-5 2-5 5zm23-10h8v3c2-3 5-4 9-4 6 0 10 4 10 10v15h-8V26c0-4-2-5-5-5s-6 2-6 6v12h-8zm35-7h8v7h7v6h-7v9c0 3 2 4 6 3v6c-9 2-14-1-14-8V21h-4v-6h4zm43 0h8v7h8v6h-8v9c0 3 2 4 7 3v6c-10 2-15-1-15-8V21h-4v-6h4z" />}
      <g className="brand-bang" fill="var(--brand-accent)" transform={compact ? "translate(-83 0)" : undefined}>
        <path d="M123 6h11l-5 23h-8z" />
        <circle cx="124" cy="35.5" r="4.6" />
      </g>
    </svg>
  )
}
