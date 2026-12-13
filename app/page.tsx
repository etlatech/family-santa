import Link from "next/link"
import { TopNav } from "@/components/top-nav"

const family = [
  ["Maya Chen", "Kids", "$250"],
  ["Leo Chen", "Kids", "$180"],
  ["Grandma Rose", "Grandparents", "$120"],
  ["Uncle Sam", "Extended", "$300"],
]

export default function HomePage() {
  return (
    <div>
      <TopNav active="home" />
      <main className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-20 lg:grid-cols-[1.1fr_0.9fr] lg:pt-6">
        <section>
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-gold">Family wish list</p>
          <h1 className="mt-4 max-w-xl font-serif text-5xl leading-[1.05] tracking-tight text-ink sm:text-6xl">
            Wish out loud. Approve the cart.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted">
            Anyone in the family opens a link, picks their name, and texts Santa. No account. Parents see the list, prep a store cart, and approve it before anyone checks out.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/text" className="inline-flex h-12 items-center justify-center rounded-full bg-pine px-6 text-white hover:bg-pine-2">
              Text Santa
            </Link>
            <Link href="/dashboard" className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-paper px-6 text-ink hover:bg-white">
              Parent dashboard
            </Link>
          </div>
          <ol className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              ["01", "Text the wish", "A sentence or a product link is enough."],
              ["02", "Santa writes it down", "Item, price, store, and priority land on the list."],
              ["03", "Approve the cart", "Group by store, then yes, changes, or purchased."],
            ].map(([step, title, copy]) => (
              <li key={step} className="rounded-3xl border border-line bg-paper/80 p-4">
                <p className="font-serif text-gold">{step}</p>
                <p className="mt-2 font-medium">{title}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{copy}</p>
              </li>
            ))}
          </ol>
        </section>
        <PhonePreview />
      </main>
      <section className="mx-auto w-full max-w-6xl px-5 pb-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl">A sample family is already loaded</h2>
            <p className="mt-2 text-muted">Budgets, eight wishes, and two carts are ready to click through.</p>
          </div>
        </div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {family.map(([name, group, budget]) => (
            <li key={name} className="rounded-3xl border border-line bg-paper px-4 py-4">
              <p className="font-medium">{name}</p>
              <p className="text-sm text-muted">{group}</p>
              <p className="mt-3 font-serif text-2xl">{budget}</p>
              <p className="text-xs uppercase tracking-[0.16em] text-muted">Budget</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-muted">
          Twilio can post straight to <code className="rounded bg-white px-1.5 py-0.5">/api/webhook/twilio</code> when a sandbox is connected. Nothing to configure for the demo.
        </p>
      </section>
    </div>
  )
}

function PhonePreview() {
  return (
    <div className="mx-auto w-full max-w-[390px] rounded-[2rem] border border-line bg-paper p-3 shadow-[0_30px_80px_-36px_rgba(28,25,21,0.55)]">
      <div className="overflow-hidden rounded-[1.4rem] bg-thread">
        <div className="flex items-center gap-3 border-b border-line/80 bg-paper/90 px-4 py-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-pine font-serif text-lg text-[#f3e2bc]">S</span>
          <div>
            <p className="font-medium">Santa</p>
            <p className="text-xs text-muted">Texting as Maya</p>
          </div>
        </div>
        <div className="space-y-3 px-4 py-5">
          <Bubble mine>I really want the LEGO Star Wars Millennium Falcon, around $150, high priority!</Bubble>
          <Bubble>
            Added, Maya: LEGO Star Wars Millennium Falcon. Toys & Games · High priority · $150 · LEGO. Send another, or ask what is on my list.
          </Bubble>
        </div>
        <div className="px-4 pb-4">
          <div className="flex gap-2 overflow-hidden text-xs">
            <span className="rounded-full bg-paper px-3 py-1.5 text-muted">LEGO Falcon</span>
            <span className="rounded-full bg-paper px-3 py-1.5 text-muted">Wool socks</span>
          </div>
          <div className="mt-3 flex h-12 items-center rounded-full bg-paper px-4 text-sm text-muted">Message Santa</div>
        </div>
      </div>
    </div>
  )
}

function Bubble({ mine, children }: { mine?: boolean; children: string }) {
  return (
    <p className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 ${mine ? "ml-auto bg-pine text-white" : "bg-paper text-ink"}`}>
      {children}
    </p>
  )
}
