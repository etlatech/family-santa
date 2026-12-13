import { extractPrice } from "./parser"

export const FUNDING_SOURCES = ["Venmo", "X Money", "Apple Cash", "Bank Transfer", "Zelle", "Other"] as const
export type FundingSource = (typeof FUNDING_SOURCES)[number]
export type FundingStatus = "Funded" | "Pending"

export type ParsedFunding = {
  amount: number
  contributor: string
  source: FundingSource
  note: string
  status: FundingStatus
}

const SOURCE_PATTERNS: [RegExp, FundingSource][] = [
  [/\bapple\s*cash\b/i, "Apple Cash"],
  [/\bx\s*money\b/i, "X Money"],
  [/\bbank\s*transfer\b/i, "Bank Transfer"],
  [/\bvenmo\b/i, "Venmo"],
  [/\bzelle\b/i, "Zelle"],
]

function isFundingIntent(text: string): boolean {
  return /^(?:please\s+)?(?:add|fund|contribute|chip in|pledge|promise)\b/i.test(text) || /^\+\s*\$?\s*\d/.test(text)
}

function tidyPhrase(value: string): string {
  return value
    .replace(/\b(?:apple\s*cash|x\s*money|bank\s*transfer|venmo|zelle)\b/gi, " ")
    .replace(/\bvia\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s,]+|[.\s,]+$/g, "")
    .trim()
}

export function parseFunding(raw: string): ParsedFunding | null {
  const text = raw.replace(/\u0000/g, "").replace(/\s+/g, " ").trim()
  if (!isFundingIntent(text)) return null
  const amount = extractPrice(text)
  if (amount == null || amount <= 0 || amount > 100000) return null

  let source: FundingSource = "Other"
  for (const [pattern, name] of SOURCE_PATTERNS) {
    if (pattern.test(text)) {
      source = name
      break
    }
  }

  const from = text.match(/\bfrom\s+(.+?)(?=\s+via\b|\s+for\b|\s+toward\b|$)/i)
  const contributor = from ? tidyPhrase(from[1]).slice(0, 60) : ""
  const noteMatch = text.match(/\bfor\s+(.+?)(?=\s+via\b|\s+from\b|$)/i)
  const note = noteMatch ? tidyPhrase(noteMatch[1]).slice(0, 280) : ""
  const status: FundingStatus = /\b(?:pledge|pledged|promise|promised|pending)\b/i.test(text) ? "Pending" : "Funded"
  return { amount, contributor, source, note, status }
}
