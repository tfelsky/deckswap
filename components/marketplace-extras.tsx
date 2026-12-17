'use client'

import { usePathname } from 'next/navigation'
import { AnalyticsConsentGate } from './analytics-consent'
import { SupportFab } from './support-fab'

export function MarketplaceExtras() {
  const path = usePathname()
  if (path === '/' || path.startsWith('/card-show')) return null
  return <><AnalyticsConsentGate /><SupportFab /></>
}
