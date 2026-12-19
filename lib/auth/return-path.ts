export function returnPath(value: string | string[] | undefined) {
  if (typeof value !== "string") return "/account"
  return /^\/(?:account|bookings|favorites|list|listings\/[0-9a-f-]{36})$/i.test(value) ? value : "/account"
}
