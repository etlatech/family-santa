import crypto from "node:crypto"

export function twimlMessage(message: string): string {
  const safe = message.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${safe}</Message></Response>`
}

export function twilioSignatureValid(requestUrl: string, params: URLSearchParams, signature: string, token: string): boolean {
  if (!signature || !token) return false
  const keys = [...new Set(params.keys())].sort()
  let payload = requestUrl
  for (const key of keys) {
    for (const value of params.getAll(key)) payload += key + value
  }
  const expected = crypto.createHmac("sha1", token).update(Buffer.from(payload, "utf8")).digest("base64")
  const left = Buffer.from(expected)
  const right = Buffer.from(signature)
  if (left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}
