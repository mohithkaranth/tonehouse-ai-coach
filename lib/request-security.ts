export function isSameCoachOrigin(request: Request, configured = process.env.NEXTAUTH_URL) {
  try {
    const expected = new URL(configured || request.url).origin;
    return request.headers.get("origin") === expected &&
      !["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") ?? "");
  } catch {
    return false;
  }
}

// Bound both advertised and actual bytes before buffering the body.
export async function readBoundedBody(request: Request, maxBytes: number): Promise<string | null> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
