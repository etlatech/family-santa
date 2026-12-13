const SEARCH: Record<string, (query: string) => string> = {
  Amazon: (query) => `https://www.amazon.com/s?k=${query}`,
  Target: (query) => `https://www.target.com/s?searchTerm=${query}`,
  Walmart: (query) => `https://www.walmart.com/search?q=${query}`,
  "Best Buy": (query) => `https://www.bestbuy.com/site/searchpage.jsp?st=${query}`,
  Etsy: (query) => `https://www.etsy.com/search?q=${query}`,
  LEGO: (query) => `https://www.lego.com/en-us/search?q=${query}`,
  Apple: (query) => `https://www.apple.com/us/search/${query}?src=globalnav`,
  REI: (query) => `https://www.rei.com/search?q=${query}`,
  Nike: (query) => `https://www.nike.com/w?q=${query}`,
  eBay: (query) => `https://www.ebay.com/sch/i.html?_nkw=${query}`,
  Costco: (query) => `https://www.costco.com/CatalogSearch?keyword=${query}`,
  IKEA: (query) => `https://www.ikea.com/us/en/search/?q=${query}`,
  Lodge: (query) => `https://www.lodgecastiron.com/search?q=${query}`,
}

export function safeHttpUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ""
  try {
    const url = new URL(trimmed)
    if (url.protocol !== "http:" && url.protocol !== "https:") return ""
    return url.toString()
  } catch {
    return ""
  }
}

export function cartLink(
  store: string,
  items: { itemName: string; productUrl: string }[],
): string {
  const urls = items.map((item) => safeHttpUrl(item.productUrl)).filter(Boolean)
  if (items.length === 1 && urls[0]) return urls[0]
  const query = encodeURIComponent(items.map((item) => item.itemName).filter(Boolean).join(" "))
  const builder = SEARCH[store]
  if (builder && query) return builder(query)
  const unnamed = store === "Mixed" || store === "Other" || store === "No store yet"
  const fallback = [unnamed ? "" : store, ...items.map((item) => item.itemName)]
    .filter(Boolean)
    .join(" ")
  return `https://www.google.com/search?q=${encodeURIComponent(fallback)}`
}
