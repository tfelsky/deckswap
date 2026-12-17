import Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/admin'

export function shippingFor(code:string) {
  const amount = process.env.SHOW_CA_SHIPPING_CENTS
  if (code !== process.env.MYTHIVEX_STORE_CODE || !amount || !/^\d{1,6}$/.test(amount)
    || !process.env.STRIPE_SECRET_KEY || !process.env.SHOW_STRIPE_WEBHOOK_SECRET
    || !process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://')) return null
  return Number(amount)
}

export function stripeClient() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {timeout:10000, maxNetworkRetries:1})
}

export async function reconcile(session:Stripe.Checkout.Session) {
  if (session.metadata?.source !== 'mythivex-show') return
  const expired = session.status === 'expired'
  const ship = session.collected_information?.shipping_details
  if (!expired && (session.payment_status !== 'paid' || session.status !== 'complete'
      || session.currency !== 'cad' || ship?.address?.country !== 'CA')) throw Error('Unconfirmed shipping payment')
  const {error} = await createAdminClient().rpc('show_api',{
    actor:null,bucket_id:'stripe',p:{
      action:'payment', session:session.id, status:expired?'expired':'paid',
      subtotal:session.amount_subtotal, shipping:session.total_details?.amount_shipping,
      charged:session.amount_total,
      delivery:expired?null:{name:ship?.name, address:ship?.address, email:session.customer_details?.email}
    }
  })
  if(error) throw Error('Could not record payment')
}
