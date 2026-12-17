import { Suspense } from 'react'
import AuthCodeExchange from '@/components/auth-code-exchange'
import TableEntry from './card-show/table-entry'
import { shopIsEmpty } from '@/lib/show-availability'
import './launch.css'

export const dynamic = 'force-dynamic'
export default async function Home() {
  const store=process.env.MYTHIVEX_STORE_CODE
  const empty=store && await shopIsEmpty(store)
  return <div className="launch">
    <header><strong>✦ Mythivex</strong><a href="/card-show">Seller dashboard ↗</a></header>
    <main>
      <div>
        <div className="kicker">Magic: The Gathering · Card Show</div>
        <h1>Find your<br/>next <em>card.</em></h1>
        <p>{empty ? 'We’re getting our first Magic singles ready for the show. Once they’re listed, you can build a basket here and continue at home.' : 'Shop our Magic singles online or at the show. Save your basket here and pick up where you left off at home.'}</p>
        <Suspense><AuthCodeExchange /></Suspense>
        {store ? <a className="shopNow" href={'/card-show/'+store}>{empty?'Explore the MTG Sommelier':'Shop singles'} →</a> : <p>Our online shop is getting ready.</p>}
        <details><summary>At the show? Enter a table code</summary><TableEntry /></details>
      </div>
      <img src="/show-cards.svg" alt="" width="540" height="500"/>
    </main>
    <footer><span>No account needed</span><span>20-minute pickup holds</span><span>Prices in CAD</span></footer>
  </div>
}
