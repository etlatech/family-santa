import assert from "node:assert/strict"
import test from "node:test"
import { summarizeFunding } from "../lib/budget"
import { parseFunding } from "../lib/funding-parse"
import { fundingReply } from "../lib/replies"

test("parses an X Money gift from Mrs. Claus", () => {
  const parsed = parseFunding("Add $150 from Mrs. Claus via X Money")
  assert.ok(parsed)
  assert.equal(parsed.amount, 150)
  assert.equal(parsed.contributor, "Mrs. Claus")
  assert.equal(parsed.source, "X Money")
  assert.equal(parsed.status, "Funded")
  assert.equal(parsed.note, "")
})

test("parses Venmo funding with a note", () => {
  const parsed = parseFunding("Fund $100 from Grandma Rose via Venmo for stocking stuffers")
  assert.ok(parsed)
  assert.equal(parsed.amount, 100)
  assert.equal(parsed.contributor, "Grandma Rose")
  assert.equal(parsed.source, "Venmo")
  assert.equal(parsed.note, "stocking stuffers")
})

test("parses a plus-amount Apple Cash gift", () => {
  const parsed = parseFunding("+$75 Apple Cash from Uncle Sam")
  assert.ok(parsed)
  assert.equal(parsed.amount, 75)
  assert.equal(parsed.contributor, "Uncle Sam")
  assert.equal(parsed.source, "Apple Cash")
})

test("leaves the contributor blank when the text omits one", () => {
  const parsed = parseFunding("Add $100 via X Money")
  assert.ok(parsed)
  assert.equal(parsed.contributor, "")
  assert.equal(parsed.source, "X Money")
  assert.equal(parsed.amount, 100)
})

test("marks a pledge as pending", () => {
  const parsed = parseFunding("Pledge $25 via Zelle from Maya")
  assert.ok(parsed)
  assert.equal(parsed.status, "Pending")
  assert.equal(parsed.source, "Zelle")
  assert.equal(parsed.contributor, "Maya")
})

test("does not treat a wish as funding", () => {
  assert.equal(parseFunding("I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!"), null)
})

test("confirmation names the new overall budget", () => {
  const reply = fundingReply({
    amount: 150,
    contributor: "Mrs. Claus",
    source: "X Money",
    note: "",
    status: "Funded",
    overall: 1000,
  })
  assert.match(reply, /\$150/)
  assert.match(reply, /Mrs\. Claus/)
  assert.match(reply, /X Money/)
  assert.match(reply, /\$1,000/)
})

test("funded gifts raise the overall budget and stay unallocated", () => {
  const summary = summarizeFunding(
    [{ budgetLimit: 250 }, { budgetLimit: 180 }],
    [
      { amount: 200, status: "Funded" },
      { amount: 40, status: "Pending" },
    ],
  )
  assert.equal(summary.allocated, 430)
  assert.equal(summary.funded, 200)
  assert.equal(summary.pending, 40)
  assert.equal(summary.overall, 630)
  assert.equal(summary.unallocated, 200)
})
