export const PRIORITIES = ["High", "Medium", "Low"] as const
export const WISH_STATUSES = ["New", "Researched", "Cart Prepped", "Approved", "Purchased"] as const
export const CART_STATUSES = ["Pending Approval", "Approved", "Rejected", "Purchased"] as const

export type Priority = (typeof PRIORITIES)[number]
export type WishStatus = (typeof WISH_STATUSES)[number]
export type CartStatus = (typeof CART_STATUSES)[number]
export type Channel = "web" | "twilio"

export type Wisher = {
  id: string
  name: string
  group: string
  contact: string
  budgetLimit: number
  notes: string
}

export type Wish = {
  id: string
  timestamp: string
  wisherId: string
  wisherName: string
  rawText: string
  itemName: string
  category: string
  priority: Priority
  productUrl: string
  store: string
  estimatedPrice: number | null
  status: WishStatus
  cartId: string
  notes: string
}

export type CartItem = {
  wishId: string
  wisherName: string
  itemName: string
  estimatedPrice: number | null
  productUrl: string
  priority: Priority
}

export type Cart = {
  id: string
  store: string
  wishIds: string[]
  wishers: string[]
  items: CartItem[]
  itemsSummary: string
  estTotal: number
  cartUrl: string
  approvalStatus: CartStatus
  approvedBy: string
  approvedAt: string
  createdAt: string
  note: string
}

export type Message = {
  id: string
  wisherId: string
  wisherName: string
  direction: "in" | "out"
  body: string
  channel: Channel
  createdAt: string
}

export type Funding = {
  id: string
  timestamp: string
  contributor: string
  amount: number
  source: string
  status: "Funded" | "Pending"
  note: string
  rawText: string
  wisherId: string
}

export type WishSummary = {
  itemName: string
  priority: Priority
  estimatedPrice: number | null
  status: WishStatus
  store: string
}

export function isPriority(value: string): value is Priority {
  return (PRIORITIES as readonly string[]).includes(value)
}

export function isWishStatus(value: string): value is WishStatus {
  return (WISH_STATUSES as readonly string[]).includes(value)
}

export function isCartStatus(value: string): value is CartStatus {
  return (CART_STATUSES as readonly string[]).includes(value)
}
