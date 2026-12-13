import assert from "node:assert/strict"
import test from "node:test"
import { parseIncoming, parseMessage } from "../lib/parser"
import { replyFor } from "../lib/replies"

function expectWish(
  text: string,
  expected: Partial<ReturnType<typeof parseIncoming>>,
) {
  const parsed = parseIncoming(text)
  assert.equal(parsed.kind, "wish", `${text} => ${JSON.stringify(parsed)}`)
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(parsed[key as keyof typeof parsed], value, `${text} field ${key}: ${JSON.stringify(parsed)}`)
  }
}

test("parses a natural high-priority LEGO wish", () => {
  expectWish("I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!", {
    itemName: "LEGO Star Wars Millennium Falcon",
    category: "Toys & Games",
    priority: "High",
    priorityExplicit: true,
    estimatedPrice: 150,
    store: "LEGO",
    productUrl: "",
    notes: "",
  })
})

test("parses store, low priority, and clothing", () => {
  expectWish("Cozy wool socks from Target, about $15, low priority", {
    itemName: "Cozy Wool Socks",
    category: "Clothing",
    priority: "Low",
    estimatedPrice: 15,
    store: "Target",
  })
})

test("parses a product link plus a spoken item", () => {
  expectWish(
    "https://www.amazon.com/s?k=noise+cancelling+headphones noise-cancelling headphones, medium priority, around $199",
    {
      itemName: "Noise-Cancelling Headphones",
      category: "Electronics",
      priority: "Medium",
      estimatedPrice: 199,
      store: "Amazon",
      productUrl: "https://www.amazon.com/s?k=noise+cancelling+headphones",
    },
  )
})

test("names a product from a bare LEGO url", () => {
  expectWish("https://www.lego.com/en-us/product/millennium-falcon-75192", {
    itemName: "Millennium Falcon",
    category: "Toys & Games",
    store: "LEGO",
    estimatedPrice: null,
    priorityExplicit: false,
  })
})

test("keeps preference notes and unit sizing", () => {
  expectWish("I want a 12-inch cast iron skillet, about $55, medium priority. Preferably Lodge.", {
    itemName: "12-inch Cast Iron Skillet",
    category: "Kitchen",
    priority: "Medium",
    estimatedPrice: 55,
    notes: "Preferably Lodge",
  })
})

test("reads a second sentence for price and store", () => {
  expectWish("Can I get Mario Kart 8 Deluxe? It's about $60 at Target, high priority!", {
    itemName: "Mario Kart 8 Deluxe",
    category: "Toys & Games",
    priority: "High",
    estimatedPrice: 60,
    store: "Target",
  })
})

test("strips filler from a kettle wish", () => {
  expectWish("I'd like a simple electric kettle, about $40, medium priority.", {
    itemName: "Electric Kettle",
    category: "Kitchen",
    estimatedPrice: 40,
    priority: "Medium",
  })
})

test("parses tea, soccer, watercolor, telescope, and thermometer", () => {
  expectWish("And a loose-leaf tea sampler, low priority, maybe $22.", {
    itemName: "Loose-Leaf Tea Sampler",
    category: "Food & Treats",
    priority: "Low",
    estimatedPrice: 22,
  })
  expectWish("Also a folding soccer goal from Target, around $45, medium priority.", {
    itemName: "Folding Soccer Goal",
    category: "Sports",
    store: "Target",
    estimatedPrice: 45,
  })
  expectWish("Also a travel watercolor set, about $28, medium priority.", {
    itemName: "Travel Watercolor Set",
    category: "Arts & Crafts",
    estimatedPrice: 28,
  })
  expectWish("I really want a red telescope, around $80, high priority!", {
    itemName: "Red Telescope",
    category: "Hobbies",
    priority: "High",
    estimatedPrice: 80,
  })
  expectWish("Also a wireless meat thermometer, high priority, around $79.", {
    itemName: "Wireless Meat Thermometer",
    category: "Kitchen",
    priority: "High",
    estimatedPrice: 79,
  })
})

test("parses comma prices", () => {
  expectWish("A MacBook Air for about $1,299", {
    itemName: "MacBook Air",
    category: "Electronics",
    estimatedPrice: 1299,
    priorityExplicit: false,
  })
})

test("detects list, greeting, thanks, and unclear notes", () => {
  assert.equal(parseIncoming("what's on my list?").kind, "list")
  assert.equal(parseIncoming("whats on my list").kind, "list")
  assert.equal(parseIncoming("Hey Santa").kind, "greeting")
  assert.equal(parseIncoming("Thanks!").kind, "thanks")
  assert.equal(parseIncoming("hmm").kind, "unclear")
})

test("splits two wishes on separate lines", () => {
  const parsed = parseMessage("Cozy wool socks from Target, about $15, low priority\nI really want a red telescope, around $80, high priority!")
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].itemName, "Cozy Wool Socks")
  assert.equal(parsed[1].itemName, "Red Telescope")
})

test("confirmation names the parsed fields", () => {
  const parsed = parseIncoming("I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!")
  const reply = replyFor("Maya Chen", parsed)
  assert.match(reply, /Maya/)
  assert.match(reply, /LEGO Star Wars Millennium Falcon/)
  assert.match(reply, /High priority/)
  assert.match(reply, /\$150/)
  assert.match(reply, /LEGO/)
  assert.match(reply, /Toys & Games/)
})
