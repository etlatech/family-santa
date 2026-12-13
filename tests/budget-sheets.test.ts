import assert from "node:assert/strict"
import test from "node:test"
import { budgetRows, buildKpis } from "../lib/budget"
import { BUDGET_HEADERS, CART_HEADERS, WISH_HEADERS, WISHER_HEADERS, toCsv, workbook } from "../lib/sheets-format"
import { zipStored } from "../lib/zip"
import type { Cart, Wish, Wisher } from "../lib/types"

const wishers: Wisher[] = [
  { id: "w_maya", name: "Maya Chen", group: "Kids", contact: "maya", budgetLimit: 250, notes: "" },
  { id: "w_leo", name: "Leo Chen", group: "Kids", contact: "leo", budgetLimit: 180, notes: "" },
]

const wishes: Wish[] = [
  {
    id: "wish_a",
    timestamp: "2026-12-01T00:00:00.000Z",
    wisherId: "w_maya",
    wisherName: "Maya Chen",
    rawText: "falcon",
    itemName: "Falcon",
    category: "Toys & Games",
    priority: "High",
    productUrl: "",
    store: "LEGO",
    estimatedPrice: 150,
    status: "New",
    cartId: "",
    notes: "",
  },
  {
    id: "wish_b",
    timestamp: "2026-12-02T00:00:00.000Z",
    wisherId: "w_leo",
    wisherName: "Leo Chen",
    rawText: "kart",
    itemName: "Mario Kart",
    category: "Toys & Games",
    priority: "High",
    productUrl: "https://www.target.com/s?searchTerm=mario",
    store: "Target",
    estimatedPrice: 60,
    status: "Approved",
    cartId: "cart_1",
    notes: "has, a comma",
  },
]

const carts: Cart[] = [
  {
    id: "cart_1",
    store: "Target",
    wishIds: ["wish_b"],
    wishers: ["Leo Chen"],
    items: [],
    itemsSummary: "Mario Kart",
    estTotal: 60,
    cartUrl: "https://www.target.com/s?searchTerm=mario",
    approvalStatus: "Pending Approval",
    approvedBy: "",
    approvedAt: "",
    createdAt: "2026-12-02T00:00:00.000Z",
    note: "",
  },
]

test("budget remaining subtracts approved and purchased only", () => {
  const rows = budgetRows(wishers, wishes)
  assert.equal(rows[0].remaining, 250)
  assert.equal(rows[1].spent, 60)
  assert.equal(rows[1].remaining, 120)
  const kpis = buildKpis(wishers, wishes, carts)
  assert.equal(kpis.totalWishes, 2)
  assert.equal(kpis.totalEstimatedCost, 210)
  assert.equal(kpis.approvedPurchasedTotal, 60)
  assert.equal(kpis.familyBudget, 430)
  assert.equal(kpis.remainingBudget, 370)
  assert.equal(kpis.pendingCarts, 1)
  assert.equal(kpis.pendingCartTotal, 60)
})

test("sheet tabs use the family workbook headers", () => {
  const book = workbook(wishers, wishes, carts, budgetRows(wishers, wishes))
  assert.deepEqual(book.Wishers[0], WISHER_HEADERS)
  assert.deepEqual(book["Wish List"][0], WISH_HEADERS)
  assert.deepEqual(book["Prepped Carts"][0], CART_HEADERS)
  assert.deepEqual(book["Budget Summary"][0], BUDGET_HEADERS)
  assert.equal(book["Wish List"][1][2], "Maya Chen")
  const csv = toCsv(book["Wish List"])
  assert.match(csv, /"has, a comma"/)
})

test("zip archive starts with a local file header", () => {
  const archive = zipStored([{ name: "Wish List.csv", data: "a,b\r\n1,2\r\n" }])
  assert.equal(archive.readUInt32LE(0), 0x04034b50)
  assert.equal(archive.subarray(0, 2).toString(), "PK")
  assert.ok(archive.includes(Buffer.from("Wish List.csv")))
})
