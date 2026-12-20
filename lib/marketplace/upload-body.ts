import "server-only"

export async function readUploadForm(request: Request, limit: number): Promise<FormData | null> {
  const type = request.headers.get("content-type")
  const declaredSize = Number(request.headers.get("content-length"))
  if (!type?.toLowerCase().startsWith("multipart/form-data;") ||
      !Number.isSafeInteger(declaredSize) || declaredSize < 1 || declaredSize > limit ||
      !request.body) return null

  const reader = request.body.getReader()
  const bytes = new Uint8Array(declaredSize)
  let offset = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value.byteLength > bytes.length - offset) {
        await reader.cancel()
        return null
      }
      bytes.set(value, offset)
      offset += value.byteLength
    }
    if (offset !== bytes.length) return null
    return await new Response(bytes, { headers: { "Content-Type": type } }).formData()
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}
