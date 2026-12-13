import { randomBytes } from "node:crypto"

export function createId(prefix: string): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
  const bytes = randomBytes(8)
  let out = ""
  for (const byte of bytes) out += alphabet[byte % alphabet.length]
  return `${prefix}_${out}`
}
