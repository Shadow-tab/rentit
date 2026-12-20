export function POST() {
  // Browsers need a reporting destination to emit report-only violations.
  // Discard reports so document URLs and submitted payloads stay out of application logs.
  return new Response(null, { status: 204 })
}
