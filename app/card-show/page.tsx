'use client'
import Link from 'next/link'
import {QRCodeSVG} from 'qrcode.react'
import {useState,useEffect,useRef} from 'react'
import {api,Card,Order,active,details,deadline,money,message} from './common'
import Shop from './shop'
import {createClient} from '@/lib/supabase/client'

type Booth={store:boolean,open:boolean,title:string,code:string,listed:number,orders:Order[]}
type Stock=Card & {units:number,quantity:number,bin:string}
const pending=(o:Order)=>active(o)||o.phase==='packing'||o.phase==='checkout'
const steps:Record<string,string>={requested:'picking',picking:'ready',ready:'paid'}

function Inventory({refresh,save,busy}:{refresh:number,save:(action:string,p:object)=>Promise<void>,busy:boolean}){
 const [rows,setRows]=useState<Stock[]>([]),[q,setQ]=useState(''),[listed,setListed]=useState(false),[offset,setOffset]=useState(0),[error,setError]=useState('')
 useEffect(()=>{
  let current=true
  const t=setTimeout(()=>api<Stock[]>('inventory',{q,listed,offset}).then(data=>{if(current){setRows(data);setError('')}}).catch(e=>{if(current)setError(message(e))}),250)
  return ()=>{current=false;clearTimeout(t)}
 },[q,listed,offset,refresh])
 return <section><div className="tools"><label className="grow">Find staged singles<input type="search" maxLength={100} value={q} onChange={e=>{setQ(e.target.value);setOffset(0)}} placeholder="Search your collection"/></label>
 <button aria-pressed={listed} onClick={()=>{setListed(!listed);setOffset(0)}}>Listed only</button><Link href="/my-singles">My Singles ↗</Link></div>
 <p>List only copies set aside for this table. Remove listings before reimporting or publishing those cards. Locations are private. House notes appear to buyers.</p>
 {error&&<p role="alert">{error}</p>}
 {!rows.length&&<p>No matching staged singles. <Link href="/import-library?scope=singles">Import singles</Link></p>}
 {rows.slice(0,25).map(c=><form className="panel tools" key={[c.id,c.units,c.cents,c.bin,c.note].join(':')} onSubmit={e=>{
   e.preventDefault()
   const fields=new FormData(e.currentTarget)
   save('stock',{id:c.id,units:Number(fields.get('units')),bin:fields.get('bin'),note:fields.get('note'),cents:Math.round(Number(fields.get('price'))*100)})
 }}>
 <div className="grow"><b>{c.name}</b><small>{details(c)}</small><small>{c.quantity} owned · {c.units||0} listed</small></div>
 <label>Copies<input required name="units" type="number" min="1" max={Math.min(100000,c.quantity)} defaultValue={c.units||1}/></label>
 <label>CAD each<input required name="price" type="number" min=".01" step=".01" max="1000000" defaultValue={c.cents?c.cents/100:''}/></label>
 <label>Private bin<input required name="bin" maxLength={60} placeholder="A-03" defaultValue={c.bin||''}/></label>
 <label className="grow">Public house note<input name="note" maxLength={220} defaultValue={c.note||''} placeholder="Why play this card?"/></label>
 <button className="gold" disabled={busy}>{c.units?'Save':'List'}</button>
 {!!c.units&&<button type="button" disabled={busy} onClick={()=>save('stock',{id:c.id,bin:'',note:'',units:0,cents:1})}>Remove</button>}
 </form>)}
 <div className="tools"><button disabled={!offset} onClick={()=>setOffset(offset-25)}>Previous</button>Page {1+offset/25}<button disabled={rows.length<26} onClick={()=>setOffset(offset+25)}>Next</button></div></section>
}

export default function Table(){
 const [booth,setBooth]=useState<Booth>(),[tab,setTab]=useState('Table'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[history,setHistory]=useState(false)
 const version=useRef(0)
 useEffect(()=>{
  let live=true
  const load=async()=>{
   const seq=version.current
   try{const data=await api<Booth>('dashboard');if(live&&seq===version.current){setBooth(data);setError(old=>old==='Sign in'||old.startsWith('Table unavailable')?'':old)}}
   catch(e){if(live&&seq===version.current){if(message(e)==='Sign in to manage this table.')setBooth(undefined);setError(message(e)==='Sign in to manage this table.'?'Sign in': 'Table unavailable · '+message(e))}}
  }
  load();const timer=setInterval(load,10000)
  return ()=>{live=false;clearInterval(timer)}
 },[])
 async function save(action:string,p:object){
  setError('');setBusy(true);version.current++
  try{const data=await api<Booth>(action,p);setBooth(data);setRefresh(v=>v+1)}
  catch(e){setError(message(e))}
  finally{version.current++;setBusy(false)}
 }
 const url=booth?location.origin+'/card-show/'+booth.code:''
 const openOrders=booth?.orders.filter(pending)||[]
 function present(cards:Card[]){
  const channel=new BroadcastChannel('mythivex-screen')
  channel.postMessage(cards);channel.close()
 }
 return <>
 <header><Link href="/">← Card show home</Link><br/><span className="eyebrow">◆ Mythivex · Private seller dashboard</span><h1>Card Show</h1>
 {booth?<p>{booth.title} · {booth.open?'Pickup open':'Pickup closed'} · {booth.listed} {booth.listed===1?'listing':'listings'} · {openOrders.length} active orders</p>:!error&&<p role="status">Checking seller access…</p>}</header>{error==="Sign in"&&<SellerLogin/>}
 {error&&error!=="Sign in"&&<p role="alert">{error} <button onClick={()=>setError('')}>Dismiss</button></p>}
 {booth&&<>
 <nav className="tools">{['Table','Inventory','Sommelier','Orders'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{if(tab==='Sommelier')present([]);setTab(t)}}>{t}{t==='Orders'?' · '+openOrders.length:''}</button>)}</nav>
 {tab==='Table'&&<div className="split">
 <section className="panel"><h2>Run your table</h2>
 <form className="tools" key={booth.title} onSubmit={e=>{e.preventDefault();save('settings',{title:new FormData(e.currentTarget).get('title'),open:booth.open,rotate:false})}}>
 <label className="grow">Show name & table number<input name="title" required maxLength={70} defaultValue={booth.title}/></label>
 <button disabled={busy}>Rename</button></form>
 <p>Choose staged cards in Inventory. Open the table for 20-minute pickup holds. Existing pickups stay valid when you close it. {booth.store?'Online shopping stays open even when pickup is closed.':'This table is not configured as the online shop.'}</p>
 <div className="tools"><button className="gold" disabled={busy||(!booth.open&&!booth.listed)} onClick={()=>save('settings',{title:booth.title,open:!booth.open,rotate:false})}>{booth.open?'Close table':'Open table'}</button>
 <button disabled={busy||booth.store||booth.open||openOrders.length>0} onClick={()=>{if(confirm('Replace the QR link? Old signs and pickup links will stop working.'))save('settings',{title:booth.title,open:false,rotate:true})}}>Replace QR link</button></div>
 {!booth.store&&<p>Replace the link between shows while closed with no active orders. Your listings and order history carry over.</p>}
 </section>
 <section className="panel qr"><span className="eyebrow">◆ Mythivex{booth.title!=='Mythivex'?' · '+booth.title:''}</span><h2>Scan for the MTG Sommelier</h2>
 <QRCodeSVG value={url} size={216} marginSize={4} level="M" title="Self-service shopping QR code"/>
 <p>{location.host} · Table code <strong>{booth.code.slice(0,8).toUpperCase()}</strong></p><p>Shop now · Save your basket · Continue at home</p>
 <div className="tools"><a target="_blank" rel="noopener" href={url}>Buyer view ↗</a><button onClick={()=>window.print()}>Print sign</button></div>
 </section></div>}
 {tab==='Inventory'&&<Inventory busy={busy} refresh={refresh} save={save}/>}
 {tab==='Sommelier'&&<section><div className="tools"><a target="_blank" rel="noopener" href="/card-show/display">Open customer screen ↗</a><span>Move it to your second monitor. Show up to two cards.</span></div>
 {booth.open?<Shop code={booth.code} present={present}/>:<p>Open the table to search live listings.</p>}</section>}
 {tab==='Orders'&&<>
 <div className="tools"><button aria-pressed={history} onClick={()=>setHistory(!history)}>{history?'Show active only':'Include recent history'}</button><small>Updates every 10 seconds · All prices CAD</small></div>
 {!openOrders.length&&!history&&<p>No active orders.</p>}
 {booth.orders.filter(o=>history||pending(o)).map(o=><article key={o.number} className="panel">
 <h2>{o.online?'Shipping':'Pickup'} #{o.number} · {o.phase} · {money(o.total)}</h2>
 {o.phase==='checkout'&&<p>Awaiting payment. Do not ship. <button disabled={busy} onClick={()=>save('checkPayment',{number:o.number})}>Check with Stripe</button></p>}
 {o.delivery&&<address>{o.delivery.name} · {o.delivery.email}<br/>{['line1','line2','city','state','postal_code','country'].map(k=>o.delivery?.address[k]).filter(Boolean).join(', ')}</address>}
 {o.phase==='packing'&&<button disabled={busy} onClick={()=>{if(confirm('Parcel shipped?'))save('phase',{number:o.number,phase:'shipped'})}}>Mark shipped</button>}
 {active(o)&&<p>Hold ends at {deadline(o)}</p>}
 {[...o.lines].sort((a,b)=>String(a.bin).localeCompare(String(b.bin),undefined,{numeric:true})).map((l,i)=><div key={i} className="row"><b>{l.bin}</b><div className="grow">{l.qty} × {l.name}<small>{details(l)}</small></div>{money(l.cents*l.qty)}</div>)}
 {active(o)&&<div className="tools"><button className="gold" disabled={busy} onClick={()=>{if(o.phase!=='ready'||confirm('Payment received and cards handed over? This deducts inventory.'))save('phase',{number:o.number,phase:steps[o.phase]})}}>{o.phase==='ready'?'Mark paid & collected':o.phase==='requested'?'Start picking':'Mark ready'}</button>
 <button disabled={busy} onClick={()=>{if(confirm('Cancel pickup and release cards?'))save('phase',{number:o.number,phase:'cancelled'})}}>Cancel</button></div>}
 </article>)}</>}
 </>}
 </>
}



function SellerLogin(){
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 return <form className="panel receipt" onSubmit={async e=>{
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   setBusy(true)
   try {
     const {error}=await createClient().auth.signInWithPassword({
       email:String(data.get('email')).trim(),password:String(data.get('password'))
     })
     if(error)throw error
     location.reload()
   }catch(e){setError(message(e));setBusy(false)}
 }}>
 <h2>Seller sign in</h2>
 <label className="grow">Email<input required type="email" name="email" autoComplete="username"/></label>
 <label className="grow">Password<input required type="password" name="password" autoComplete="current-password"/></label>
 {error&&<p role="alert">{error}</p>}
 <div className="tools"><button className="gold" disabled={busy}>Sign in</button></div>
 </form>
}
