import { trustedAuthHeaders } from "@/lib/auth/client-ip"
import { auth } from "@/lib/auth/server"

export const runtime = "nodejs"

function handleAuth(request: Request) {
  const init = {
    method: request.method,
    headers: trustedAuthHeaders(request.headers, process.env.VERCEL === "1"),
    body: request.body,
    duplex: "half",
    signal: request.signal,
  }
  return auth.handler(new Request(request.url, init))
}

export { handleAuth as GET, handleAuth as POST }
