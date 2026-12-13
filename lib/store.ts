import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { budgetRows, buildKpis, summarizeFunding } from "./budget"
import { type Query, sql, transaction } from "./db"
import { StoreError } from "./errors"
import { roundMoney } from "./format"
import { createId } from "./ids"
import { cartLink, safeHttpUrl } from "./links"
import { parseFunding } from "./funding-parse"
import { parseMessage } from "./parser"
import { fundingReply, replyFor, replyForMany, type ListContext } from "./replies"
import { buildSeed, type SeedBundle } from "./seed"
import { workbook, type Workbook } from "./sheets-format"
import {
  isCartStatus,
  isPriority,
  isWishStatus,
  type Cart,
  type CartItem,
  type CartStatus,
  type Channel,
  type Message,
  type Priority,
  type Funding,
  type Wish,
  type WishStatus,
  type Wisher,
} from "./types"

type WisherRow = {
  id: string
  name: string
  group_name: string
  contact: string
  budget_limit: number | string
  notes: string
}

type WishRow = {
  id: string
  created_at: string
  wisher_id: string
  wisher_name: string
  raw_text: string
  item_name: string
  category: string
  priority: string
  product_url: string
  store: string
  estimated_price: number | string | null
  status: string
  cart_id: string
  notes: string
}

type CartJoinRow = {
  id: string
  store: string
  approval_status: string
  approved_by: string
  approved_at: string
  created_at: string
  note: string
  wish_id: string | null
  position: number | string | null
  item_name: string | null
  estimated_price: number | string | null
  product_url: string | null
  priority: string | null
  wisher_name: string | null
}

type MessageRow = {
  id: string
  wisher_id: string
  wisher_name: string
  direction: string
  body: string
  channel: string
  created_at: string
}

let readyPromise: Promise<void> | null = null

function amount(value: unknown): number | null {
  if (value == null || value === "") return null
  const parsed = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(parsed)) return null
  return roundMoney(parsed)
}

function asPriority(value: string): Priority {
  return isPriority(value) ? value : "Medium"
}

function asStatus(value: string): WishStatus {
  return isWishStatus(value) ? value : "New"
}

function asCartStatus(value: string): CartStatus {
  return isCartStatus(value) ? value : "Pending Approval"
}

export function cleanPersonName(input: string): string {
  const name = input.replace(/\s+/g, " ").trim().slice(0, 60)
  if (!/^[\p{L}\p{M}0-9][\p{L}\p{M}0-9\s.'+\-()]{0,59}$/u.test(name)) return ""
  return name
}

function isRecordId(value: string): boolean {
  return /^[A-Za-z0-9_]{1,48}$/.test(value)
}

function mapWisher(row: WisherRow): Wisher {
  return {
    id: row.id,
    name: row.name,
    group: row.group_name,
    contact: row.contact,
    budgetLimit: amount(row.budget_limit) ?? 0,
    notes: row.notes,
  }
}

function mapWish(row: WishRow): Wish {
  return {
    id: row.id,
    timestamp: row.created_at,
    wisherId: row.wisher_id,
    wisherName: row.wisher_name,
    rawText: row.raw_text,
    itemName: row.item_name,
    category: row.category,
    priority: asPriority(row.priority),
    productUrl: row.product_url,
    store: row.store,
    estimatedPrice: amount(row.estimated_price),
    status: asStatus(row.status),
    cartId: row.cart_id,
    notes: row.notes,
  }
}

function mapMessage(row: MessageRow): Message {
  return {
    id: row.id,
    wisherId: row.wisher_id,
    wisherName: row.wisher_name,
    direction: row.direction === "out" ? "out" : "in",
    body: row.body,
    channel: row.channel === "twilio" ? "twilio" : "web",
    createdAt: row.created_at,
  }
}

function snapshotPath(): string {
  if (process.env.VERCEL) return "/tmp/santa-store.json"
  return path.join(process.cwd(), "data", "store.json")
}

async function insertSeed(query: Query, seed: SeedBundle = buildSeed()) {
  for (const wisher of seed.wishers) {
    await query(
      `insert into wishers (id, name, group_name, contact, budget_limit, notes, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [wisher.id, wisher.name, wisher.group, wisher.contact, wisher.budgetLimit, wisher.notes, wisher.sortOrder],
    )
  }
  for (const cart of seed.carts) {
    await query(
      `insert into carts (id, store, approval_status, approved_by, approved_at, created_at, note)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [cart.id, cart.store, cart.approvalStatus, cart.approvedBy, cart.approvedAt, cart.createdAt, cart.note],
    )
  }
  for (const wish of seed.wishes) {
    await query(
      `insert into wishes (
         id, created_at, wisher_id, raw_text, item_name, category, priority,
         product_url, store, estimated_price, status, cart_id, notes
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        wish.id,
        wish.createdAt,
        wish.wisherId,
        wish.rawText,
        wish.itemName,
        wish.category,
        wish.priority,
        wish.productUrl,
        wish.store,
        wish.estimatedPrice,
        wish.status,
        wish.cartId,
        wish.notes,
      ],
    )
  }
  for (const item of seed.cartItems) {
    await query(`insert into cart_items (cart_id, wish_id, position) values ($1, $2, $3)`, [
      item.cartId,
      item.wishId,
      item.position,
    ])
  }
  for (const message of seed.messages) {
    await query(
      `insert into messages (id, wisher_id, direction, body, channel, external_sid, reply_to_sid, created_at)
       values ($1, $2, $3, $4, $5, null, null, $6)`,
      [message.id, message.wisherId, message.direction, message.body, message.channel, message.createdAt],
    )
  }
  for (const entry of seed.funding) {
    await query(
      `insert into funding (id, created_at, contributor, amount, source, status, note, raw_text, wisher_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        entry.id,
        entry.createdAt,
        entry.contributor,
        entry.amount,
        entry.source,
        entry.status,
        entry.note,
        entry.rawText,
        entry.wisherId || null,
      ],
    )
  }
}

async function mirror() {
  try {
    const [wishers, wishes, carts, messages, funding] = await Promise.all([
      listWishersInner(),
      listWishesInner(),
      listCartsInner(),
      listMessagesInner(300),
      listFundingInner(),
    ])
    const file = snapshotPath()
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(
      file,
      JSON.stringify(
        {
          savedAt: new Date().toISOString(),
          wishers,
          wishes,
          carts,
          messages,
          funding,
        },
        null,
        2,
      ),
    )
  } catch {
    // The hosted filesystem can be read-only. Postgres remains the source of truth there.
  }
}

export function ready(): Promise<void> {
  readyPromise ??= (async () => {
    const existing = await sql<{ id: string }>("select id from wishers limit 1")
    if (existing.length === 0) {
      await transaction(async (query) => {
        const again = await query<{ id: string }>("select id from wishers limit 1")
        if (again.length === 0) await insertSeed(query)
      })
    }
    await mirror()
  })().catch((error: unknown) => {
    readyPromise = null
    throw error
  })
  return readyPromise
}

async function listWishersInner(): Promise<Wisher[]> {
  const rows = await sql<WisherRow>(
    `select id, name, group_name, contact, budget_limit, notes
     from wishers
     order by sort_order asc, name asc`,
  )
  return rows.map(mapWisher)
}

export async function listWishers(): Promise<Wisher[]> {
  await ready()
  return listWishersInner()
}

export async function getWisher(id: string): Promise<Wisher | null> {
  await ready()
  if (!isRecordId(id)) return null
  const rows = await sql<WisherRow>(
    `select id, name, group_name, contact, budget_limit, notes from wishers where id = $1`,
    [id],
  )
  return rows[0] ? mapWisher(rows[0]) : null
}

export async function createWisher(input: {
  name: string
  group?: string
  contact?: string
  budgetLimit?: number
  notes?: string
}): Promise<Wisher> {
  await ready()
  const name = cleanPersonName(input.name)
  if (!name) throw new StoreError("Enter a name using letters or numbers.")
  const existing = await sql<{ id: string }>("select id from wishers where lower(name) = lower($1) limit 1", [name])
  if (existing[0]) {
    const wisher = await getWisher(existing[0].id)
    if (wisher) return wisher
  }
  const sort = await sql<{ next_sort: number | string }>("select coalesce(max(sort_order), 0) + 1 as next_sort from wishers")
  const id = createId("w")
  const budget = input.budgetLimit == null ? 150 : amount(input.budgetLimit)
  if (budget == null || budget < 0 || budget > 100000) throw new StoreError("Use a budget between 0 and 100000.")
  await sql(
    `insert into wishers (id, name, group_name, contact, budget_limit, notes, sort_order)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      name,
      (input.group ?? "Family").trim().slice(0, 40) || "Family",
      (input.contact ?? "").trim().slice(0, 80),
      budget,
      (input.notes ?? "Added from the text thread.").trim().slice(0, 280),
      Number(sort[0]?.next_sort ?? 1),
    ],
  )
  await mirror()
  const created = await getWisher(id)
  if (!created) throw new StoreError("Could not add that person.", 500)
  return created
}

export async function updateWisher(
  id: string,
  patch: { budgetLimit?: number; notes?: string; group?: string },
): Promise<Wisher> {
  await ready()
  const current = await getWisher(id)
  if (!current) throw new StoreError("That person is not on the family list.", 404)
  const budget = patch.budgetLimit == null ? current.budgetLimit : amount(patch.budgetLimit)
  if (budget == null || budget < 0 || budget > 100000) throw new StoreError("Use a budget between 0 and 100000.")
  await sql(`update wishers set budget_limit = $2, notes = $3, group_name = $4 where id = $1`, [
    id,
    budget,
    patch.notes == null ? current.notes : patch.notes.trim().slice(0, 280),
    patch.group == null ? current.group : patch.group.trim().slice(0, 40) || current.group,
  ])
  await mirror()
  const updated = await getWisher(id)
  if (!updated) throw new StoreError("That person is not on the family list.", 404)
  return updated
}

export async function resolveTwilioWisher(from: string, profileName: string): Promise<Wisher> {
  const wishers = await listWishers()
  const digits = from.replace(/\D/g, "")
  if (digits.length >= 10) {
    const last10 = digits.slice(-10)
    const byPhone = wishers.find((wisher) => {
      const contactDigits = wisher.contact.replace(/\D/g, "")
      return contactDigits.length >= 10 && contactDigits.slice(-10) === last10
    })
    if (byPhone) return byPhone
  }
  const profile = profileName.trim()
  if (profile) {
    const lower = profile.toLowerCase()
    const exact = wishers.find((wisher) => wisher.name.toLowerCase() === lower)
    if (exact) return exact
    const first = wishers.find((wisher) => wisher.name.toLowerCase().split(/\s+/)[0] === lower)
    if (first) return first
  }
  const fallback = profile || (from ? `Text ${from}` : "New wisher")
  return createWisher({
    name: fallback,
    contact: from.slice(0, 80),
    group: "Texts",
    budgetLimit: 150,
    notes: "Added from a text message.",
  })
}

async function listWishesInner(): Promise<Wish[]> {
  const rows = await sql<WishRow>(
    `select w.id, w.created_at, w.wisher_id, r.name as wisher_name, w.raw_text, w.item_name,
            w.category, w.priority, w.product_url, w.store, w.estimated_price, w.status, w.cart_id, w.notes
     from wishes w
     join wishers r on r.id = w.wisher_id
     order by w.created_at desc`,
  )
  return rows.map(mapWish)
}

export async function listWishes(): Promise<Wish[]> {
  await ready()
  return listWishesInner()
}

async function listCartsInner(): Promise<Cart[]> {
  const rows = await sql<CartJoinRow>(
    `select c.id, c.store, c.approval_status, c.approved_by, c.approved_at, c.created_at, c.note,
            ci.wish_id, ci.position, ws.item_name, ws.estimated_price, ws.product_url, ws.priority,
            wr.name as wisher_name
     from carts c
     left join cart_items ci on ci.cart_id = c.id
     left join wishes ws on ws.id = ci.wish_id
     left join wishers wr on wr.id = ws.wisher_id
     order by c.created_at desc, ci.position asc`,
  )
  const carts = new Map<string, Cart>()
  for (const row of rows) {
    let cart = carts.get(row.id)
    if (!cart) {
      cart = {
        id: row.id,
        store: row.store,
        wishIds: [],
        wishers: [],
        items: [],
        itemsSummary: "",
        estTotal: 0,
        cartUrl: "",
        approvalStatus: asCartStatus(row.approval_status),
        approvedBy: row.approved_by,
        approvedAt: row.approved_at,
        createdAt: row.created_at,
        note: row.note,
      }
      carts.set(row.id, cart)
    }
    if (!row.wish_id || !row.item_name) continue
    const item: CartItem = {
      wishId: row.wish_id,
      wisherName: row.wisher_name ?? "",
      itemName: row.item_name,
      estimatedPrice: amount(row.estimated_price),
      productUrl: row.product_url ?? "",
      priority: asPriority(row.priority ?? "Medium"),
    }
    cart.items.push(item)
    cart.wishIds.push(item.wishId)
    if (item.wisherName && !cart.wishers.includes(item.wisherName)) cart.wishers.push(item.wisherName)
  }
  const rank: Record<CartStatus, number> = {
    "Pending Approval": 0,
    Approved: 1,
    Purchased: 2,
    Rejected: 3,
  }
  return [...carts.values()]
    .map((cart) => {
      const estTotal = roundMoney(cart.items.reduce((total, item) => total + (item.estimatedPrice ?? 0), 0))
      return {
        ...cart,
        estTotal,
        itemsSummary: cart.items.map((item) => item.itemName).join("; "),
        cartUrl: cartLink(cart.store, cart.items),
      }
    })
    .sort((a, b) => rank[a.approvalStatus] - rank[b.approvalStatus] || b.createdAt.localeCompare(a.createdAt))
}

export async function listCarts(): Promise<Cart[]> {
  await ready()
  return listCartsInner()
}

async function listMessagesInner(limit = 20, wisherId?: string): Promise<Message[]> {
  const capped = Math.min(Math.max(limit, 1), 300)
  if (wisherId) {
    if (!isRecordId(wisherId)) return []
    const rows = await sql<MessageRow>(
      `select m.id, m.wisher_id, r.name as wisher_name, m.direction, m.body, m.channel, m.created_at
       from messages m
       join wishers r on r.id = m.wisher_id
       where m.wisher_id = $1
       order by m.created_at desc
       limit $2`,
      [wisherId, capped],
    )
    return rows.map(mapMessage).reverse()
  }
  const rows = await sql<MessageRow>(
    `select m.id, m.wisher_id, r.name as wisher_name, m.direction, m.body, m.channel, m.created_at
     from messages m
     join wishers r on r.id = m.wisher_id
     order by m.created_at desc
     limit $1`,
    [capped],
  )
  return rows.map(mapMessage)
}

export async function listMessages(limit = 20, wisherId?: string): Promise<Message[]> {
  await ready()
  return listMessagesInner(limit, wisherId)
}

export async function updateWish(
  id: string,
  patch: {
    productUrl?: string
    store?: string
    estimatedPrice?: number | null
    status?: WishStatus
    priority?: Priority
    notes?: string
  },
): Promise<Wish> {
  await ready()
  if (!isRecordId(id)) throw new StoreError("That wish is not on the list.", 404)
  await transaction(async (query) => {
    const rows = await query<WishRow>(
      `select w.id, w.created_at, w.wisher_id, r.name as wisher_name, w.raw_text, w.item_name,
              w.category, w.priority, w.product_url, w.store, w.estimated_price, w.status, w.cart_id, w.notes
       from wishes w join wishers r on r.id = w.wisher_id where w.id = $1`,
      [id],
    )
    const current = rows[0] ? mapWish(rows[0]) : null
    if (!current) throw new StoreError("That wish is not on the list.", 404)
    let productUrl = current.productUrl
    if (patch.productUrl != null) {
      const trimmed = patch.productUrl.trim()
      if (!trimmed) productUrl = ""
      else {
        productUrl = safeHttpUrl(trimmed)
        if (!productUrl) throw new StoreError("Use an http or https product link.")
      }
    }
    let price = current.estimatedPrice
    if (patch.estimatedPrice !== undefined) {
      if (patch.estimatedPrice == null) price = null
      else {
        const next = amount(patch.estimatedPrice)
        if (next == null || next < 0 || next > 100000) throw new StoreError("Enter a price between 0 and 100000.")
        price = next
      }
    }
    const status = patch.status ?? current.status
    const store = patch.store == null ? current.store : patch.store.trim().slice(0, 40)
    const priority = patch.priority ?? current.priority
    const notes = patch.notes == null ? current.notes : patch.notes.trim().slice(0, 280)
    let cartId = current.cartId
    if ((status === "New" || status === "Researched") && current.cartId) {
      cartId = ""
      await query(`delete from cart_items where cart_id = $1 and wish_id = $2`, [current.cartId, id])
      const left = await query<{ wish_id: string }>(`select wish_id from cart_items where cart_id = $1`, [current.cartId])
      if (left.length === 0) {
        await query(
          `update carts set approval_status = 'Rejected', note = $2 where id = $1 and approval_status = 'Pending Approval'`,
          [current.cartId, "All items were moved back to the list."],
        )
      }
    }
    await query(
      `update wishes
       set product_url = $2, store = $3, estimated_price = $4, status = $5, priority = $6, notes = $7, cart_id = $8
       where id = $1`,
      [id, productUrl, store, price, status, priority, notes, cartId],
    )
  })
  await mirror()
  const wishes = await listWishes()
  const updated = wishes.find((wish) => wish.id === id)
  if (!updated) throw new StoreError("That wish is not on the list.", 404)
  return updated
}

export async function createCarts(input: { wishIds?: string[]; autoGroup?: boolean }): Promise<{ carts: Cart[]; skipped: number }> {
  await ready()
  const requested = (input.wishIds ?? []).filter(isRecordId).slice(0, 40)
  const autoGroup = Boolean(input.autoGroup)
  if (!autoGroup && requested.length === 0) throw new StoreError("Select at least one wish.")
  const createdIds: string[] = []
  let skipped = 0
  await transaction(async (query) => {
    const rows = await query<WishRow>(
      `select w.id, w.created_at, w.wisher_id, r.name as wisher_name, w.raw_text, w.item_name,
              w.category, w.priority, w.product_url, w.store, w.estimated_price, w.status, w.cart_id, w.notes
       from wishes w join wishers r on r.id = w.wisher_id`,
    )
    const matched = rows.map(mapWish).filter((wish) => (requested.length === 0 ? true : requested.includes(wish.id)))
    const wishes = requested.length
      ? matched
      : matched.filter((wish) => (wish.status === "New" || wish.status === "Researched") && !wish.cartId)
    const eligible = wishes.filter((wish) => (wish.status === "New" || wish.status === "Researched") && !wish.cartId)
    skipped = Math.max(wishes.length - eligible.length, 0)
    if (eligible.length === 0) throw new StoreError("Those wishes are already in a cart or already decided.")
    const groups = new Map<string, Wish[]>()
    if (autoGroup) {
      for (const wish of eligible) {
        const key = wish.store.trim() || "No store yet"
        groups.set(key, [...(groups.get(key) ?? []), wish])
      }
    } else {
      const stores = [...new Set(eligible.map((wish) => wish.store.trim() || "No store yet"))]
      groups.set(stores.length === 1 ? stores[0] : "Mixed", eligible)
    }
    for (const [store, items] of groups) {
      const id = createId("cart")
      createdIds.push(id)
      await query(
        `insert into carts (id, store, approval_status, approved_by, approved_at, created_at, note)
         values ($1, $2, 'Pending Approval', '', '', $3, '')`,
        [id, store, new Date().toISOString()],
      )
      for (let index = 0; index < items.length; index += 1) {
        await query(`insert into cart_items (cart_id, wish_id, position) values ($1, $2, $3)`, [id, items[index].id, index])
        await query(`update wishes set status = 'Cart Prepped', cart_id = $1 where id = $2`, [id, items[index].id])
      }
    }
  })
  await mirror()
  const carts = await listCarts()
  return { carts: carts.filter((cart) => createdIds.includes(cart.id)), skipped }
}

export async function updateCart(
  id: string,
  action: "approve" | "reject" | "purchase",
  approvedBy: string,
  note: string,
): Promise<Cart> {
  await ready()
  if (!isRecordId(id)) throw new StoreError("That cart is no longer on the list.", 404)
  const name = cleanPersonName(approvedBy) || "Mrs. Claus"
  const when = new Date().toISOString()
  await transaction(async (query) => {
    const existing = await query<{ id: string }>("select id from carts where id = $1", [id])
    if (!existing[0]) throw new StoreError("That cart is no longer on the list.", 404)
    if (action === "approve") {
      await query(`update carts set approval_status = 'Approved', approved_by = $2, approved_at = $3, note = $4 where id = $1`, [
        id,
        name,
        when,
        note.trim().slice(0, 280),
      ])
      await query(`update wishes set status = 'Approved' where cart_id = $1`, [id])
      return
    }
    if (action === "purchase") {
      await query(
        `update carts
         set approval_status = 'Purchased',
             approved_by = case when approved_by = '' then $2 else approved_by end,
             approved_at = case when approved_at = '' then $3 else approved_at end
         where id = $1`,
        [id, name, when],
      )
      await query(`update wishes set status = 'Purchased' where cart_id = $1`, [id])
      return
    }
    await query(`update wishes set status = 'Researched', cart_id = '' where cart_id = $1`, [id])
    await query(`delete from cart_items where cart_id = $1`, [id])
    await query(`update carts set approval_status = 'Rejected', note = $2 where id = $1`, [
      id,
      note.trim().slice(0, 280) || "Changes requested.",
    ])
  })
  await mirror()
  const carts = await listCarts()
  const updated = carts.find((cart) => cart.id === id)
  if (!updated) throw new StoreError("That cart is no longer on the list.", 404)
  return updated
}

async function priorReply(sid: string): Promise<string | null> {
  const rows = await sql<{ body: string }>("select body from messages where reply_to_sid = $1 limit 1", [sid])
  return rows[0]?.body ?? null
}

export async function recordIncoming(input: {
  wisherId: string
  text: string
  channel: Channel
  externalSid?: string
}): Promise<{ reply: string; created: Wish[]; thread: Message[] }> {
  await ready()
  const text = input.text.replace(/\u0000/g, "").trim().slice(0, 2000)
  if (!text) throw new StoreError("Type a wish first.")
  const wisher = await getWisher(input.wisherId)
  if (!wisher) throw new StoreError("Pick a name from the family list first.", 404)
  const sid = input.externalSid?.trim().slice(0, 80) || ""
  if (sid) {
    const previous = await priorReply(sid)
    if (previous) return { reply: previous, created: [], thread: await listMessages(80, wisher.id) }
  }

  const funding = parseFunding(text)
  if (funding) {
    return recordFunding(wisher, text, input.channel, sid, funding)
  }

  const parsed = parseMessage(text).slice(0, 8)
  const wishParses = parsed.filter((item) => item.kind === "wish")
  let list: ListContext | undefined
  if (parsed.some((item) => item.kind === "list")) {
    const mine = (await listWishes()).filter((wish) => wish.wisherId === wisher.id)
    const recent = mine.slice(0, 8).reverse()
    list = {
      items: recent.map((wish) => ({
        itemName: wish.itemName,
        priority: wish.priority,
        estimatedPrice: wish.estimatedPrice,
        status: wish.status,
        store: wish.store,
      })),
      total: mine.length,
      estimated: roundMoney(mine.reduce((total, wish) => total + (wish.estimatedPrice ?? 0), 0)),
    }
  }
  const reply = wishParses.length > 1 ? replyForMany(wisher.name, wishParses) : replyFor(wisher.name, parsed[0], list)
  const createdIds: string[] = []
  let storedReply: string | null = null
  try {
    await transaction(async (query) => {
      if (sid) {
        const duplicate = await query<{ body: string }>("select body from messages where reply_to_sid = $1 limit 1", [sid])
        if (duplicate[0]) {
          storedReply = duplicate[0].body
          return
        }
      }
      const inboundAt = new Date().toISOString()
      await query(
        `insert into messages (id, wisher_id, direction, body, channel, external_sid, reply_to_sid, created_at)
         values ($1, $2, 'in', $3, $4, $5, null, $6)`,
        [createId("msg"), wisher.id, text, input.channel, sid || null, inboundAt],
      )
      for (const item of wishParses) {
        const id = createId("wish")
        createdIds.push(id)
        const productUrl = safeHttpUrl(item.productUrl)
        await query(
          `insert into wishes (
             id, created_at, wisher_id, raw_text, item_name, category, priority,
             product_url, store, estimated_price, status, cart_id, notes
           ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'New', '', $11)`,
          [
            id,
            new Date().toISOString(),
            wisher.id,
            text,
            item.itemName.slice(0, 160),
            item.category.slice(0, 40),
            item.priority,
            productUrl,
            item.store.slice(0, 40),
            item.estimatedPrice,
            item.notes.slice(0, 280),
          ],
        )
      }
      await query(
        `insert into messages (id, wisher_id, direction, body, channel, external_sid, reply_to_sid, created_at)
         values ($1, $2, 'out', $3, $4, null, $5, $6)`,
        [createId("msg"), wisher.id, reply, input.channel, sid || null, new Date().toISOString()],
      )
    })
  } catch (error) {
    if (sid && isUniqueViolation(error)) {
      const previous = await priorReply(sid)
      if (previous) return { reply: previous, created: [], thread: await listMessages(80, wisher.id) }
    }
    throw error
  }
  if (storedReply) return { reply: storedReply, created: [], thread: await listMessages(80, wisher.id) }
  await mirror()
  const wishes = await listWishes()
  return {
    reply,
    created: wishes.filter((wish) => createdIds.includes(wish.id)),
    thread: await listMessages(80, wisher.id),
  }
}

async function recordFunding(
  wisher: Wisher,
  text: string,
  channel: Channel,
  sid: string,
  funding: ReturnType<typeof parseFunding> & object,
): Promise<{ reply: string; created: Wish[]; thread: Message[] }> {
  const contributor = funding.contributor || wisher.name
  let overall = 0
  let storedReply: string | null = null
  try {
    await transaction(async (query) => {
      if (sid) {
        const duplicate = await query<{ body: string }>("select body from messages where reply_to_sid = $1 limit 1", [sid])
        if (duplicate[0]) {
          storedReply = duplicate[0].body
          return
        }
      }
      const when = new Date().toISOString()
      await query(
        `insert into messages (id, wisher_id, direction, body, channel, external_sid, reply_to_sid, created_at)
         values ($1, $2, 'in', $3, $4, $5, null, $6)`,
        [createId("msg"), wisher.id, text, channel, sid || null, when],
      )
      await query(
        `insert into funding (id, created_at, contributor, amount, source, status, note, raw_text, wisher_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          createId("fund"),
          when,
          contributor,
          funding.amount,
          funding.source,
          funding.status,
          funding.note,
          text,
          wisher.id,
        ],
      )
      const limits = await query<{ total: number | string }>("select coalesce(sum(budget_limit), 0) as total from wishers")
      const funded = await query<{ total: number | string }>(
        "select coalesce(sum(amount), 0) as total from funding where status = 'Funded'",
      )
      overall = roundMoney(Number(limits[0]?.total ?? 0) + Number(funded[0]?.total ?? 0))
      const reply = fundingReply({
        amount: funding.amount,
        contributor,
        source: funding.source,
        note: funding.note,
        status: funding.status,
        overall,
      })
      storedReply = reply
      await query(
        `insert into messages (id, wisher_id, direction, body, channel, external_sid, reply_to_sid, created_at)
         values ($1, $2, 'out', $3, $4, null, $5, $6)`,
        [createId("msg"), wisher.id, reply, channel, sid || null, new Date().toISOString()],
      )
    })
  } catch (error) {
    if (sid && isUniqueViolation(error)) {
      const previous = await priorReply(sid)
      if (previous) return { reply: previous, created: [], thread: await listMessages(80, wisher.id) }
    }
    throw error
  }
  if (!storedReply) {
    const previous = sid ? await priorReply(sid) : null
    return { reply: previous ?? "Thank you. That gift fund is already on the list.", created: [], thread: await listMessages(80, wisher.id) }
  }
  await mirror()
  return { reply: storedReply, created: [], thread: await listMessages(80, wisher.id) }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error === "object" && error && "code" in error && error.code === "23505") return true
  const message = error instanceof Error ? error.message : ""
  return /duplicate key|unique constraint/i.test(message)
}

export async function resetDemo(): Promise<void> {
  await ready()
  const seed = buildSeed()
  await transaction(async (query) => {
    await query("delete from messages")
    await query("delete from cart_items")
    await query("delete from wishes")
    await query("delete from carts")
    await query("delete from funding")
    await query("delete from wishers")
    await insertSeed(query, seed)
  })
  await mirror()
}

type FundingRow = {
  id: string
  created_at: string
  contributor: string
  amount: number | string
  source: string
  status: string
  note: string
  raw_text: string
  wisher_id: string | null
}

function mapFunding(row: FundingRow): Funding {
  return {
    id: row.id,
    timestamp: row.created_at,
    contributor: row.contributor,
    amount: amount(row.amount) ?? 0,
    source: row.source,
    status: row.status === "Pending" ? "Pending" : "Funded",
    note: row.note,
    rawText: row.raw_text,
    wisherId: row.wisher_id ?? "",
  }
}

async function listFundingInner(): Promise<Funding[]> {
  const rows = await sql<FundingRow>(
    `select id, created_at, contributor, amount, source, status, note, raw_text, wisher_id
     from funding
     order by created_at desc`,
  )
  return rows.map(mapFunding)
}

export async function listFunding(): Promise<Funding[]> {
  await ready()
  return listFundingInner()
}

export async function getFundingView() {
  await ready()
  const [wishers, entries] = await Promise.all([listWishers(), listFunding()])
  return { wishers, entries, summary: summarizeFunding(wishers, entries) }
}

export async function getDashboard() {
  await ready()
  const [wishers, wishes, carts, messages, funding] = await Promise.all([
    listWishers(),
    listWishes(),
    listCarts(),
    listMessages(18),
    listFunding(),
  ])
  const summary = summarizeFunding(wishers, funding)
  return {
    wishers,
    wishes,
    carts,
    messages,
    funding,
    summary,
    kpis: buildKpis(wishers, wishes, carts, summary.funded),
    budgets: budgetRows(wishers, wishes),
  }
}

export async function currentWorkbook(): Promise<Workbook> {
  await ready()
  const [wishers, wishes, carts, funding] = await Promise.all([
    listWishers(),
    listWishes(),
    listCarts(),
    listFunding(),
  ])
  return workbook(wishers, wishes, carts, budgetRows(wishers, wishes), funding)
}
