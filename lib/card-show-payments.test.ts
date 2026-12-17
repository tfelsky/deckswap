import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {POST} from '@/app/api/card-show/route'
import {POST as webhook} from '@/app/api/card-show/webhook/route'
import * as payments from '@/app/api/card-show/payments'

const rpc=vi.hoisted(()=>vi.fn())
vi.mock('@/lib/supabase/admin',()=>({createAdminClientOrNull:()=>({rpc}),createAdminClient:()=>({rpc})}))
vi.mock('@/lib/supabase/server',()=>({createClient:vi.fn()}))
const code=crypto.randomUUID(),id=crypto.randomUUID()
const checkout={action:'checkout',code,cart:[{id,cents:250,qty:1}],secret:crypto.randomUUID()}
const post=(body:object)=>POST(new Request('https://example.test/api/card-show',{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
}))
beforeEach(()=>{
 vi.stubEnv('MYTHIVEX_STORE_CODE',code)
 vi.stubEnv('SHOW_CA_SHIPPING_CENTS','450')
 vi.stubEnv('STRIPE_SECRET_KEY','sk_test_fixture')
 vi.stubEnv('SHOW_STRIPE_WEBHOOK_SECRET','whsec_fixture')
 vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://example.test')
})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs();rpc.mockReset()})

test('payment state cannot be set through the browser API',async()=>{
 expect((await post({action:'payment',code,status:'paid'})).status).toBe(400)
 expect((await post({...checkout,code:crypto.randomUUID()})).status).toBe(503)
 expect(rpc).not.toHaveBeenCalled()
})
test('checks current prices before creating a session and expires a failed hold',async()=>{
 const stripe=payments.stripeClient()
 vi.spyOn(payments,'stripeClient').mockReturnValue(stripe)
 const create=vi.spyOn(stripe.checkout.sessions,'create').mockResolvedValue({id:'cs_test',url:'https://example.test/pay',expires_at:123} as never)
 const expire=vi.spyOn(stripe.checkout.sessions,'expire').mockResolvedValue({} as never)
 rpc.mockResolvedValueOnce({data:[{id,cents:300,name:'Mind Stone'}]})
 expect((await post(checkout)).status).toBe(409)
 expect(create).not.toHaveBeenCalled()
 rpc.mockResolvedValueOnce({data:[{id,cents:250,name:'Mind Stone'}]}).mockResolvedValueOnce({error:{}})
 expect((await post(checkout)).status).toBe(409)
 expect(expire).toHaveBeenCalledWith('cs_test')
 rpc.mockResolvedValueOnce({data:[{id,cents:250,name:'Mind Stone'}]}).mockResolvedValueOnce({data:{phase:'checkout'}})
 expect(await (await post(checkout)).json()).toEqual({url:'https://example.test/pay'})
 expect(rpc.mock.calls.at(-1)?.[1].p).toMatchObject({shipping:450,session:'cs_test'})
})
test('accepts signed payment events only and checks the Stripe session',async()=>{
 const stripe=payments.stripeClient()
 vi.spyOn(payments,'stripeClient').mockReturnValue(stripe)
 const payload=JSON.stringify({type:'checkout.session.completed',data:{object:{id:'cs_test',metadata:{source:'mythivex-show'}}}})
 const send=(signature:string)=>webhook(new Request('https://example.test/api/card-show/webhook',{
  method:'POST',headers:{'stripe-signature':signature},body:payload
 }))
 expect((await send('bad')).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 const signature=stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_fixture'})
 vi.spyOn(stripe.checkout.sessions,'retrieve').mockResolvedValue({
  id:'cs_test',metadata:{source:'mythivex-show'},status:'complete',payment_status:'paid',currency:'cad',
  amount_subtotal:250,amount_total:791,total_details:{amount_shipping:450},
  collected_information:{shipping_details:{name:'Buyer',address:{country:'CA'}}}
 } as never)
 rpc.mockResolvedValue({data:{}})
 expect((await send(signature)).status).toBe(200)
 expect(rpc.mock.calls[0][1].p).toMatchObject({session:'cs_test',status:'paid',charged:791,shipping:450,subtotal:250})
})
