import type { BudgetRow } from "./budget"
import { plainAmount } from "./format"
import type { Cart, Funding, Wish, Wisher } from "./types"

export const SHEET_TABS = ["Wishers", "Wish List", "Prepped Carts", "Budget Summary", "Budget Funding"] as const
export type SheetTab = (typeof SHEET_TABS)[number]

export const WISHER_HEADERS = ["Wisher ID", "Name", "Group", "Contact / Handle", "Budget Limit", "Notes"]
export const WISH_HEADERS = ["Wish ID", "Timestamp", "Wisher", "Raw Text", "Item Name", "Category", "Priority", "Product URL", "Store", "Est. Price", "Status", "Cart ID", "Notes"]
export const CART_HEADERS = ["Cart ID", "Store", "Wish IDs", "Wishers", "Items Summary", "Est. Total", "Cart URL", "Approval Status", "Approved By", "Approved At"]
export const BUDGET_HEADERS = ["Wisher ID", "Name", "Group", "Budget Limit", "Wish Count", "Estimated Total", "Approved Total", "Purchased Total", "Pending Cart Total", "Remaining Budget"]
export const FUNDING_HEADERS = ["Funding ID", "Timestamp", "Contributor", "Amount", "Source", "Status", "Note", "Raw Text", "Wisher ID"]

export type Workbook = Record<SheetTab, string[][]>

function cell(value: string | number | null | undefined): string {
  if (value == null) return ""
  return String(value)
}

export function wisherSheet(wishers: Wisher[]): string[][] {
  return [
    WISHER_HEADERS,
    ...wishers.map((wisher) => [
      wisher.id,
      wisher.name,
      wisher.group,
      wisher.contact,
      plainAmount(wisher.budgetLimit),
      wisher.notes,
    ]),
  ]
}

export function wishSheet(wishes: Wish[]): string[][] {
  return [
    WISH_HEADERS,
    ...wishes.map((wish) => [
      wish.id,
      wish.timestamp,
      wish.wisherName,
      wish.rawText,
      wish.itemName,
      wish.category,
      wish.priority,
      wish.productUrl,
      wish.store,
      plainAmount(wish.estimatedPrice),
      wish.status,
      wish.cartId,
      wish.notes,
    ]),
  ]
}

export function cartSheet(carts: Cart[]): string[][] {
  return [
    CART_HEADERS,
    ...carts.map((cart) => [
      cart.id,
      cart.store,
      cart.wishIds.join(", "),
      cart.wishers.join(", "),
      cart.itemsSummary,
      plainAmount(cart.estTotal),
      cart.cartUrl,
      cart.approvalStatus,
      cart.approvedBy,
      cart.approvedAt,
    ]),
  ]
}

export function budgetSheet(rows: BudgetRow[]): string[][] {
  return [
    BUDGET_HEADERS,
    ...rows.map((row) => [
      row.wisherId,
      row.name,
      row.group,
      plainAmount(row.budgetLimit),
      cell(row.wishCount),
      plainAmount(row.estimatedTotal),
      plainAmount(row.approvedTotal),
      plainAmount(row.purchasedTotal),
      plainAmount(row.pendingTotal),
      plainAmount(row.remaining),
    ]),
  ]
}

export function fundingSheet(entries: Funding[]): string[][] {
  return [
    FUNDING_HEADERS,
    ...entries.map((entry) => [
      entry.id,
      entry.timestamp,
      entry.contributor,
      plainAmount(entry.amount),
      entry.source,
      entry.status,
      entry.note,
      entry.rawText,
      entry.wisherId,
    ]),
  ]
}

export function workbook(
  wishers: Wisher[],
  wishes: Wish[],
  carts: Cart[],
  budgets: BudgetRow[],
  funding: Funding[] = [],
): Workbook {
  return {
    Wishers: wisherSheet(wishers),
    "Wish List": wishSheet(wishes),
    "Prepped Carts": cartSheet(carts),
    "Budget Summary": budgetSheet(budgets),
    "Budget Funding": fundingSheet(funding),
  }
}

export function isSheetTab(value: string): value is SheetTab {
  return (SHEET_TABS as readonly string[]).includes(value)
}

function delimit(rows: string[][], separator: string): string {
  return (
    rows
      .map((row) =>
        row
          .map((value) => {
            const cellValue = value ?? ""
            if (cellValue.includes(separator) || cellValue.includes('"') || /[\r\n]/.test(cellValue)) {
              return `"${cellValue.replace(/"/g, '""')}"`
            }
            return cellValue
          })
          .join(separator),
      )
      .join("\r\n") + "\r\n"
  )
}

export function toCsv(rows: string[][]): string {
  return delimit(rows, ",")
}

export function toTsv(rows: string[][]): string {
  return delimit(rows, "\t")
}
