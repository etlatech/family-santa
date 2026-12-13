import { roundMoney } from "./format"
import type { Wish, Wisher } from "./types"

export type BudgetRow = {
  wisherId: string
  name: string
  group: string
  budgetLimit: number
  wishCount: number
  estimatedTotal: number
  approvedTotal: number
  purchasedTotal: number
  spent: number
  pendingTotal: number
  remaining: number
}

export type Kpis = {
  totalWishes: number
  totalEstimatedCost: number
  pendingCarts: number
  pendingCartTotal: number
  approvedPurchasedTotal: number
  familyBudget: number
  remainingBudget: number
}

function sumPrices(wishes: Wish[]): number {
  return wishes.reduce((total, wish) => total + (wish.estimatedPrice ?? 0), 0)
}

export function budgetRows(wishers: Wisher[], wishes: Wish[]): BudgetRow[] {
  return wishers.map((wisher) => {
    const mine = wishes.filter((wish) => wish.wisherId === wisher.id)
    const approvedTotal = sumPrices(mine.filter((wish) => wish.status === "Approved"))
    const purchasedTotal = sumPrices(mine.filter((wish) => wish.status === "Purchased"))
    const pendingTotal = sumPrices(mine.filter((wish) => wish.status === "Cart Prepped"))
    const spent = approvedTotal + purchasedTotal
    return {
      wisherId: wisher.id,
      name: wisher.name,
      group: wisher.group,
      budgetLimit: wisher.budgetLimit,
      wishCount: mine.length,
      estimatedTotal: roundMoney(sumPrices(mine)),
      approvedTotal: roundMoney(approvedTotal),
      purchasedTotal: roundMoney(purchasedTotal),
      spent: roundMoney(spent),
      pendingTotal: roundMoney(pendingTotal),
      remaining: roundMoney(wisher.budgetLimit - spent),
    }
  })
}

export type FundingSummary = {
  allocated: number
  funded: number
  pending: number
  overall: number
  unallocated: number
}

export function summarizeFunding(
  wishers: { budgetLimit: number }[],
  entries: { amount: number; status: string }[],
): FundingSummary {
  const allocated = roundMoney(wishers.reduce((total, wisher) => total + wisher.budgetLimit, 0))
  const funded = roundMoney(entries.filter((entry) => entry.status === "Funded").reduce((total, entry) => total + entry.amount, 0))
  const pending = roundMoney(entries.filter((entry) => entry.status === "Pending").reduce((total, entry) => total + entry.amount, 0))
  return {
    allocated,
    funded,
    pending,
    overall: roundMoney(allocated + funded),
    unallocated: funded,
  }
}

export function buildKpis(
  wishers: Wisher[],
  wishes: Wish[],
  carts: { approvalStatus: string; estTotal: number }[],
  fundedTotal = 0,
): Kpis {
  const rows = budgetRows(wishers, wishes)
  const familyBudget = roundMoney(wishers.reduce((total, wisher) => total + wisher.budgetLimit, 0) + fundedTotal)
  const approvedPurchasedTotal = roundMoney(rows.reduce((total, row) => total + row.spent, 0))
  const pending = carts.filter((cart) => cart.approvalStatus === "Pending Approval")
  return {
    totalWishes: wishes.length,
    totalEstimatedCost: roundMoney(rows.reduce((total, row) => total + row.estimatedTotal, 0)),
    pendingCarts: pending.length,
    pendingCartTotal: roundMoney(pending.reduce((total, cart) => total + cart.estTotal, 0)),
    approvedPurchasedTotal,
    familyBudget,
    remainingBudget: roundMoney(familyBudget - approvedPurchasedTotal),
  }
}
