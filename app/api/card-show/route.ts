import { shopIsEmpty } from '@/lib/show-availability'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClientOrNull } from '@/lib/supabase/admin'
import { createHash } from 'node:crypto'

import { reconcile, shippingFor, stripeClient } from './payments'

const uuid=z.string().uuid()
const cents=z.number().int().min(1).max(100000000)
const q=z.string().trim().max(100)
const cart=z.array(z.object({id:uuid,cents,qty:z.number().int().min(1).max(20)})).min(1).max(30)
const guest=z.discriminatedUnion('action',[
 z.object({action:z.literal('join'),code:z.string().regex(/^[a-f0-9]{8}$/)}),
 z.object({action:z.literal('restore'),code:uuid,ids:z.array(uuid).min(1).max(30)}),
 z.object({action:z.literal('checkout'),code:uuid,secret:uuid,cart}),
 z.object({action:z.literal('cancelCheckout'),code:uuid,secret:uuid}),
 z.object({action:z.literal('visit'),code:uuid}),
 z.object({action:z.literal('track'),code:uuid,secret:uuid}),
 z.object({action:z.literal('search'),code:uuid,q,colors:z.string().regex(/^[WUBRG]{0,5}$/),
  role:z.enum(['Any','House','Draw','Ramp','Removal','Sacrifice','Tokens','Recursion','Protection']),budget:cents.nullable()}),
 z.object({action:z.literal('order'),code:uuid,secret:uuid,cart})
])
const seller=z.discriminatedUnion('action',[
 z.object({action:z.literal('dashboard')}),
 z.object({action:z.literal('checkPayment'),number:z.number().int().positive()}),
 z.object({action:z.literal('settings'),title:z.string().trim().min(1).max(70),open:z.boolean(),rotate:z.boolean()}),
 z.object({action:z.literal('inventory'),q,listed:z.boolean(),offset:z.number().int().nonnegative().max(1000000)}),
 z.object({action:z.literal('stock'),id:z.string().regex(/^\d{1,18}$/),units:z.number().int().min(0).max(100000),cents,bin:z.string().trim().max(60),note:z.string().trim().max(220)}),
 z.object({action:z.literal('phase'),number:z.number().int().positive(),phase:z.enum(['picking','ready','paid','cancelled','shipped'])})
])
const fail=(error:string,status:number)=>Response.json({error},{status})
export async function POST(req:Request){
 if (!req.headers.get('content-type')?.startsWith('application/json') || req.headers.get('sec-fetch-site')==='cross-site') return fail('Invalid request.',400)
 const body=await req.json().catch(()=>null)
 const parsed=z.union([guest,seller]).safeParse(body)
 if(!parsed.success) return fail('Check the fields and try again.',400)
 const p=parsed.data
 const admin=createAdminClientOrNull()
 if(!admin) return fail('Card Show needs a configured database connection.',503)
 let actor:string|null=null
 if(!('code' in p)){
  const {data:{user}}=await (await createClient()).auth.getUser()
  if(!user) return fail('Sign in to manage this table.',401)
  actor=user.id
 }
 const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'local'
 const bucket_id=createHash('sha256').update(ip+'|'+p.action).digest('hex')
 const store=process.env.MYTHIVEX_STORE_CODE?.trim().toLowerCase()
 const rpc=(payload:object)=>admin.rpc('show_api',{actor,p:{...payload,store},bucket_id})
 if(p.action==='checkout'){
   const shipping=shippingFor(p.code)
   if(shipping===null)return fail('Online checkout is unavailable.',503)
   const {data:rows,error}=await rpc({action:'restore',code:p.code,ids:p.cart.map(c=>c.id)})
   if(error||!Array.isArray(rows)||rows.length!==p.cart.length)return fail('Stock changed. Reload your basket.',409)
   const items=p.cart.map(c=>{
     const row=rows.find(r=>r.id===c.id && r.cents===c.cents)
     return {quantity:c.qty,price_data:{tax_behavior:'exclusive' as const,currency:'cad',unit_amount:c.cents,product_data:{name:String(row?.name||'')}}}
   })
   if(items.some(i=>!i.price_data.product_data.name))return fail('Prices changed. Reload your basket.',409)
   const stripe=stripeClient()
   const url=new URL('/card-show/'+p.code,process.env.NEXT_PUBLIC_SITE_URL!).href
   try{
     const session=await stripe.checkout.sessions.create({
       mode:'payment',allowed_payment_method_types:['card'],line_items:items,
       shipping_address_collection:{allowed_countries:['CA']},
       shipping_options:[{shipping_rate_data:{type:'fixed_amount',display_name:'Shipping within Canada',
          fixed_amount:{amount:shipping,currency:'cad'},tax_behavior:'exclusive'}}],
       automatic_tax:{enabled:true},metadata:{source:'mythivex-show'},
       expires_at:Math.floor(Date.now()/1000)+2100,success_url:url,cancel_url:url
     })
     if(!session.url)throw Error()
     const held=await rpc({...p,session:session.id,expires:session.expires_at,shipping})
     if(held.error||held.data?.phase!=='checkout'){
       await stripe.checkout.sessions.expire(session.id)
       return fail(held.data?.error||'Stock changed. Reload your basket and check quantities.',409)
     }
     return Response.json({url:session.url},{headers:{'Cache-Control':'no-store'}})
   }catch{return fail('Unable to start payment. Check your order before trying again.',503)}
 }
 if(p.action==='cancelCheckout'){
   const {data}=await rpc({...p,action:'track'})
   if(!data?.session || data.phase!=='checkout')return fail('Check your latest order status.',409)
   try{
     const session=await stripeClient().checkout.sessions.expire(data.session)
     await reconcile(session)
     return Response.json({ok:true})
   }catch{return fail('Check your payment status before trying again.',409)}
 }
 if(p.action==='checkPayment'){
   const {data}=await rpc({action:'dashboard'})
   const order=data?.orders?.find((o:{number:number})=>o.number===p.number)
   if(!order?.checkout_id || order.phase!=='checkout')return fail('Refresh to see the current order.',409)
   try{
     const session=await stripeClient().checkout.sessions.retrieve(order.checkout_id)
     if(session.status==='open')return fail('Checkout is still open. Payment has not been confirmed.',409)
     await reconcile(session)
   }catch{return fail('Payment could not be verified. Do not ship yet.',503)}
 }
 const {data,error}=await rpc(p.action==='checkPayment'?{action:'dashboard'}:p)
 if(error){
  if(error.code==='PGRST202') return fail('Card Show migration required.',503)
  if(p.action==='order')return fail('A selection changed or is unavailable. Refresh and check your basket.',409)
  if(p.action==='track')return fail('Pickup unavailable. Check with the seller.',404)
  if(error.message==='On hold')return fail('Finish active pickups for this card before editing it.',409)
  return fail('Could not complete this action. Refresh and try again.',409)
 }
 if(data && !data.error){
   if(p.action==='visit'){data.shipping=shippingFor(p.code);data.empty=await shopIsEmpty(p.code)}
   if(!('code' in p) && data.orders){
     data.store=data.code===store
     for(const order of data.orders)delete order.checkout_id
   }
   if(p.action==='track')delete data.session
 }
 return Response.json(data,{headers:{'Cache-Control':'private, no-store'}})
}
