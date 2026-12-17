'use client'
import {useState,useEffect} from 'react'
import {Card,details,money} from '../common'
import {Art} from '../shop'
export default function Display(){
 const [cards,setCards]=useState<Card[]>([])
 useEffect(()=>{
  const channel=new BroadcastChannel('mythivex-screen')
  let timeout:ReturnType<typeof setTimeout>
  channel.onmessage=e=>{setCards(e.data);clearTimeout(timeout);timeout=setTimeout(()=>setCards([]),120000)}
  return ()=>{channel.close();clearTimeout(timeout)}
 },[])
 return <div className="display"><span className="eyebrow">◆ Mythivex · MTG Sommelier</span>
 {!cards.length?<h1>What are you building?</h1>:<div className="split">{cards.map(c=><section key={c.id}><Art card={c}/><h2>{c.name} · {money(c.cents)} CAD</h2><small>{details(c)}</small><p>{c.note}</p></section>)}</div>}
 </div>
}
