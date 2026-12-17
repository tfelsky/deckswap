import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import AuthCodeExchange from "@/components/auth-code-exchange"
import { submitSupportTicketAction } from "@/app/support/actions"

export const metadata: Metadata = {
  title: "Mythivex | Magic & LEGO at Sarnia Card Show",
  description: "Meet Mythivex at Sarnia Card Show 2.0 on March 6, 2027. Two tables with Magic singles, sealed products, decks and LEGO.",
}

const categories = ["MTG singles", "MTG sealed", "MTG deck", "LEGO"] as const
const field = "w-full rounded-xl border border-white/20 bg-[#151b25] px-4 py-3 text-white placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
const primary = "inline-flex min-h-11 items-center justify-center rounded-full bg-amber-300 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"

async function requestOrder(input: FormData) {
  "use server"
  const email = String(input.get("email") || "").trim()
  const name = String(input.get("name") || "").trim()
  const category = String(input.get("product") || "")
  const details = String(input.get("details") || "").trim()
  if (String(input.get("website") || "") || !categories.some((value) => value === category) ||
      !name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !details || details.length > 1200) {
    redirect("/?order=invalid#order")
  }
  const request = new FormData()
  request.set("name", name)
  request.set("email", email)
  request.set("subject", "Mythivex order request: " + category)
  request.set("description", details)
  request.set("category", "order")
  request.set("priority", "normal")
  request.set("url_path", "/#order")
  return submitSupportTicketAction(request)
}

export default async function Home({ searchParams }: {
  searchParams: Promise<{ order?: string }>
}) {
  const { order } = await searchParams
  return (
    <div className="min-h-screen bg-[#0d111b] text-slate-100">
      <Suspense fallback={null}><AuthCodeExchange /></Suspense>
      <header className="border-b border-white/10">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-5 sm:px-8">
          <Link href="/" className="text-xl font-black tracking-tight">Mythivex</Link>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium">
            <a href="#show" className="hover:text-amber-300">Card show</a>
            <a href="#lego" className="hover:text-amber-300">LEGO</a>
            <a href="#order" className="hover:text-amber-300">Order requests</a>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-5 pb-14 pt-8 sm:px-8 sm:pt-12">
        <section id="show" aria-labelledby="show-title" className="relative isolate overflow-hidden rounded-[2rem] border border-amber-300/20 bg-[#191b29] p-7 sm:p-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-16 -z-10 h-80 w-80 rotate-12 rounded-[3rem] border-[24px] border-amber-300/10" />
          <p className="text-xs font-bold uppercase tracking-[.23em] text-amber-300">Our card show debut</p>
          <h1 id="show-title" className="mt-4 max-w-3xl text-4xl font-black tracking-tight sm:text-7xl">Sarnia Card Show 2.0</h1>
          <p className="mt-5 text-lg font-semibold text-slate-100"><time dateTime="2027-03-06">Saturday, March 6, 2027</time></p>
          <p className="mt-1 text-slate-300">Four Points by Sheraton, 1498 Venetian Blvd., Point Edward</p>
          <p className="mt-6 max-w-xl text-lg text-slate-200">Come say hi at our two tables. We’re bringing Magic: The Gathering singles, sealed products, decks, and LEGO.</p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <a href="#order" className={primary}>Request an order</a>
            <a href="https://www.ontreasure.com/events/sarnia-card-show-20-03062027" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Show details</a>
          </div>
        </section>

        <section aria-labelledby="magic-title" className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Cards</p>
            <h2 id="magic-title" className="mt-2 text-2xl font-bold">Magic: The Gathering</h2>
            <p className="mt-3 text-slate-300">Singles, sealed products, and decks. Looking for a specific printing, foil, or set? Tell us what you’re after.</p>
            <Link href="/singles" className="mt-5 inline-block font-medium text-amber-200 underline underline-offset-4">Browse listed singles</Link>
          </div>
          <div id="lego" aria-labelledby="lego-title" className="rounded-3xl border border-white/10 bg-white/5 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Bricks</p>
            <h2 id="lego-title" className="mt-2 text-2xl font-bold">LEGO</h2>
            <p className="mt-3 text-slate-300">Looking for a set? Send the set number, preferred condition, and quantity. We’ll confirm availability and quote in CAD.</p>
            <a href="https://www.bricklink.com/catalogPG.asp" className="mt-5 inline-block font-medium text-amber-200 underline underline-offset-4">Compare market prices on BrickLink</a>
          </div>
        </section>

        <section id="order" aria-labelledby="order-title" className="grid gap-7 rounded-[2rem] border border-white/10 bg-white/5 p-6 sm:p-8 md:grid-cols-[1fr_1.5fr]">
          <div>
            <h2 id="order-title" className="text-3xl font-black tracking-tight">Request an order</h2>
            <p className="mt-3 text-slate-300">No account needed. Tell us what you want. We’ll reply with availability, price, and pickup or shipping options before you commit.</p>
            <p className="mt-3 text-sm text-slate-300">No payment is collected here. Please don’t include payment details.</p>
          </div>
          <form action={requestOrder} className="space-y-4">
            {order === "invalid" && <p role="alert" className="rounded-xl border border-amber-300/40 p-3 text-amber-100">Please check your email and fill in all order fields.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Name<input name="name" autoComplete="name" required maxLength={100} className={field} /></label>
              <label className="grid gap-1 text-sm">Email<input name="email" type="email" autoComplete="email" required maxLength={254} className={field} /></label>
            </div>
            <label className="grid gap-1 text-sm">What are you looking for?
              <select name="product" defaultValue="" required className={field}>
                <option value="" disabled>Choose a category</option>
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Item details
              <textarea name="details" required rows={4} maxLength={1200} className={field} placeholder="Card or set name, set number, condition, quantity, and whether you’d prefer show pickup or shipping." />
            </label>
            <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
            <button type="submit" className={primary}>Send order request</button>
          </form>
        </section>
      </main>
      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-2 px-5 py-6 text-sm text-slate-300 sm:px-8">
          <span className="mr-auto font-semibold text-slate-100">Mythivex</span>
          <Link href="/my-decks" className="hover:underline">My decks</Link>
          <Link href="/support" className="hover:underline">Help</Link>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <Link href="/terms" className="hover:underline">Terms</Link>
        </div>
      </footer>
    </div>
  )
}
