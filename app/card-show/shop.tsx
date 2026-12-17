'use client'
import {useEffect,useState,useRef} from 'react'
import {api,Card,Order,Line,details,money,active,deadline,message} from './common'

import {decodeBasket,encodeBasket} from './basket'

const pairings:Record<string,string>={
 House:'Personal picks from the seller',Draw:'Keep your hand full',Ramp:'Find lands or produce mana',Removal:'Answer opposing threats',Sacrifice:'Turn creatures into resources',Tokens:'Build a wider board',Recursion:'Recover cards from your graveyard',Protection:'Keep your key pieces in play'
}
const colours:Record<string,string>={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'}
function key(){
 const bytes=crypto.getRandomValues(new Uint8Array(16))
 bytes[6]=(bytes[6]&15)|64
 bytes[8]=(bytes[8]&63)|128
 return Array.from(bytes,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')
}
export function Art({card}:{card:Card}){
 return card.image?<img referrerPolicy="no-referrer" loading="lazy" src={card.image} alt={card.name}/>:<div className="placeholder">{card.name}</div>
}
export default function Shop({code,present}:{code:string,present?: (cards:Card[])=>void}){
 const [title,setTitle]=useState(''),[error,setError]=useState(''),[role,setRole]=useState('Any'),[colors,setColors]=useState(''),[q,setQ]=useState(''),[budget,setBudget]=useState('')
 const [cards,setCards]=useState<Card[]|null>(null),[cart,setCart]=useState<Line[]>([]),[order,setOrder]=useState<Order|null>(null)
 const [busy,setBusy]=useState(false),[secret,setSecret]=useState(''),[expanded,setExpanded]=useState<Card|null>(null)
 const [picks,setPicks]=useState<Card[]>([])
 const storage='mythivex.pickup.'+code
 const attempt=useRef('')
 const request=useRef(0)
 const basketKey='mythivex.basket.'+code
 const [empty,setEmpty]=useState(false)
 const [pickup,setPickup]=useState(false)
 const [shipping,setShipping]=useState<number|null>(null)
 const [savedHere,setSavedHere]=useState(true)
 const [info,setInfo]=useState('')
 const [link,setLink]=useState('')
 function persist(lines:Line[]){
   setCart(lines)
   setLink('')
   try{localStorage.setItem(basketKey,encodeBasket(lines));setSavedHere(true)}
   catch{setSavedHere(false)}
 }
 useEffect(()=>{
  let live=true
  async function load(){
    let saved='',basket=''
    if(!present){
      try{saved=localStorage.getItem(storage)||'';basket=localStorage.getItem(basketKey)||''}
      catch{setSavedHere(false)}
      if(saved){setSecret(saved);return}
    }
    const v=await api<{title:string,open:boolean,empty:boolean,shipping:number|null}>('visit',{code})
    if(!live)return
    setEmpty(v.empty);setPickup(v.open);setShipping(v.shipping)
    const incoming=!present&&location.hash.startsWith('#basket=')?location.hash.slice(8):''
    if(incoming||basket){
      try{
        const useLink=incoming&&(!basket||basket===incoming||confirm('Replace the basket on this device with the linked basket?'))
        const items=decodeBasket(useLink?incoming:basket)
        if(items.length){
          const rows=await api<Card[]>('restore',{code,ids:items.map(c=>c.id)})
          if(!live)return
          const lines=items.flatMap(item=>{
            const row=rows.find(r=>r.id===item.id)
            return row?[{...row,qty:item.qty}]:[]
          })
          const changed=lines.some(c=>items.find(i=>i.id===c.id)?.cents!==c.cents)
          const missing=items.length-lines.length
          setInfo([missing?missing+' unavailable selection(s) left out.':'',changed?'Prices changed. Review your basket.':'',lines.length?'Your basket is below.':''].join(' '))
          if(!missing||useLink)persist(lines)
          else setCart(lines)
        }
        if(incoming)history.replaceState(null,'',location.pathname)
      }catch(e){
        if(!live)return
        setError(message(e))
        if(incoming)history.replaceState(null,'',location.pathname)
      }
    }
    setTitle(v.title)
  }
  load().catch(e=>{if(live)setError(message(e))})
  return ()=>{live=false}
 },[code,storage,basketKey,!!present])
 useEffect(()=>{
  if(!secret)return
  let live=true
  async function poll(){
   try{const o=await api<Order>('track',{code,secret});if(live){setOrder(o);setError('')
     if(['paid','packing','shipped'].includes(o.phase)){
       try{if(localStorage.getItem(storage)===secret)localStorage.removeItem(basketKey)}catch{}
     }}}
   catch(e){if(live)setError(message(e))}
  }
  poll()
  const timer=setInterval(poll,10000)
  return ()=>{live=false;clearInterval(timer)}
 },[code,secret])
 async function find(nextRole=role){
  setRole(nextRole)
  const id=++request.current
  setError('');setCards(null)
  if(q.trim().length<2&&nextRole==='Any'){setError('Enter at least two characters or select a role.');return}
  setBusy(true)
  try{
   const rows=await api<Card[]>('search',{code,q,role:nextRole,colors,budget:budget?Math.round(Number(budget)*100):null})
   if(id===request.current)setCards(rows)
  }catch(e){if(id===request.current)setError(message(e))}
  finally{if(id===request.current)setBusy(false)}
 }
 function change(card:Card,delta:number){
  attempt.current=''
  setInfo('')
  const line=cart.find(c=>c.id===card.id)
  persist(line?cart.map(c=>c.id===card.id?{...c,qty:c.qty+delta}:c).filter(c=>c.qty>0):[...cart,{...card,qty:1}])
 }
 async function submit(online=false){
  setBusy(true);setError('')
  const token=attempt.current||key()
  attempt.current=token
  try{
   if(online){
     const result=await api<{url:string}>('checkout',{code,secret:token,cart:cart.map(({id,qty,cents})=>({id,qty,cents}))})
     try{localStorage.setItem(storage,token)}catch{alert('Keep your Stripe confirmation. This browser cannot save your order status.')}
     location.assign(result.url)
     return
   }
   const o=await api<Order>('order',{code,secret:token,cart:cart.map(({id,qty,cents})=>({id,qty,cents}))})
   setOrder(o);setSecret(token);setCart([]);attempt.current=''
   try { localStorage.setItem(storage,token) } catch { alert('Keep this tab open. This browser cannot save your pickup.') }
  }catch(e){setError(message(e))}finally{setBusy(false)}
 }
 function compare(card:Card){
  const next=picks.some(c=>c.id===card.id)?picks.filter(c=>c.id!==card.id):[...picks.slice(-1),card]
  setPicks(next);present?.(next)
 }
 const notice=error&&<p role="alert">{error}</p>
 if(secret||order)return <section className="panel receipt">
  <span className="eyebrow">Mythivex · {order?.online?'Shipping order':'Order status'}</span>
  {!order&&!error&&<p role="status">Checking order…</p>}{order&&<><h1>{order.online?'Order':'Pickup'} #{order.number}</h1><h2 aria-live="polite">{order.phase}</h2>
   {order.phase==='checkout'&&<><p>Waiting for payment confirmation. If you left checkout without paying, release the hold to edit your basket.</p>
    <button disabled={busy} onClick={async()=>{
      setBusy(true)
      try{await api('cancelCheckout',{code,secret});localStorage.removeItem(storage);location.reload()}
      catch(e){setError(message(e))}finally{setBusy(false)}
    }}>Cancel unpaid checkout</button></>}
   {order.phase==='packing'&&<p>Payment received. We’re preparing your shipment.</p>}
   {order.phase==='shipped'&&<p>Your order has shipped.</p>}
   {active(order)&&<p>{order.phase==='ready'?'Show this screen to the seller.':'Keep this screen for updates.'} Hold ends at {deadline(order)}.</p>}
   {order.lines.map((c,i)=><div className="row" key={i}><div>{c.qty} × {c.name}<small>{details(c)}</small></div><b>{money(c.qty*c.cents)}</b></div>)}
   {order.online&&<small>{order.phase==='packing'||order.phase==='shipped'?'Total including shipping and applicable taxes':'Items subtotal'}</small>}
   <h2>{money(order.total)} CAD</h2></>}
  {notice}
  {!order&&error&&<button onClick={()=>{if(confirm('Forget this order on this browser? This does not cancel the order.')){localStorage.removeItem(storage);location.reload()}}}>Forget this order</button>}
  {(order&&!active(order)&&order.phase!=='checkout')&&<button onClick={()=>{try { localStorage.removeItem(storage) } catch {} location.reload()}}>{order?.phase==='expired'||order?.phase==='cancelled'?'Return to basket':'Shop again'}</button>}
 </section>
 return <>
 {!present&&<header><a href="/">← Home</a><br/><span className="eyebrow">◆ Mythivex{title&&title!=='Mythivex'?' · '+title:''}</span><h1>The MTG Sommelier</h1><p>Search by name or choose a role. Save your basket and continue at home. All prices are in CAD.</p></header>}
 {notice}
 {!title&&!error&&<p role="status">Opening the shop…</p>}
 {empty&&<p className="panel" role="status">No singles are listed yet. You can explore the filters below and check back for available cards.</p>}
 {info&&<p role="status">{info}</p>}
 {title&&<>
 <form className="panel" onSubmit={e=>{e.preventDefault();find()}}>
  <div className="tools"><label className="grow">Card, type or rules text<input type="search" placeholder="Try Goblin, Sol Ring or draw a card" value={q} onChange={e=>setQ(e.target.value)} maxLength={100}/></label>
  <label>Max CAD per card<input type="number" min=".01" step=".01" max="1000000" placeholder="Any" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
  <button className="gold" disabled={busy}>Search</button></div>
  <div className="tools"><span>Commander colours</span>{Object.entries(colours).map(([letter,name])=><button className="mana" key={letter} title={name} aria-label={name} type="button" aria-pressed={colors.includes(letter)} onClick={()=>setColors(colors.includes(letter)?colors.replace(letter,''):colors+letter)}>{letter}</button>)}<small>{colors?'Includes colourless':'All colours'}</small></div>
  <div className="tools">{['Any',...Object.keys(pairings)].map(r=><button key={r} type="button" aria-pressed={role===r} disabled={busy} onClick={()=>{if(r==='Any'&&!q.trim()){setRole(r);setCards(null);setError('')}else find(r)}}>{r==='House'?'House picks':r}</button>)}</div>
 </form>
 {present&&<div className="tools"><span>Customer screen · {picks.map(c=>c.name).join(' + ')||'Idle'}</span><button onClick={()=>{setPicks([]);present([])}}>Clear screen</button></div>}
 {busy&&<p role="status">Working…</p>}
 {cards&&<><h2>{pairings[role]||'Matches'} · CAD</h2>
 {!cards.length?<p>No available matches. Try fewer filters or ask the seller.</p>:<small>Up to 12 matches. Select artwork to read the card.</small>}
 <div className="catalog">{cards.map(c=><article key={c.id} className="panel">
  <button className="art" onClick={()=>setExpanded(c)}><Art card={c}/></button>
  <b>{c.name}</b><small>{details(c)}</small>
  {c.note&&<p>{c.note}</p>}
  <button className="gold" disabled={busy||(!present&&((cart.find(x=>x.id===c.id)?.qty||0)>=20||cart.length>=30))} onClick={()=>present?compare(c):change(c,1)}>{present?(picks.some(x=>x.id===c.id)?'Hide':'Show'):'Add'} · {money(c.cents)}</button>
 </article>)}</div></>}
 {expanded&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>setExpanded(null)}><button onClick={()=>setExpanded(null)}>Close</button><Art card={expanded}/><h2>{expanded.name}</h2>{expanded.kind}<p>{expanded.rules}</p></dialog>}
 {cart.length>0&&<><a className="basket" href="#basket">Basket · {money(cart.reduce((s,c)=>s+c.qty*c.cents,0))} CAD ↓</a>
 <section className="panel" id="basket"><h2>Your selection</h2>{cart.map(c=><div className="row" key={c.id}><div>{c.name}<small>{details(c)}</small></div><div className="tools"><button aria-label={`Remove one ${c.name}`} disabled={busy} onClick={()=>change(c,-1)}>−</button>{c.qty}<button aria-label={`Add one ${c.name}`} disabled={busy||c.qty>=20} onClick={()=>change(c,1)}>+</button>{money(c.cents*c.qty)}</div></div>)}
 <p>{savedHere?'Saved in this browser.':'Browser saving unavailable. Copy a basket link before leaving.'} Saved cards are not reserved. Prices and availability may change.</p>
 <button onClick={async()=>{
   const url=location.origin+location.pathname+'#basket='+encodeBasket(cart)
   setLink(url)
   try{await navigator.clipboard.writeText(url);setInfo('Basket link copied.')}catch{}
 }}>Copy basket link</button>
 {link&&<label className="grow">{info==='Basket link copied.'?'Copied. ':''}Open this link on another device to continue with these cards<input readOnly value={link} onFocus={e=>e.target.select()}/></label>}
 {shipping!=null?<><p>Shipping within Canada · {money(shipping)} CAD. Tax calculated at checkout.</p>
 <button disabled={busy} className="gold" onClick={()=>submit(true)}>Pay online &amp; ship</button></>:<p>Shipping checkout is currently unavailable.</p>}
 {pickup?<><p>At the show? Request a 20-minute hold and pay at the table.</p>
 <button disabled={busy} onClick={()=>submit()}>Request pickup · {money(cart.reduce((s,c)=>s+c.cents*c.qty,0))} CAD</button></>:<p>Show pickup is closed.</p>}
 {notice}</section></>}
 </>}
 </>
}
