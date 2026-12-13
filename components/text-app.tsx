"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { firstName, formatWhen } from "@/lib/format"
import type { Message, Wisher } from "@/lib/types"
import { Mark } from "./mark"

async function fetchThread(wisherId: string): Promise<Message[]> {
  const response = await fetch(`/api/messages?wisherId=${encodeURIComponent(wisherId)}`, { cache: "no-store" })
  const body = (await response.json()) as { messages?: Message[] }
  return response.ok ? body.messages ?? [] : []
}

const CHIPS = [
  { label: "LEGO Falcon · $150", text: "I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!" },
  { label: "Wool socks · Target", text: "Cozy wool socks from Target, about $15, low priority" },
  { label: "Headphones link", text: "https://www.amazon.com/s?k=noise+cancelling+headphones noise-cancelling headphones, medium priority, around $199" },
  { label: "What's on my list?", text: "What's on my list?" },
  { label: "Add $100 via X Money", text: "Add $100 via X Money" },
]

export function TextApp() {
  const [wishers, setWishers] = useState<Wisher[]>([])
  const [wisher, setWisher] = useState<Wisher | null>(null)
  const [phase, setPhase] = useState<"loading" | "pick" | "chat">("loading")
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState("")
  const [nameDraft, setNameDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let ignore = false
    async function load() {
      const response = await fetch("/api/wishers", { cache: "no-store" })
      const body = (await response.json()) as { wishers?: Wisher[]; error?: string }
      if (ignore) return
      if (!response.ok) {
        setError(body.error || "The family list is not answering.")
        setPhase("pick")
        return
      }
      const people = body.wishers ?? []
      setWishers(people)
      const saved = window.localStorage.getItem("family-santa-wisher")
      const match = people.find((person) => person.id === saved) ?? null
      if (match) {
        setWisher(match)
        setPhase("chat")
        if (!ignore) setMessages(await fetchThread(match.id))
      } else {
        setPhase("pick")
      }
    }
    void load()
    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages, sending, phase])

  async function choose(person: Wisher) {
    window.localStorage.setItem("family-santa-wisher", person.id)
    setWisher(person)
    setError("")
    setPhase("chat")
    setMessages(await fetchThread(person.id))
  }

  async function addPerson(event: FormEvent) {
    event.preventDefault()
    setError("")
    const response = await fetch("/api/wishers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nameDraft }),
    })
    const body = (await response.json()) as { wisher?: Wisher; error?: string }
    if (!response.ok || !body.wisher) {
      setError(body.error || "Could not add that name.")
      return
    }
    const created = body.wisher
    setWishers((current) => (current.some((person) => person.id === created.id) ? current : [...current, created]))
    setNameDraft("")
    await choose(created)
  }

  async function send(text: string) {
    if (!wisher || sending) return
    const trimmed = text.trim()
    if (!trimmed) return
    setDraft("")
    setError("")
    setSending(true)
    const optimistic: Message = {
      id: `local-${messages.length}-${trimmed.length}`,
      wisherId: wisher.id,
      wisherName: wisher.name,
      direction: "in",
      body: trimmed,
      channel: "web",
      createdAt: "",
    }
    setMessages((current) => [...current, optimistic])
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wisherId: wisher.id, text: trimmed }),
      })
      const body = (await response.json()) as { thread?: Message[]; error?: string }
      if (!response.ok) throw new Error(body.error || "Santa could not save that.")
      setMessages(body.thread ?? [])
    } catch (caught) {
      setMessages((current) => current.filter((message) => message.id !== optimistic.id))
      setDraft(trimmed)
      setError(caught instanceof Error ? caught.message : "Santa could not save that.")
    } finally {
      setSending(false)
    }
  }

  const shown = messages.length === 0 && wisher ? [welcome(wisher.name), ...messages] : messages

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(280px,1fr)_440px] lg:items-center">
      <aside className="hidden px-12 lg:block">
        <Link href="/" className="flex items-center gap-3">
          <Mark />
          <span className="font-serif text-2xl">Family Santa</span>
        </Link>
        <p className="mt-8 max-w-sm font-serif text-4xl leading-tight">This is the link you send the family.</p>
        <p className="mt-4 max-w-sm leading-7 text-muted">
          No login. Pick a name, text a wish the way you would text a friend, and it shows up on the parent dashboard.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/dashboard" className="inline-flex rounded-full border border-line bg-paper px-4 py-2 text-sm">
            Parent dashboard
          </Link>
          <Link href="/funding" className="inline-flex rounded-full bg-berry px-4 py-2 text-sm text-white">
            Holiday funding
          </Link>
        </div>
      </aside>
      <div className="lg:py-6 lg:pr-6">
        <section className="mx-auto flex h-dvh w-full max-w-[440px] flex-col bg-thread lg:h-[min(860px,calc(100dvh-3rem))] lg:overflow-hidden lg:rounded-[2rem] lg:border lg:border-line lg:shadow-[0_30px_80px_-36px_rgba(28,25,21,0.55)]">
          <header className="flex items-center justify-between gap-3 border-b border-black/5 bg-paper/90 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-pine font-serif text-lg text-[#f3e2bc]">S</span>
              <div>
                <p className="font-medium leading-tight">Santa</p>
                <p className="text-xs text-muted">{wisher ? `Texting as ${wisher.name}` : "Family list"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Link href="/funding" className="text-berry">Funding</Link>
              <Link href="/" className="text-muted lg:hidden">Home</Link>
              {wisher ? (
                <button
                  type="button"
                  className="text-pine"
                  onClick={() => {
                    window.localStorage.removeItem("family-santa-wisher")
                    setWisher(null)
                    setMessages([])
                    setPhase("pick")
                  }}
                >
                  Switch
                </button>
              ) : null}
            </div>
          </header>

          {phase === "loading" ? <p className="m-auto text-sm text-muted">Opening the list…</p> : null}

          {phase === "pick" ? (
            <div className="flex-1 overflow-y-auto px-4 py-5">
              <h1 className="font-serif text-3xl">Who is texting?</h1>
              <p className="mt-2 text-sm leading-6 text-muted">Pick someone in the family, or add a name. Nothing to sign up for.</p>
              <ul className="mt-5 grid gap-2">
                {wishers.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => void choose(person)}
                      className="flex w-full items-center justify-between rounded-2xl bg-paper px-4 py-3 text-left hover:bg-white"
                    >
                      <span>
                        <span className="block font-medium">{person.name}</span>
                        <span className="text-sm text-muted">{person.group}</span>
                      </span>
                      <span className="text-sm text-muted">${person.budgetLimit}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <form onSubmit={(event) => void addPerson(event)} className="mt-5">
                <label htmlFor="new-name" className="text-sm font-medium">Someone else</label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="new-name"
                    value={nameDraft}
                    onChange={(event) => setNameDraft(event.target.value)}
                    placeholder="Aunt June"
                    className="h-11 flex-1 rounded-full border border-line bg-paper px-4 text-base outline-none"
                  />
                  <button type="submit" className="h-11 rounded-full bg-pine px-4 text-sm text-white">Continue</button>
                </div>
              </form>
              {error ? <p className="mt-3 text-sm text-berry">{error}</p> : null}
            </div>
          ) : null}

          {phase === "chat" && wisher ? (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {shown.map((message) => (
                  <div key={message.id} className={message.direction === "in" ? "ml-10" : "mr-10"}>
                    <p className={`whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-6 ${message.direction === "in" ? "bg-pine text-white" : "bg-paper text-ink"}`}>
                      {message.body}
                    </p>
                    <p className={`mt-1 text-[11px] text-muted ${message.direction === "in" ? "text-right" : ""}`} suppressHydrationWarning>
                      {message.id.startsWith("local-hello") ? "Santa" : formatWhen(message.createdAt)}
                    </p>
                  </div>
                ))}
                {sending ? (
                  <p className="mr-10 w-fit rounded-2xl bg-paper px-3 py-2 text-sm text-muted">Santa is writing…</p>
                ) : null}
                <div ref={endRef} />
              </div>
              <div className="border-t border-black/5 bg-thread px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      disabled={sending}
                      onClick={() => void send(chip.text)}
                      className="shrink-0 rounded-full bg-paper px-3 py-1.5 text-xs text-ink disabled:opacity-50"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void send(draft)
                  }}
                >
                  <label htmlFor="wish-text" className="sr-only">Message Santa</label>
                  <input
                    id="wish-text"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Message Santa"
                    className="h-12 flex-1 rounded-full border border-line bg-paper px-4 text-base outline-none"
                  />
                  <button type="submit" disabled={sending || !draft.trim()} className="h-12 rounded-full bg-pine px-4 text-sm text-white disabled:opacity-40">
                    Send
                  </button>
                </form>
                {error ? <p className="px-2 pt-2 text-sm text-berry">{error}</p> : null}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  )
}

function welcome(name: string): Message {
  return {
    id: "local-hello",
    wisherId: "",
    wisherName: "Santa",
    direction: "out",
    body: `Hi ${firstName(name)}. Tell me a gift the way you would text a friend, or paste a product link.`,
    channel: "web",
    createdAt: "",
  }
}
