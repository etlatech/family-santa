import Link from "next/link"
import { Mark } from "./mark"

export function TopNav({ active }: { active?: "home" | "text" | "dashboard" | "funding" }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5">
      <Link href="/" className="flex items-center gap-3 text-ink">
        <Mark />
        <span className="font-serif text-xl tracking-tight">Family Santa</span>
      </Link>
      <nav className="flex items-center gap-2 text-sm">
        <Link
          href="/text"
          className={`rounded-full px-4 py-2 ${active === "text" ? "bg-pine text-white" : "text-ink hover:bg-white/70"}`}
        >
          Text Santa
        </Link>
        <Link
          href="/dashboard"
          className={`rounded-full px-4 py-2 ${active === "dashboard" ? "bg-pine text-white" : "border border-line bg-paper text-ink hover:bg-white"}`}
        >
          Dashboard
        </Link>
        <Link
          href="/funding"
          className={`rounded-full px-4 py-2 ${active === "funding" ? "bg-berry text-white" : "text-ink hover:bg-white/70"}`}
        >
          Funding
        </Link>
      </nav>
    </header>
  )
}
