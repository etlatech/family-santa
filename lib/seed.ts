import { parseIncoming } from "./parser"
import { replyFor } from "./replies"
import type { CartStatus, Channel, Priority, WishStatus } from "./types"

export type SeedWisher = {
  id: string
  name: string
  group: string
  contact: string
  budgetLimit: number
  notes: string
  sortOrder: number
}

export type SeedWish = {
  id: string
  createdAt: string
  wisherId: string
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

export type SeedCart = {
  id: string
  store: string
  approvalStatus: CartStatus
  approvedBy: string
  approvedAt: string
  createdAt: string
  note: string
}

export type SeedCartItem = {
  cartId: string
  wishId: string
  position: number
}

export type SeedFunding = {
  id: string
  createdAt: string
  contributor: string
  amount: number
  source: string
  status: "Funded" | "Pending"
  note: string
  rawText: string
  wisherId: string
}

export type SeedMessage = {
  id: string
  wisherId: string
  direction: "in" | "out"
  body: string
  channel: Channel
  createdAt: string
}

export type SeedBundle = {
  wishers: SeedWisher[]
  wishes: SeedWish[]
  carts: SeedCart[]
  cartItems: SeedCartItem[]
  messages: SeedMessage[]
  funding: SeedFunding[]
}

const TEXTS = {
  falcon: "I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!",
  paint: "Also a travel watercolor set, about $28, medium priority.",
  kart: "Can I get Mario Kart 8 Deluxe? It's about $60 at Target, high priority!",
  goal: "Also a folding soccer goal from Target, around $45, medium priority.",
  kettle: "I'd like a simple electric kettle, about $40, medium priority.",
  tea: "And a loose-leaf tea sampler, low priority, maybe $22.",
  skillet: "I want a 12-inch cast iron skillet, about $55, medium priority. Preferably Lodge.",
  thermo: "Also a wireless meat thermometer, high priority, around $79.",
}

function hoursAgo(now: number, hours: number): string {
  return new Date(now - hours * 60 * 60 * 1000).toISOString()
}

function wishFrom(
  id: string,
  wisherId: string,
  wisherName: string,
  raw: string,
  when: string,
  overlay: Partial<Pick<SeedWish, "status" | "cartId" | "productUrl" | "store" | "notes">>,
): { wish: SeedWish; reply: string } {
  const parsed = parseIncoming(raw)
  if (parsed.kind !== "wish") throw new Error(`Seed wish did not parse: ${raw}`)
  return {
    wish: {
      id,
      createdAt: when,
      wisherId,
      rawText: raw,
      itemName: parsed.itemName,
      category: parsed.category,
      priority: parsed.priority,
      productUrl: overlay.productUrl ?? parsed.productUrl,
      store: overlay.store ?? parsed.store,
      estimatedPrice: parsed.estimatedPrice,
      status: overlay.status ?? "New",
      cartId: overlay.cartId ?? "",
      notes: overlay.notes ?? parsed.notes,
    },
    reply: replyFor(wisherName, parsed),
  }
}

export function buildSeed(now = Date.now()): SeedBundle {
  const maya = "Maya Chen"
  const leo = "Leo Chen"
  const rose = "Grandma Rose"
  const sam = "Uncle Sam"
  const drafted = [
    wishFrom("wish_falcon", "w_maya", maya, TEXTS.falcon, hoursAgo(now, 3), { status: "New" }),
    wishFrom("wish_paint", "w_maya", maya, TEXTS.paint, hoursAgo(now, 5), {
      status: "Researched",
      store: "Amazon",
      productUrl: "https://www.amazon.com/s?k=travel+watercolor+set",
      notes: "Parent found a travel tin.",
    }),
    wishFrom("wish_kart", "w_leo", leo, TEXTS.kart, hoursAgo(now, 9), {
      status: "Cart Prepped",
      cartId: "cart_leo_target",
      productUrl: "https://www.target.com/s?searchTerm=mario+kart+8+deluxe",
    }),
    wishFrom("wish_goal", "w_leo", leo, TEXTS.goal, hoursAgo(now, 8), {
      status: "Cart Prepped",
      cartId: "cart_leo_target",
      productUrl: "https://www.target.com/s?searchTerm=folding+soccer+goal",
    }),
    wishFrom("wish_kettle", "w_rose", rose, TEXTS.kettle, hoursAgo(now, 32), {
      status: "Approved",
      cartId: "cart_rose_amazon",
      store: "Amazon",
      productUrl: "https://www.amazon.com/s?k=electric+kettle",
    }),
    wishFrom("wish_tea", "w_rose", rose, TEXTS.tea, hoursAgo(now, 30), {
      status: "Approved",
      cartId: "cart_rose_amazon",
      store: "Amazon",
      productUrl: "https://www.amazon.com/s?k=loose+leaf+tea+sampler",
    }),
    wishFrom("wish_skillet", "w_sam", sam, TEXTS.skillet, hoursAgo(now, 100), {
      status: "Purchased",
      store: "Lodge",
      notes: "Already bought.",
      productUrl: "https://www.lodgecastiron.com/search?q=12-inch+skillet",
    }),
    wishFrom("wish_thermo", "w_sam", sam, TEXTS.thermo, hoursAgo(now, 1), { status: "New" }),
  ]

  const channels: Record<string, Channel> = {
    w_rose: "twilio",
  }
  const messages: SeedMessage[] = drafted.flatMap(({ wish, reply }) => {
    const channel = channels[wish.wisherId] ?? "web"
    const inboundAt = wish.createdAt
    const outboundAt = new Date(new Date(inboundAt).getTime() + 2000).toISOString()
    return [
      {
        id: `msg_${wish.id}_in`,
        wisherId: wish.wisherId,
        direction: "in" as const,
        body: wish.rawText,
        channel,
        createdAt: inboundAt,
      },
      {
        id: `msg_${wish.id}_out`,
        wisherId: wish.wisherId,
        direction: "out" as const,
        body: reply,
        channel,
        createdAt: outboundAt,
      },
    ]
  })

  return {
    wishers: [
      {
        id: "w_maya",
        name: maya,
        group: "Kids",
        contact: "maya",
        budgetLimit: 250,
        notes: "Age 9. Space, art, and anything she can build.",
        sortOrder: 1,
      },
      {
        id: "w_leo",
        name: leo,
        group: "Kids",
        contact: "leo",
        budgetLimit: 180,
        notes: "Age 7. Soccer after school and Mario Kart on weekends.",
        sortOrder: 2,
      },
      {
        id: "w_rose",
        name: rose,
        group: "Grandparents",
        contact: "+15555501421",
        budgetLimit: 120,
        notes: "Prefers useful gifts and good tea.",
        sortOrder: 3,
      },
      {
        id: "w_sam",
        name: sam,
        group: "Extended",
        contact: "sam",
        budgetLimit: 300,
        notes: "Grills on Sundays. Curious about gadgets.",
        sortOrder: 4,
      },
    ],
    wishes: drafted.map((entry) => entry.wish),
    carts: [
      {
        id: "cart_leo_target",
        store: "Target",
        approvalStatus: "Pending Approval",
        approvedBy: "",
        approvedAt: "",
        createdAt: hoursAgo(now, 7.5),
        note: "",
      },
      {
        id: "cart_rose_amazon",
        store: "Amazon",
        approvalStatus: "Approved",
        approvedBy: "Mrs. Claus",
        approvedAt: hoursAgo(now, 20),
        createdAt: hoursAgo(now, 28),
        note: "",
      },
    ],
    cartItems: [
      { cartId: "cart_leo_target", wishId: "wish_kart", position: 0 },
      { cartId: "cart_leo_target", wishId: "wish_goal", position: 1 },
      { cartId: "cart_rose_amazon", wishId: "wish_kettle", position: 0 },
      { cartId: "cart_rose_amazon", wishId: "wish_tea", position: 1 },
    ],
    messages,
    funding: [
      {
        id: "fund_mrs",
        createdAt: hoursAgo(now, 48),
        contributor: "Mrs. Claus",
        amount: 200,
        source: "Bank Transfer",
        status: "Funded",
        note: "Opening the holiday pot",
        rawText: "Add $200 from Mrs. Claus via Bank Transfer for the holiday pot",
        wisherId: "",
      },
      {
        id: "fund_mr",
        createdAt: hoursAgo(now, 36),
        contributor: "Mr. Claus",
        amount: 150,
        source: "X Money",
        status: "Funded",
        note: "Extra for the big gifts",
        rawText: "Add $150 from Mr. Claus via X Money",
        wisherId: "",
      },
      {
        id: "fund_rose",
        createdAt: hoursAgo(now, 6),
        contributor: "Grandma Rose",
        amount: 40,
        source: "Venmo",
        status: "Pending",
        note: "Stocking stuffers",
        rawText: "Fund $40 from Grandma Rose via Venmo for stocking stuffers",
        wisherId: "w_rose",
      },
    ],
  }
}
