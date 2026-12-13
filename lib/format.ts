export function money(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—"
  const digits = Number.isInteger(value) ? 0 : 2
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

export function plainAmount(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return ""
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

export function formatWhen(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const minutes = Math.round((now - then) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 36) return `${hours}h ago`
  const days = Math.round(hours / 24)
  return `${days}d ago`
}

const KINSHIP = new Set(["aunt", "uncle", "grandma", "grandpa", "grandmother", "grandfather", "nana", "papa"])

export function firstName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2 && KINSHIP.has(parts[0].toLowerCase())) return parts[1]
  return parts[0] || "friend"
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}
