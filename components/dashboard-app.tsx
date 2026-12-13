"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import type { BudgetRow, Kpis } from "@/lib/budget"
import { formatWhen, money } from "@/lib/format"
import { PRIORITIES, WISH_STATUSES, type Cart, type Message, type Priority, type Wish, type WishStatus, type Wisher } from "@/lib/types"
import { TopNav } from "./top-nav"

type SheetsMode = "service_account" | "apps_script" | "none"

type DashboardData = {
  wishers: Wisher[]
  wishes: Wish[]
  carts: Cart[]
  messages: Message[]
  kpis: Kpis
  budgets: BudgetRow[]
  sheets: { mode: SheetsMode }
  onePassword?: { configured: boolean; vault: string }
}

const field = "h-9 w-full min-w-0 rounded-xl border border-line bg-paper px-2 text-sm outline-none"
const parentEvent = "family-santa-parent"

function subscribeParent(onChange: () => void) {
  window.addEventListener(parentEvent, onChange)
  return () => window.removeEventListener(parentEvent, onChange)
}

function readParent() {
  return window.localStorage.getItem("family-santa-parent") ?? "Mrs. Claus"
}

function writeParent(name: string) {
  window.localStorage.setItem("family-santa-parent", name)
  window.dispatchEvent(new Event(parentEvent))
}

export function DashboardApp() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [wisherFilter, setWisherFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [priorityFilter, setPriorityFilter] = useState("all")
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const parentName = useSyncExternalStore(subscribeParent, readParent, () => "Mrs. Claus")
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "http://localhost:3000",
  )
  const [busy, setBusy] = useState(false)
  const [rejectFor, setRejectFor] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState("")
  const [resetArmed, setResetArmed] = useState(false)
  const [webhook, setWebhook] = useState({ from: "+15555501999", profileName: "Aunt June", body: "I really want a red telescope, around $80, high priority!" })
  const [webhookResult, setWebhookResult] = useState("")
  const editing = useRef(false)

  async function load() {
    const response = await fetch("/api/dashboard", { cache: "no-store" })
    const body = (await response.json()) as DashboardData & { error?: string }
    if (!response.ok) {
      setError(body.error || "The dashboard could not load.")
      return
    }
    setData(body)
    setError("")
  }

  useEffect(() => {
    const kickoff = window.setTimeout(() => {
      void load()
    }, 0)
    const timer = window.setInterval(() => {
      if (!editing.current) void load()
    }, 4000)
    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
    }
  }, [])

  const filtered = useMemo(() => {
    if (!data) return []
    const needle = query.trim().toLowerCase()
    return data.wishes.filter((wish) => {
      if (wisherFilter !== "all" && wish.wisherId !== wisherFilter) return false
      if (statusFilter !== "all" && wish.status !== statusFilter) return false
      if (priorityFilter !== "all" && wish.priority !== priorityFilter) return false
      if (!needle) return true
      return `${wish.itemName} ${wish.store} ${wish.wisherName} ${wish.notes}`.toLowerCase().includes(needle)
    })
  }, [data, priorityFilter, query, statusFilter, wisherFilter])

  const openFiltered = filtered.filter((wish) => (wish.status === "New" || wish.status === "Researched") && !wish.cartId)

  async function saveWish(id: string, patch: Record<string, unknown>) {
    editing.current = true
    setBusy(true)
    const response = await fetch(`/api/wishes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    })
    const body = (await response.json()) as { error?: string }
    setNotice(response.ok ? "Wish updated." : body.error || "Could not save that wish.")
    await load()
    setBusy(false)
    editing.current = false
  }

  async function saveBudget(id: string, budgetLimit: number) {
    editing.current = true
    const response = await fetch(`/api/wishers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ budgetLimit }),
    })
    const body = (await response.json()) as { error?: string }
    if (!response.ok) setNotice(body.error || "Could not update that budget.")
    await load()
    editing.current = false
  }

  async function prep(autoGroup: boolean) {
    setBusy(true)
    setNotice("")
    const response = await fetch("/api/carts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        autoGroup,
        wishIds: selected.length > 0 ? selected : undefined,
      }),
    })
    const body = (await response.json()) as { carts?: Cart[]; error?: string; skipped?: number }
    if (!response.ok) setNotice(body.error || "Could not prep that cart.")
    else {
      const count = body.carts?.length ?? 0
      setNotice(count === 1 ? "Cart prepped." : `${count} carts prepped.`)
      setSelected([])
    }
    await load()
    setBusy(false)
  }

  async function act(id: string, action: "approve" | "reject" | "purchase", note = "") {
    setBusy(true)
    const response = await fetch(`/api/carts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, approvedBy: parentName, note }),
    })
    const body = (await response.json()) as { error?: string }
    if (!response.ok) setNotice(body.error || "Could not update that cart.")
    else if (action === "approve") setNotice("Cart approved.")
    else if (action === "purchase") setNotice("Marked purchased.")
    else setNotice("Sent back for changes.")
    setRejectFor(null)
    setRejectNote("")
    await load()
    setBusy(false)
  }

  async function download(format: "csv" | "tsv") {
    const response = await fetch(`/api/sheets?format=${format}`)
    if (!response.ok) {
      setNotice("Could not export the sheet.")
      return
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `family-santa-${format}.zip`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function syncSheets() {
    setBusy(true)
    const response = await fetch("/api/sheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync" }),
    })
    const body = (await response.json()) as { message?: string; error?: string }
    setNotice(body.message || body.error || "Sheets sync finished.")
    setBusy(false)
  }

  async function resetDemo() {
    if (!resetArmed) {
      setResetArmed(true)
      return
    }
    setBusy(true)
    const response = await fetch("/api/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "reset-demo" }),
    })
    if (!response.ok) setNotice("Could not reset the demo.")
    else {
      setNotice("Sample family restored.")
      setSelected([])
    }
    setResetArmed(false)
    await load()
    setBusy(false)
  }

  async function testWebhook(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const payload = new URLSearchParams({ From: webhook.from, ProfileName: webhook.profileName, Body: webhook.body })
    const response = await fetch("/api/webhook/twilio", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: payload,
    })
    setWebhookResult(await response.text())
    await load()
    setBusy(false)
  }

  const curl = `curl -s -X POST ${origin}/api/webhook/twilio \\\n  -H "Content-Type: application/x-www-form-urlencoded" \\\n  --data-urlencode "From=+15555501999" \\\n  --data-urlencode "ProfileName=Aunt June" \\\n  --data-urlencode "Body=I really want a red telescope, around $80, high priority!"`

  return (
    <div className="min-h-dvh pb-16">
      <TopNav active="dashboard" />
      <main className="mx-auto w-full max-w-6xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Parent desk</p>
            <h1 className="mt-1 font-serif text-4xl tracking-tight">The family list</h1>
            <p className="mt-2 max-w-xl text-muted">Prep a cart, approve it, and watch new texts arrive.</p>
            <p className="mt-2 max-w-xl text-sm text-muted">
              {data?.onePassword?.configured
                ? `1Password vault ${data.onePassword.vault} is connected for fake store logins and payment instruments only.`
                : "1Password is optional. When OP_SERVICE_ACCOUNT_TOKEN is set, the santas-helper vault is used only for fake store logins and payment instruments."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void download("csv")} className="rounded-full border border-line bg-paper px-4 py-2 text-sm">CSV</button>
            <button type="button" onClick={() => void download("tsv")} className="rounded-full border border-line bg-paper px-4 py-2 text-sm">TSV</button>
            <Link href="/funding" className="rounded-full bg-berry px-4 py-2 text-sm text-white">Funding</Link>
            <button type="button" onClick={() => void syncSheets()} className="rounded-full bg-pine px-4 py-2 text-sm text-white">Sync sheets</button>
            <button type="button" onClick={() => void resetDemo()} className="rounded-full px-4 py-2 text-sm text-muted">
              {resetArmed ? "Restore sample family" : "Reset demo"}
            </button>
          </div>
        </div>
        {notice ? <p className="mt-4 rounded-2xl bg-moss-soft px-4 py-3 text-sm text-pine">{notice}</p> : null}
        {error ? <p className="mt-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">{error}</p> : null}
        {!data ? <p className="mt-10 text-muted">Opening the list…</p> : null}
        {data ? (
          <>
            <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Kpi label="Total wishes" value={String(data.kpis.totalWishes)} />
              <Kpi label="Estimated cost" value={money(data.kpis.totalEstimatedCost)} />
              <Kpi label="Carts to approve" value={String(data.kpis.pendingCarts)} detail={money(data.kpis.pendingCartTotal)} />
              <Kpi label="Approved / purchased" value={money(data.kpis.approvedPurchasedTotal)} />
              <Kpi label="Budget left" value={money(data.kpis.remainingBudget)} detail={`of ${money(data.kpis.familyBudget)}`} />
            </section>
            <section className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {data.budgets.map((row) => (
                <BudgetCard key={row.wisherId} row={row} onBudget={(value) => void saveBudget(row.wisherId, value)} />
              ))}
            </section>
            <section className="mt-6">
              <div className="rounded-[1.6rem] border border-line bg-paper p-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <h2 className="font-serif text-2xl">Wish list</h2>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || selected.length === 0} onClick={() => void prep(false)} className="rounded-full bg-pine px-3 py-2 text-sm text-white disabled:opacity-40">
                      Prep {selected.length || ""} cart
                    </button>
                    <button type="button" disabled={busy} onClick={() => void prep(true)} className="rounded-full bg-gold-soft px-3 py-2 text-sm">
                      Auto-group by store
                    </button>
                  </div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  <select aria-label="Filter by wisher" value={wisherFilter} onChange={(event) => setWisherFilter(event.target.value)} className={field}>
                    <option value="all">All wishers</option>
                    {data.wishers.map((wisher) => <option key={wisher.id} value={wisher.id}>{wisher.name}</option>)}
                  </select>
                  <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={field}>
                    <option value="all">All statuses</option>
                    {WISH_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                  <select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className={field}>
                    <option value="all">All priorities</option>
                    {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
                  </select>
                  <input aria-label="Search wishes" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className={field} />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {selected.length > 0 ? "Auto-group uses the selected wishes." : "Auto-group gathers every open wish that is not already in a cart."}
                </p>
                <div className="mt-4 hidden md:block">
                  <table className="w-full table-fixed text-left text-sm">
                    <colgroup>
                      <col className="w-8" />
                      <col className="w-[14%]" />
                      <col />
                      <col className="w-[11%]" />
                      <col className="w-[8%]" />
                      <col className="w-[12%]" />
                      <col className="w-[18%]" />
                      <col className="w-[14%]" />
                    </colgroup>
                    <thead className="text-xs uppercase tracking-[0.14em] text-muted">
                      <tr>
                        <th className="py-2 pr-2">
                          <input
                            aria-label="Select open wishes"
                            type="checkbox"
                            checked={openFiltered.length > 0 && openFiltered.every((wish) => selected.includes(wish.id))}
                            onChange={(event) => setSelected(event.target.checked ? openFiltered.map((wish) => wish.id) : [])}
                          />
                        </th>
                        <th className="py-2 pr-3">Wisher</th>
                        <th className="py-2 pr-3">Item</th>
                        <th className="py-2 pr-3">Priority</th>
                        <th className="py-2 pr-3">Price</th>
                        <th className="py-2 pr-3">Store</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Link</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((wish) => {
                        const open = (wish.status === "New" || wish.status === "Researched") && !wish.cartId
                        return (
                          <tr key={wish.id} className="border-t border-line align-top">
                            <td className="py-3 pr-2">
                              {open ? (
                                <input
                                  aria-label={`Select ${wish.itemName}`}
                                  type="checkbox"
                                  checked={selected.includes(wish.id)}
                                  onChange={(event) => setSelected((current) => event.target.checked ? [...current, wish.id] : current.filter((id) => id !== wish.id))}
                                />
                              ) : null}
                            </td>
                            <td className="py-3 pr-3">
                              <p className="truncate" title={wish.wisherName}>{wish.wisherName}</p>
                            </td>
                            <td className="py-3 pr-3">
                              <p className="font-medium" title={wish.itemName}>{wish.itemName}</p>
                              <p className="truncate text-xs text-muted">{wish.category}</p>
                            </td>
                            <td className="py-3 pr-3"><Badge className={priorityTone(wish.priority)}>{wish.priority}</Badge></td>
                            <td className="py-3 pr-3"><PriceField wish={wish} onSave={saveWish} /></td>
                            <td className="py-3 pr-3"><StoreField wish={wish} onSave={saveWish} /></td>
                            <td className="py-3 pr-3"><StatusField wish={wish} onSave={saveWish} /></td>
                            <td className="py-3"><UrlField wish={wish} onSave={saveWish} /></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 grid gap-3 md:hidden">
                  {filtered.map((wish) => {
                    const open = (wish.status === "New" || wish.status === "Researched") && !wish.cartId
                    return (
                      <article key={wish.id} className="rounded-2xl border border-line p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-muted">{wish.wisherName}</p>
                            <p className="font-medium">{wish.itemName}</p>
                          </div>
                          {open ? (
                            <input
                              aria-label={`Select ${wish.itemName}`}
                              type="checkbox"
                              checked={selected.includes(wish.id)}
                              onChange={(event) => setSelected((current) => event.target.checked ? [...current, wish.id] : current.filter((id) => id !== wish.id))}
                            />
                          ) : null}
                        </div>
                        <div className="mt-2"><Badge className={priorityTone(wish.priority)}>{wish.priority}</Badge></div>
                        <div className="mt-3 grid gap-2">
                          <PriceField wish={wish} onSave={saveWish} />
                          <StoreField wish={wish} onSave={saveWish} />
                          <StatusField wish={wish} onSave={saveWish} />
                          <UrlField wish={wish} onSave={saveWish} />
                        </div>
                      </article>
                    )
                  })}
                </div>
                {filtered.length === 0 ? <p className="mt-4 text-sm text-muted">No wishes match those filters.</p> : null}
              </div>
            </section>
            <section className="mt-4 grid items-start gap-4 lg:grid-cols-2">
                <section className="rounded-[1.6rem] border border-line bg-paper p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl">Carts</h2>
                    <label className="text-xs text-muted">
                      Approving as
                      <input
                        aria-label="Your name"
                        value={parentName}
                        onChange={(event) => writeParent(event.target.value)}
                        className="ml-2 h-8 w-24 rounded-full border border-line px-2"
                      />
                    </label>
                  </div>
                  <div className="mt-3 grid gap-3">
                    {data.carts
                      .filter((cart) => cart.approvalStatus === "Pending Approval" || cart.approvalStatus === "Approved")
                      .slice()
                      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                      .map((cart) => (
                      <CartCard
                        key={cart.id}
                        cart={cart}
                        busy={busy}
                        rejecting={rejectFor === cart.id}
                        rejectNote={rejectNote}
                        onRejectNote={setRejectNote}
                        onStartReject={() => {
                          setRejectFor(cart.id)
                          setRejectNote("")
                        }}
                        onAct={(action, note) => void act(cart.id, action, note)}
                      />
                    ))}
                    {data.carts.every((cart) => cart.approvalStatus === "Rejected" || cart.approvalStatus === "Purchased") ? (
                      <p className="text-sm text-muted">No carts waiting. Select open wishes or auto-group by store.</p>
                    ) : null}
                  </div>
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm text-muted">Earlier carts</summary>
                    <div className="mt-3 grid gap-3">
                      {data.carts.filter((cart) => cart.approvalStatus === "Purchased" || cart.approvalStatus === "Rejected").map((cart) => (
                        <CartCard key={cart.id} cart={cart} busy={busy} rejecting={false} rejectNote="" onRejectNote={() => undefined} onStartReject={() => undefined} onAct={() => undefined} quiet />
                      ))}
                    </div>
                  </details>
                </section>
                <section className="rounded-[1.6rem] border border-line bg-paper p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-2xl">Live texts</h2>
                    <Link href="/text" className="text-sm text-pine">Open the thread</Link>
                  </div>
                  <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                    {data.messages.map((message) => (
                      <li key={message.id}>
                        <p className="text-xs text-muted">
                          {message.wisherName} · {message.direction === "in" ? "texted" : "Santa"} · <span suppressHydrationWarning>{formatWhen(message.createdAt)}</span>
                        </p>
                        <p className="mt-1 text-sm leading-6">{message.body}</p>
                      </li>
                    ))}
                  </ul>
                </section>
            </section>
            <details className="mt-6 rounded-[1.6rem] border border-line bg-paper p-4">
              <summary className="cursor-pointer font-medium">Test the Twilio webhook</summary>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                This posts the same form Twilio sends. When TWILIO_AUTH_TOKEN is unset, the webhook accepts it and runs the wish parser. Sheets mode: {data.sheets.mode.replace(/_/g, " ")}.
              </p>
              <form onSubmit={(event) => void testWebhook(event)} className="mt-3 grid gap-2 sm:grid-cols-3">
                <input aria-label="From" value={webhook.from} onChange={(event) => setWebhook({ ...webhook, from: event.target.value })} className={field} />
                <input aria-label="Profile name" value={webhook.profileName} onChange={(event) => setWebhook({ ...webhook, profileName: event.target.value })} className={field} />
                <input aria-label="Message body" value={webhook.body} onChange={(event) => setWebhook({ ...webhook, body: event.target.value })} className={`${field} sm:col-span-3`} />
                <button type="submit" disabled={busy} className="h-10 rounded-full bg-pine px-4 text-sm text-white sm:col-span-3 sm:w-fit">Send test webhook</button>
              </form>
              {webhookResult ? <pre className="mt-3 overflow-x-auto rounded-2xl bg-[#1c1915] p-3 text-xs leading-5 text-[#f3eee4]">{webhookResult}</pre> : null}
              <pre className="mt-3 overflow-x-auto rounded-2xl bg-bg px-3 py-3 text-xs leading-5 text-muted">{curl}</pre>
            </details>
          </>
        ) : null}
      </main>
    </div>
  )
}

function Kpi({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article className="rounded-3xl border border-line bg-paper px-4 py-4">
      <p className="text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 font-serif text-3xl tracking-tight">{value}</p>
      {detail ? <p className="text-xs text-muted">{detail}</p> : null}
    </article>
  )
}

function BudgetCard({ row, onBudget }: { row: BudgetRow; onBudget: (value: number) => void }) {
  const width = row.budgetLimit <= 0 ? 0 : Math.min(100, Math.round((row.spent / row.budgetLimit) * 100))
  const over = row.remaining < 0
  return (
    <article className="rounded-3xl border border-line bg-paper px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-muted">{row.group} · {row.wishCount === 1 ? "1 wish" : `${row.wishCount} wishes`}</p>
        </div>
        <p className={`font-serif text-xl ${over ? "text-berry" : ""}`}>{money(row.remaining)}</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-2">
        <div className={`h-full rounded-full ${over ? "bg-berry" : "bg-pine"}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {money(row.spent)} spent of{" "}
        <input
          aria-label={`Budget for ${row.name}`}
          defaultValue={row.budgetLimit}
          key={`${row.wisherId}-${row.budgetLimit}`}
          onBlur={(event) => {
            const next = Number(event.target.value)
            if (!Number.isFinite(next) || next === row.budgetLimit) return
            onBudget(next)
          }}
          className="w-16 bg-transparent text-ink outline-none"
        />
      </p>
      {row.pendingTotal > 0 ? <p className="text-xs text-muted">{money(row.pendingTotal)} waiting in a cart</p> : null}
    </article>
  )
}

function CartCard({
  cart,
  busy,
  rejecting,
  rejectNote,
  onRejectNote,
  onStartReject,
  onAct,
  quiet = false,
}: {
  cart: Cart
  busy: boolean
  rejecting: boolean
  rejectNote: string
  onRejectNote: (value: string) => void
  onStartReject: () => void
  onAct: (action: "approve" | "reject" | "purchase", note?: string) => void
  quiet?: boolean
}) {
  return (
    <article className={`rounded-2xl border border-line p-3 ${quiet ? "opacity-80" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{cart.store}</p>
          <p className="text-xs text-muted">{cart.wishers.join(", ") || "Family"} · {cart.items.length === 1 ? "1 item" : `${cart.items.length} items`}</p>
        </div>
        <Badge className={cart.approvalStatus === "Pending Approval" ? "bg-gold-soft text-[#6d5224]" : cart.approvalStatus === "Rejected" ? "bg-berry-soft text-berry" : "bg-moss-soft text-pine"}>
          {cart.approvalStatus}
        </Badge>
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {cart.items.map((item) => (
          <li key={item.wishId} className="flex justify-between gap-3">
            <span>{item.itemName}</span>
            <span className="text-muted">{money(item.estimatedPrice)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-right font-medium">Total {money(cart.estTotal)}</p>
      {cart.approvedBy ? <p className="text-xs text-muted">{cart.approvedBy}{cart.approvedAt ? ` · ${formatWhen(cart.approvedAt)}` : ""}</p> : null}
      {cart.note ? <p className="mt-1 text-xs text-muted">{cart.note}</p> : null}
      <a href={cart.cartUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-pine">Open store search</a>
      {!quiet && cart.approvalStatus !== "Purchased" && cart.approvalStatus !== "Rejected" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {cart.approvalStatus === "Pending Approval" ? (
            <button type="button" disabled={busy} onClick={() => onAct("approve")} className="rounded-full bg-pine px-3 py-1.5 text-xs text-white">Approve cart</button>
          ) : null}
          <button type="button" disabled={busy} onClick={onStartReject} className="rounded-full bg-berry-soft px-3 py-1.5 text-xs text-berry">Request changes</button>
          <button type="button" disabled={busy} onClick={() => onAct("purchase")} className="rounded-full border border-line px-3 py-1.5 text-xs">Mark purchased</button>
        </div>
      ) : null}
      {rejecting ? (
        <div className="mt-2 flex gap-2">
          <input aria-label="Change request" value={rejectNote} onChange={(event) => onRejectNote(event.target.value)} placeholder="What should change?" className={field} />
          <button type="button" disabled={busy} onClick={() => onAct("reject", rejectNote)} className="rounded-full bg-berry px-3 text-xs text-white">Send</button>
        </div>
      ) : null}
    </article>
  )
}

function PriceField({ wish, onSave }: { wish: Wish; onSave: (id: string, patch: { estimatedPrice: number | null }) => void }) {
  return (
    <input
      aria-label={`Price for ${wish.itemName}`}
      key={`${wish.id}-price-${wish.estimatedPrice ?? "none"}`}
      defaultValue={wish.estimatedPrice ?? ""}
      inputMode="decimal"
      onBlur={(event) => {
        const next = event.target.value.trim()
        const current = wish.estimatedPrice == null ? "" : String(wish.estimatedPrice)
        if (next === current) return
        onSave(wish.id, { estimatedPrice: next === "" ? null : Number(next) })
      }}
      className={field}
    />
  )
}

function StoreField({ wish, onSave }: { wish: Wish; onSave: (id: string, patch: { store: string }) => void }) {
  return (
    <input
      aria-label={`Store for ${wish.itemName}`}
      key={`${wish.id}-store-${wish.store}`}
      defaultValue={wish.store}
      onBlur={(event) => {
        if (event.target.value.trim() === wish.store) return
        onSave(wish.id, { store: event.target.value })
      }}
      className={field}
    />
  )
}

function StatusField({ wish, onSave }: { wish: Wish; onSave: (id: string, patch: { status: WishStatus }) => void }) {
  return (
    <select
      aria-label={`Status for ${wish.itemName}`}
      value={wish.status}
      onChange={(event) => onSave(wish.id, { status: event.target.value as WishStatus })}
      className={field}
    >
      {WISH_STATUSES.map((status) => <option key={status}>{status}</option>)}
    </select>
  )
}

function UrlField({ wish, onSave }: { wish: Wish; onSave: (id: string, patch: { productUrl: string }) => void }) {
  return (
    <div className="grid gap-1">
      <input
        aria-label={`Product link for ${wish.itemName}`}
        key={`${wish.id}-url-${wish.productUrl}`}
        defaultValue={wish.productUrl}
        placeholder="https://"
        onBlur={(event) => {
          if (event.target.value.trim() === wish.productUrl) return
          onSave(wish.id, { productUrl: event.target.value })
        }}
        className={field}
      />
      {wish.productUrl ? <a href={wish.productUrl} target="_blank" rel="noreferrer" className="text-xs text-pine">Open</a> : null}
    </div>
  )
}

function Badge({ className, children }: { className: string; children: string }) {
  return <span className={`inline-flex rounded-full px-2 py-1 text-xs ${className}`}>{children}</span>
}

function priorityTone(priority: Priority) {
  if (priority === "High") return "bg-berry-soft text-berry"
  if (priority === "Low") return "bg-[#eef2ea] text-[#3d5c45]"
  return "bg-gold-soft text-[#6d5224]"
}
