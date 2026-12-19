export async function ownerPost(path: string, payload: unknown) {
  const multipart = payload instanceof FormData
  const response = await fetch(path, {
    method: "POST",
    headers: multipart ? undefined : { "Content-Type": "application/json" },
    body: multipart ? payload : JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Couldn’t save your changes.")
  return data as { id: string; slug?: string }
}
