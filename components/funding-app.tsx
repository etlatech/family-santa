"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import type { FundingSummary } from "@/lib/budget"
import { formatWhen, money } from "@/lib/format"
import type { Funding } from "@/lib/types"
import { TopNav } from "./top-nav"

type FundingPayload = {
  entries: Funding[]
  summary: FundingSummary
}

export function FundingApp() {
  const [data, setData] = useState<FundingPayload | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    const kickoff = window.setTimeout(() => {
      void fetch("/api/funding", { cache: "no-store" })
        .then(async (response) => {
          const body = (await response.json()) as FundingPayload & { error?: string }
          if (!response.ok) {
            setError(body.error || "The funding ledger could not load.")
            return
          }
          setData(body)
        })
        .catch(() => setError("The funding ledger could not load."))
    }, 0)
    return () => window.clearTimeout(kickoff)
  }, [])

  const byPerson = useMemo(() => {
    const groups = new Map<string, { contributor: string; funded: number; pending: number; sources: Map<string, number> }>()
    for (const entry of data?.entries ?? []) {
      const current = groups.get(entry.contributor) ?? {
        contributor: entry.contributor,
        funded: 0,
        pending: 0,
        sources: new Map<string, number>(),
      }
      if (entry.status === "Funded") current.funded += entry.amount
      else current.pending += entry.amount
      current.sources.set(entry.source, (current.sources.get(entry.source) ?? 0) + entry.amount)
      groups.set(entry.contributor, current)
    }
    return [...groups.values()].sort((a, b) => b.funded + b.pending - (a.funded + a.pending))
  }, [data])

  return (
    <div className="min-h-dvh pb-16">
      <TopNav active="funding" />
      <main className="mx-auto w-full max-w-6xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Holiday pot</p>
            <h1 className="mt-1 font-serif text-4xl tracking-tight">Budget funding</h1>
            <p className="mt-2 max-w-xl text-muted">
              Text Santa to add funds. The family spending plan stays with each person, and new gifts of money sit here until you use them.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/text" className="rounded-full bg-pine px-4 py-2 text-sm text-white">Text a contribution</Link>
            <Link href="/dashboard" className="rounded-full border border-line bg-paper px-4 py-2 text-sm">Dashboard</Link>
          </div>
        </div>
        {error ? <p className="mt-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">{error}</p> : null}
        {!data && !error ? <p className="mt-10 text-muted">Opening the ledger…</p> : null}
        {data ? (
          <>
            <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-3xl border border-line bg-paper px-4 py-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Overall budget</p>
                <p className="mt-2 font-serif text-3xl">{money(data.summary.overall)}</p>
                <p className="text-xs text-muted">Spending plan plus funded gifts</p>
              </article>
              <article className="rounded-3xl border border-line bg-paper px-4 py-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Funded</p>
                <p className="mt-2 font-serif text-3xl text-pine">{money(data.summary.funded)}</p>
                <p className="text-xs text-muted">In the pot</p>
              </article>
              <article className="rounded-3xl border border-line bg-paper px-4 py-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Pending</p>
                <p className="mt-2 font-serif text-3xl text-gold">{money(data.summary.pending)}</p>
                <p className="text-xs text-muted">Promised, not received</p>
              </article>
              <article className="rounded-3xl border border-line bg-paper px-4 py-4">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Unallocated</p>
                <p className="mt-2 font-serif text-3xl text-berry">{money(data.summary.unallocated)}</p>
                <p className="text-xs text-muted">Funded, not assigned to a person</p>
              </article>
            </section>
            <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="rounded-[1.6rem] border border-line bg-paper p-4">
                <h2 className="font-serif text-2xl">Who is providing it</h2>
                <ul className="mt-4 divide-y divide-line">
                  {byPerson.map((person) => (
                    <li key={person.contributor} className="py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-medium">{person.contributor}</p>
                        <p className="font-serif text-xl">{money(person.funded + person.pending)}</p>
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {money(person.funded)} funded
                        {person.pending > 0 ? ` · ${money(person.pending)} pending` : ""}
                      </p>
                      <p className="mt-1 text-sm text-ink">
                        {[...person.sources.entries()].map(([source, total]) => `${source} ${money(total)}`).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[1.6rem] border border-line bg-paper p-4">
                <h2 className="font-serif text-2xl">Text-to-fund</h2>
                <ul className="mt-4 space-y-4">
                  {data.entries.map((entry) => (
                    <li key={entry.id} className="border-b border-line pb-3 last:border-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-medium">{entry.contributor}</p>
                        <p className="font-serif text-xl">{money(entry.amount)}</p>
                      </div>
                      <p className="mt-1 text-sm">
                        <span className={entry.status === "Funded" ? "text-pine" : "text-gold"}>{entry.status}</span>
                        <span className="text-muted"> · {entry.source}</span>
                      </p>
                      {entry.note ? <p className="mt-1 text-sm text-muted">{entry.note}</p> : null}
                      <p className="mt-1 text-xs text-muted" suppressHydrationWarning>{formatWhen(entry.timestamp)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  )
}
