import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import {decodeBasket,encodeBasket} from '../app/card-show/basket'
import { expect, test } from 'vitest'

test('show stock isolation, concurrent holds, checkout and expiry', async () => {
 const db = new PGlite()
 const owner = crypto.randomUUID(), other = crypto.randomUUID()
 try {
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values('${owner}'),('${other}');`)
 const schema=readFileSync('docs/sql/single-inventory.sql','utf8')
 await db.exec(schema.slice(schema.indexOf('create table if not exists public.single_inventory_items'),schema.indexOf('create table if not exists public.single_import_events')))
 await db.exec(readFileSync('supabase/migrations/20261216190000_card_show.sql','utf8'))
 await db.exec(`insert into single_inventory_items(user_id,card_name,provider,source_collection_key,source_item_key,quantity,oracle_text,color_identity)
 values('${owner}','Mind Stone','archidekt','1','1',2,'Draw a card','{}'),
 ('${owner}','Private','archidekt','1','2',1,'Draw a card','{U}');`)
 async function call(actor:string|null, action:string, args={}) {
  const res=await db.query<{r:any}>('select show_api($1,$2,$3) r',[actor,JSON.stringify({action,...args}),action])
  return res.rows[0].r
 }
 const {code}=await call(owner,'settings',{open:true,title:'Table 1'})
 expect(await call(null,'join',{code:code.slice(0,8)})).toEqual({code})
 await call(owner,'settings',{open:false,title:'Table 1'})
 expect(await call(null,'join',{code:code.slice(0,8)})).toHaveProperty('error')
 await call(owner,'settings',{open:true,title:'Table 1'})
 const stock={id:'1',units:2,cents:250,bin:'Secret bin',note:'House favourite'}
 await expect(call(other,'stock',stock)).rejects.toThrow()
 await db.exec('alter table single_inventory_items add column marketplace_visible boolean default false;update single_inventory_items set marketplace_visible=true where id=1')
 await expect(call(owner,'stock',stock)).rejects.toThrow('Already listed elsewhere')
 await db.exec('update single_inventory_items set marketplace_visible=false where id=1')
 await call(owner,'stock',stock)
 await expect(db.exec('update single_inventory_items set marketplace_visible=true where id=1')).rejects.toThrow()
 const search={code,q:'',role:'Draw',colors:'B'}
 const cards=await call(null,'search',search)
 expect(cards).toHaveLength(1)
 expect(JSON.stringify(cards)).not.toMatch(/Secret|quantity|units|seller|Private/)
 expect(await call(null,'search',{...search,budget:200})).toHaveLength(0)
 await expect(call(null,'inventory',{code})).rejects.toThrow()
 const cart=[{id:cards[0].id,cents:250,qty:2}]
 const secret=crypto.randomUUID()
 await expect(call(null,'order',{code,cart:[{...cart[0],cents:1}],secret})).rejects.toThrow()
 const [first,second]=await Promise.allSettled([call(null,'order',{code,cart,secret}),call(null,'order',{code,cart,secret:crypto.randomUUID()})])
 expect(first.status).toBe('fulfilled')
 expect(second.status).toBe('rejected')
 const receipt=await call(null,'order',{code,cart,secret})
 expect(receipt.total).toBe(500)
 expect(receipt.number).toBe(1)
 expect(receipt.lines[0].bin).toBeUndefined()
 await expect(db.exec("update single_inventory_items set inventory_status='buy_it_now_live' where id=1")).rejects.toThrow()
 await expect(call(owner,'stock',stock)).rejects.toThrow()
 await expect(call(other,'phase',{number:1,phase:'cancelled'})).rejects.toThrow()
 await call(owner,'phase',{number:1,phase:'cancelled'})
 await call(null,'order',{code,cart,secret:crypto.randomUUID()})
 await db.exec("update show_orders set deadline=now()-interval '1 minute'")
 for (const number of [3,4]) {
  await call(null,'order',{code,cart:[{...cart[0],qty:1}],secret:crypto.randomUUID()})
  for (const phase of ['picking','ready','paid']) await call(owner,'phase',{number,phase})
  await expect(call(owner,'phase',{number,phase:'paid'})).rejects.toThrow()
 }
 expect((await db.query('select quantity,inventory_status from single_inventory_items where id=1')).rows[0]).toEqual({quantity:0,inventory_status:'completed'})
 expect((await call(owner,'dashboard')).orders.find((o:any)=>o.number===2).phase).toBe('expired')
 await call(owner,'settings',{open:false,title:'Table 1'})
 expect((await call(null,'search',search)).error).toBeTruthy()
 // Online store remains accessible after closing pickup. Only listed cards can be restored.
 await db.exec("update single_inventory_items set inventory_status='staged',quantity=2 where id=1")
 await call(owner,'stock',stock)
 const store={code,store:code}
 expect((await call(null,'visit',store)).open).toBe(false)
 const listed=await call(null,'search',{...search,...store})
 const onlineCart=[{id:listed[0].id,qty:2,cents:250}]
 expect(decodeBasket(encodeBasket(onlineCart))).toEqual(onlineCart)
 expect(()=>decodeBasket(encodeBasket([...onlineCart,...onlineCart]))).toThrow()
 expect(await call(null,'restore',{...store,ids:[listed[0].id]})).toEqual(listed)
 expect(await call(null,'order',{...store,cart:onlineCart,secret:crypto.randomUUID()})).toHaveProperty('error')
 const checkout={...store,cart:onlineCart,secret:crypto.randomUUID(),session:'cs_first',shipping:500}
 const pending=await call(null,'checkout',checkout)
 expect(pending.phase).toBe('checkout')
 expect(await call(null,'search',{...search,...store})).toHaveLength(0)
 await expect(call(owner,'phase',{number:pending.number,phase:'paid'})).rejects.toThrow()
 await call(null,'payment',{session:'cs_first',status:'expired'})
 expect(await call(null,'search',{...search,...store})).toHaveLength(1)
 const token=crypto.randomUUID()
 const paid=await call(null,'checkout',{...checkout,secret:token,session:'cs_second'})
 const event={session:'cs_second',status:'paid',shipping:500,subtotal:500,charged:1130,delivery:{name:'Test Buyer'}}
 await expect(call(null,'payment',{...event,subtotal:1})).rejects.toThrow()
 await call(null,'payment',event)
 await call(null,'payment',event)
 const receiptOnline=await call(null,'track',{code,secret:token})
 expect(receiptOnline).toMatchObject({phase:'packing',total:1130})
 expect(receiptOnline.delivery).toBeUndefined()
 expect((await call(owner,'dashboard')).orders[0].delivery.name).toBe('Test Buyer')
 await call(owner,'phase',{number:paid.number,phase:'shipped'})
 expect((await call(null,'track',{code,secret:token})).phase).toBe('shipped')
 expect((await db.query<{quantity:number}>('select quantity from single_inventory_items where id=1')).rows[0].quantity).toBe(0)
 } finally {await db.close()}
},30000)
