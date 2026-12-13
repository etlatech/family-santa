import { firstName, money } from "./format"
import type { FundingStatus } from "./funding-parse"
import type { ParsedIncoming } from "./parser"
import type { WishSummary } from "./types"

export type ListContext = {
  items: WishSummary[]
  total: number
  estimated: number
}

function detailLine(parsed: ParsedIncoming): string {
  const bits = [
    parsed.category,
    `${parsed.priority} priority`,
    parsed.estimatedPrice != null ? money(parsed.estimatedPrice) : "price not set",
    parsed.store || "store not set",
  ]
  const note = parsed.notes ? ` Note: ${parsed.notes}.` : ""
  const hint = parsed.priorityExplicit ? "" : " Say high or low if that priority is off."
  return `${bits.join(" · ")}.${note}${hint}`
}

export function replyFor(name: string, parsed: ParsedIncoming, list?: ListContext): string {
  const who = firstName(name)
  if (parsed.kind === "list") {
    if (!list || list.total === 0) {
      return `${who}, your list is empty so far. Tell me a gift, a rough price, or paste a link.`
    }
    const lines = list.items.map((item, index) => {
      const price = item.estimatedPrice != null ? money(item.estimatedPrice) : "no price"
      const store = item.store ? ` — ${item.store}` : ""
      return `${index + 1}. ${item.itemName} — ${item.priority} — ${price} — ${item.status}${store}`
    })
    const more = list.total > list.items.length ? `\nShowing ${list.items.length} of ${list.total}.` : ""
    const total = list.estimated > 0 ? `, about ${money(list.estimated)}` : ""
    return `${who}, you have ${list.total} ${list.total === 1 ? "wish" : "wishes"}${total}:\n${lines.join("\n")}${more}\nSend another whenever.`
  }
  if (parsed.kind === "greeting") {
    return `Hi ${who}. Tell me a gift the way you'd text a friend, or paste a product link. You can also ask what's on my list.`
  }
  if (parsed.kind === "thanks") {
    return `Anytime, ${who}. Send the next wish whenever you're ready.`
  }
  if (parsed.kind === "unclear") {
    return `I want that on your list, ${who}, but I couldn't tell what the gift is. Name the item, a rough price, or paste a link.`
  }
  return `Added, ${who}: ${parsed.itemName}. ${detailLine(parsed)} Send another, or ask what's on my list.`
}

export function replyForMany(name: string, parsed: ParsedIncoming[], list?: ListContext): string {
  const wishes = parsed.filter((item) => item.kind === "wish")
  if (wishes.length === 0) return replyFor(name, parsed[0] ?? { kind: "unclear", itemName: "", category: "General", priority: "Medium", priorityExplicit: false, estimatedPrice: null, store: "", productUrl: "", notes: "" }, list)
  if (wishes.length === 1 && parsed.length === 1) return replyFor(name, wishes[0], list)
  const who = firstName(name)
  const lines = wishes.map((item) => {
    const price = item.estimatedPrice != null ? money(item.estimatedPrice) : "no price"
    const store = item.store ? ` — ${item.store}` : ""
    return `• ${item.itemName} — ${item.priority} — ${price}${store}`
  })
  return `Added ${wishes.length} wishes, ${who}:\n${lines.join("\n")}\nAsk what's on my list anytime.`
}

export function fundingReply(input: {
  amount: number
  contributor: string
  source: string
  note: string
  status: FundingStatus
  overall: number
}): string {
  const detail = `${money(input.amount)} from ${input.contributor} via ${input.source}`
  const note = input.note ? ` Note: ${input.note}.` : ""
  if (input.status === "Pending") {
    return `Thank you. I set aside a pending ${detail}.${note} It joins the holiday budget when it arrives. The family budget is ${money(input.overall)}.`
  }
  return `Thank you. ${detail} is in the holiday pot.${note} The family budget is now ${money(input.overall)}.`
}
