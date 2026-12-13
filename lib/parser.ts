import type { Priority } from "./types"

export type IncomingKind = "wish" | "list" | "greeting" | "thanks" | "unclear"

export type ParsedIncoming = {
  kind: IncomingKind
  itemName: string
  category: string
  priority: Priority
  priorityExplicit: boolean
  estimatedPrice: number | null
  store: string
  productUrl: string
  notes: string
}

const URL_RE = /https?:\/\/[^\s<>"']+/gi

const STORES: [string, string][] = [
  ["barnes & noble", "Barnes & Noble"],
  ["home depot", "Home Depot"],
  ["best buy", "Best Buy"],
  ["williams sonoma", "Williams Sonoma"],
  ["amazon", "Amazon"],
  ["target", "Target"],
  ["walmart", "Walmart"],
  ["etsy", "Etsy"],
  ["lego", "LEGO"],
  ["apple", "Apple"],
  ["nike", "Nike"],
  ["rei", "REI"],
  ["ebay", "eBay"],
  ["costco", "Costco"],
  ["ikea", "IKEA"],
  ["nordstrom", "Nordstrom"],
  ["sephora", "Sephora"],
  ["lodge", "Lodge"],
]

const HOSTS: [RegExp, string][] = [
  [/amazon\./i, "Amazon"],
  [/target\./i, "Target"],
  [/walmart\./i, "Walmart"],
  [/bestbuy\./i, "Best Buy"],
  [/etsy\./i, "Etsy"],
  [/lego\./i, "LEGO"],
  [/apple\./i, "Apple"],
  [/rei\./i, "REI"],
  [/nike\./i, "Nike"],
  [/ebay\./i, "eBay"],
  [/costco\./i, "Costco"],
  [/ikea\./i, "IKEA"],
  [/nordstrom\./i, "Nordstrom"],
  [/homedepot\./i, "Home Depot"],
  [/bookshop\./i, "Bookshop"],
  [/barnesandnoble\./i, "Barnes & Noble"],
  [/lodgecastiron\./i, "Lodge"],
]

const CATEGORIES: { category: string; keys: string[] }[] = [
  { category: "Toys & Games", keys: ["lego", "board game", "action figure", "hot wheels", "mario kart", "doll", "puzzle", "nerf", "plush", "toy"] },
  { category: "Kitchen", keys: ["cast iron", "thermometer", "coffee maker", "electric kettle", "skillet", "kettle", "saucepan", "knife", "mug", "cookware"] },
  { category: "Electronics", keys: ["noise-cancelling", "headphones", "headphone", "airpods", "macbook", "iphone", "ipad", "kindle", "nintendo", "speaker", "laptop", "tablet", "charger", "camera", "console"] },
  { category: "Books", keys: ["hardcover", "paperback", "novel", "book"] },
  { category: "Clothing", keys: ["sneakers", "sweater", "hoodie", "jacket", "pajama", "socks", "sock", "scarf", "shirt", "shoes", "hat"] },
  { category: "Sports", keys: ["basketball", "soccer", "bicycle", "tennis", "skates", "yoga", "bike"] },
  { category: "Arts & Crafts", keys: ["watercolor", "sketchbook", "crayon", "marker", "paint", "yarn", "craft"] },
  { category: "Food & Treats", keys: ["chocolate", "sampler", "cookie", "candy", "snack", "tea"] },
  { category: "Beauty", keys: ["skincare", "perfume", "lotion", "lipstick"] },
  { category: "Home", keys: ["blanket", "candle", "pillow", "lamp", "vase", "throw"] },
  { category: "Experiences", keys: ["membership", "tickets", "lesson", "class", "spa day"] },
  { category: "Hobbies", keys: ["telescope", "binoculars", "model train", "fishing rod"] },
]

const BRANDS: [RegExp, string][] = [
  [/\blego\b/gi, "LEGO"],
  [/\biphones\b/gi, "iPhones"],
  [/\biphone\b/gi, "iPhone"],
  [/\bipads\b/gi, "iPads"],
  [/\bipad\b/gi, "iPad"],
  [/\bairpods\b/gi, "AirPods"],
  [/\bmacbooks\b/gi, "MacBooks"],
  [/\bmacbook\b/gi, "MacBook"],
  [/\bkindle\b/gi, "Kindle"],
  [/\bnintendo\b/gi, "Nintendo"],
  [/\bplaystation\b/gi, "PlayStation"],
  [/\bxbox\b/gi, "Xbox"],
]

function blank(kind: IncomingKind): ParsedIncoming {
  return {
    kind,
    itemName: "",
    category: "General",
    priority: "Medium",
    priorityExplicit: false,
    estimatedPrice: null,
    store: "",
    productUrl: "",
    notes: "",
  }
}

function cleanUrl(url: string): string {
  return url.replace(/[),.;!?]+$/g, "")
}

function parseMoney(whole: string, cents?: string): number | null {
  const normalized = `${whole.replace(/,/g, "")}${cents ? `.${cents}` : ""}`
  const value = Number(normalized)
  if (!Number.isFinite(value) || value < 0 || value > 100000) return null
  return Math.round(value * 100) / 100
}

export function extractPrice(text: string): number | null {
  const dollar = text.match(/\$\s*((?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.(\d{2}))?/)
  if (dollar) return parseMoney(dollar[1], dollar[2])
  const words = text.match(/\b((?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.(\d{2}))?\s*(?:dollars|usd|bucks)\b/i)
  if (words) return parseMoney(words[1], words[2])
  const approx = text.match(/\b(?:around|about|under|over|maybe|approximately|approx)\s+\$?\s*((?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.(\d{2}))?\b/i)
  if (approx) return parseMoney(approx[1], approx[2])
  return null
}

function extractPriority(text: string): { priority: Priority; explicit: boolean } {
  const hits: { index: number; priority: Priority }[] = []
  const rules: [RegExp, Priority][] = [
    [/\bhigh[\s-]*priority\b|\bpriority\s*[:-]?\s*high\b|\burgent\b|\basap\b|\bmust[-\s]?have\b|\btop priority\b/gi, "High"],
    [/\blow[\s-]*priority\b|\bpriority\s*[:-]?\s*low\b|\bstocking stuffer\b|\bnice to have\b|\bwould be nice\b|\bsomeday\b/gi, "Low"],
    [/\bmedium[\s-]*priority\b|\bmid[\s-]*priority\b|\bpriority\s*[:-]?\s*medium\b/gi, "Medium"],
  ]
  for (const [pattern, priority] of rules) {
    for (const match of text.matchAll(pattern)) {
      hits.push({ index: match.index ?? 0, priority })
    }
  }
  if (hits.length === 0) return { priority: "Medium", explicit: false }
  hits.sort((a, b) => a.index - b.index)
  return { priority: hits[hits.length - 1].priority, explicit: true }
}

function extractStore(text: string): string {
  const alternation = STORES.map(([name]) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
  const match = text.match(new RegExp(`\\b(?:from|at|on)\\s+(${alternation})\\b`, "i"))
  if (!match) return ""
  const found = STORES.find(([name]) => name.toLowerCase() === match[1].toLowerCase())
  return found ? found[1] : ""
}

function storeFromHost(url: string): string {
  try {
    const host = new URL(url).hostname
    const found = HOSTS.find(([pattern]) => pattern.test(host))
    return found ? found[1] : ""
  } catch {
    return ""
  }
}

function extractNotes(text: string): string {
  const pref = text.match(/\bpreferably\b[^.]*/i)
  if (!pref) return ""
  const note = pref[0].replace(/\s+/g, " ").trim().replace(/[,;]+$/g, "")
  return note.charAt(0).toUpperCase() + note.slice(1)
}

function categorize(text: string): string {
  const hay = text.toLowerCase()
  let best = { category: "General", length: 0 }
  for (const rule of CATEGORIES) {
    for (const key of rule.keys) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:es|s)?(?:[^a-z0-9]|$)`, "i")
      if (pattern.test(hay) && key.length > best.length) {
        best = { category: rule.category, length: key.length }
      }
    }
  }
  return best.category
}

function polishName(input: string): string {
  const small = new Set(["of", "and", "for", "with", "in", "on"])
  const words = input
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      if (/[A-Z]/.test(word.slice(1)) && /[a-z]/.test(word)) return word
      const lower = word.toLowerCase()
      if (index > 0 && small.has(lower)) return lower
      return lower.replace(/(^|-)(\p{L})/gu, (_match, prefix: string, letter: string) => prefix + letter.toUpperCase())
    })
  let name = words.join(" ")
  name = name.replace(/\b(\d+)-(\p{L})/gu, (_match, amount: string, letter: string) => `${amount}-${letter.toLowerCase()}`)
  for (const [pattern, brand] of BRANDS) name = name.replace(pattern, brand)
  return name.replace(/\s+/g, " ").trim()
}

function nameFromUrl(url: string): string {
  try {
    const parsed = new URL(url)
    const query =
      parsed.searchParams.get("k") ||
      parsed.searchParams.get("searchTerm") ||
      parsed.searchParams.get("q") ||
      parsed.searchParams.get("_nkw")
    const ignore = new Set(["dp", "gp", "product", "p", "en-us", "en-gb", "en", "us", "s", "shop", "ip", "w", "search"])
    const parts = parsed.pathname
      .split("/")
      .filter(Boolean)
      .filter((part) => !ignore.has(part.toLowerCase()))
      .filter((part) => !/^[A-Z0-9]{8,}$/.test(part))
      .filter((part) => !/^\d+$/.test(part))
    const slug = parts.sort((a, b) => b.length - a.length)[0] ?? ""
    const fromSlug = slug.replace(/[-_]+/g, " ").replace(/\b\d{4,}\b/g, " ").replace(/\s+/g, " ").trim()
    if (fromSlug.length >= 3) return polishName(fromSlug)
    if (query) return polishName(query.replace(/\+/g, " "))
    return ""
  } catch {
    return ""
  }
}

function stripLead(input: string): string {
  let current = input
  let previous = ""
  const patterns = [
    /^(?:hey|hi|hello|hiya)[,!]?\s+/i,
    /^santa[,!]?\s+/i,
    /^(?:i(?:'d| would)?\s+(?:really\s+)?(?:like|love|want|need|wish for)|please\s+(?:get|add)|can i\s+(?:please\s+)?(?:have|get)|add|get me|put)\s+/i,
    /^(?:and|also|oh|plus|then)\s+/i,
    /^(?:a|an|the)\s+/i,
    /^(?:simple|nice|good|little|just|some|basic)\s+/i,
  ]
  while (current !== previous) {
    previous = current
    for (const pattern of patterns) current = current.replace(pattern, "")
  }
  return current
}

function extractItemName(text: string): string {
  const storeAlt = STORES.map(([name]) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
  let source = text.replace(URL_RE, " ")
  source = source.replace(/\$\s*(?:(?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.\d{2})?/g, " ")
  source = source.replace(/\b(?:(?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.\d{2})?\s*(?:dollars|usd|bucks)\b/gi, " ")
  source = source.replace(/\b(?:around|about|under|over|maybe|approximately|approx)\b/gi, " ")
  source = source.replace(/\b(?:high|medium|low|mid|top)[\s-]*priority\b/gi, " ")
  source = source.replace(/\bpriority\s*[:-]?\s*(?:high|medium|low)\b/gi, " ")
  source = source.replace(/\b(?:urgent|asap|must[-\s]?have|nice to have|stocking stuffer|someday|would be nice)\b/gi, " ")
  source = source.replace(new RegExp(`\\b(?:from|at|on)\\s+(?:${storeAlt})\\b`, "gi"), " ")
  source = source.replace(/\bpreferably\b[^.]*/gi, " ")
  source = source.replace(/\b(?:for christmas|this year|please|thanks|thank you)\b/gi, " ")
  source = source.split(/[.!?;]/)[0] ?? source
  source = stripLead(source)
  source = source.replace(/[,/]+/g, " ").replace(/\s+/g, " ").trim()
  source = source.replace(/^[\s,.-]+|[\s,.-]+$/g, "")
  source = stripLead(source)
  source = source.replace(/(?:\s+(?:for|from|at|with|please|thanks))+$/i, "")
  return polishName(source)
}

function isList(text: string): boolean {
  return /\b(?:what(?:'|’)?s|what is)\s+on my list\b|\b(?:what(?:'|’)?s|what is)\s+my list\b|\bshow(?: me)? my (?:list|wishes)\b|\bmy wish(?:es| list)\b|\bwhat have i asked for\b/i.test(text)
}

function isThanks(text: string): boolean {
  return /^(?:thanks|thank you|ty|thx)[!.\s]*$/i.test(text)
}

function isGreeting(text: string): boolean {
  return /^(?:hey|hi|hello|hiya|yo|howdy|ho ho ho)(?:\s+santa)?(?:\s+there)?[!.\s]*$/i.test(text)
}

export function parseIncoming(raw: string): ParsedIncoming {
  const text = raw.replace(/\u0000/g, "").replace(/\s+/g, " ").trim()
  if (!text) return blank("unclear")
  if (isList(text)) return blank("list")
  if (isThanks(text)) return blank("thanks")
  if (isGreeting(text)) return blank("greeting")

  const urls = (text.match(URL_RE) ?? []).map(cleanUrl)
  const productUrl = urls[0] ?? ""
  const explicitStore = extractStore(text)
  const hostStore = productUrl ? storeFromHost(productUrl) : ""
  const brandStore = !explicitStore && !hostStore && /\blego\b/i.test(text) ? "LEGO" : ""
  const store = explicitStore || hostStore || brandStore
  let itemName = extractItemName(text)
  if (itemName.length < 2 && productUrl) itemName = nameFromUrl(productUrl)
  if (itemName.length < 2) {
    return { ...blank("unclear"), productUrl, store, estimatedPrice: extractPrice(text), notes: extractNotes(text) }
  }

  const { priority, explicit } = extractPriority(text)
  const notes = extractNotes(text)
  const bareInterjection = /^(?:hmm+|hm+|lol|lmao|ok|okay|yes|no|yep|nope|idk|wow|cool|nice|sure|k|haha|hehe|what|why|how)$/i.test(itemName)
  if (bareInterjection && !productUrl && extractPrice(text) == null && !explicit && !store) {
    return blank("unclear")
  }
  return {
    kind: "wish",
    itemName,
    category: categorize(`${itemName} ${text} ${store}`),
    priority,
    priorityExplicit: explicit,
    estimatedPrice: extractPrice(text),
    store,
    productUrl,
    notes,
  }
}

export function parseMessage(raw: string): ParsedIncoming[] {
  const trimmed = raw.replace(/\u0000/g, "").trim()
  if (!trimmed) return [blank("unclear")]
  const lines = trimmed.split(/\n+/).map((line) => line.trim()).filter(Boolean)
  if (lines.length > 1) {
    const parsed = lines.map((line) => parseIncoming(line))
    const wishes = parsed.filter((item) => item.kind === "wish")
    if (wishes.length >= 2) return wishes
  }
  return [parseIncoming(trimmed)]
}
