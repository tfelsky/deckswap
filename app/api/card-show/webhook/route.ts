import { reconcile, stripeClient } from '../payments'

export async function POST(req: Request) {
  const secret = process.env.SHOW_STRIPE_WEBHOOK_SECRET
  if (!secret || !process.env.STRIPE_SECRET_KEY) return new Response(null,{status:503})
  const stripe = stripeClient()
  let event
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature') || '', secret)
  } catch {
    return new Response(null,{status:400})
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.expired') {
    try {
      if(event.data.object.metadata?.source==='mythivex-show')
        await reconcile(await stripe.checkout.sessions.retrieve(event.data.object.id))
    } catch {
      return new Response(null,{status:500})
    }
  }
  return new Response(null,{status:200})
}
