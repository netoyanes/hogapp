import 'server-only'
import Stripe from 'stripe'
import { entorno } from './entorno'

let cliente: Stripe | null = null

export function stripe(): Stripe {
  return (cliente ??= new Stripe(entorno.stripeSecret(), {
    appInfo: { name: 'perla-escondida-reservas' },
    // fetch funciona igual en Node (Vercel) y en entornos edge.
    httpClient: Stripe.createFetchHttpClient(),
  }))
}
