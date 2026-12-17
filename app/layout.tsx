import type { Metadata } from 'next'
import { ActionFeedback } from '@/components/action-feedback'
import { MarketplaceExtras } from '@/components/marketplace-extras'

import { Toaster } from '@/components/ui/sonner'
import { getSiteUrl } from '@/lib/site'
import './globals.css'

const siteUrl = getSiteUrl()

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'Mythivex Card Show | MTG Sommelier',
  description: 'Shop Mythivex Magic singles online or at the show. Save your basket and continue at home.',
  alternates: {
    canonical: '/',
  },
  generator: 'v0.app',
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName: 'Mythivex',
    title: 'Mythivex Card Show | MTG Sommelier',
    description:
      'Shop Mythivex Magic singles online or at the show. Save your basket and continue at home.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Mythivex Card Show | MTG Sommelier',
    description:
      'Shop Mythivex Magic singles online or at the show. Save your basket and continue at home.',
  },
  icons: {
    icon: [
      {
        url: '/favicon-32x32.png',
        sizes: '32x32',
        type: 'image/png',
      },
    ],
    shortcut: '/favicon-32x32.png',
    apple: '/apple-touch-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <a
          href="#main-content"
          className="skip-link sr-only fixed left-4 top-4 z-[100] rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground focus:not-sr-only focus:outline-none focus:ring-4 focus:ring-ring/60"
        >
          Skip to main content
        </a>
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
        <ActionFeedback />
        <Toaster richColors position="top-right" />
        <MarketplaceExtras />
      </body>
    </html>
  )
}
