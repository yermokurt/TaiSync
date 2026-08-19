import type { Metadata, Viewport } from 'next'
import ThemeProvider from '@/components/ThemeProvider'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'TaiSync — Taiwan Travel Planner',
    template: '%s | TaiSync',
  },
  description:
    'Your premium Taiwan trip companion. Plan itineraries, track expenses, share locations, and explore Taiwan together — built for 6 travelers.',
  keywords: ['Taiwan', 'travel planner', 'group travel', 'itinerary', 'Taiwan trip'],
  authors: [{ name: 'TaiSync Team' }],
  creator: 'TaiSync',
  applicationName: 'TaiSync',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'TaiSync',
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: 'website',
    siteName: 'TaiSync',
    title: 'TaiSync — Taiwan Travel Planner',
    description: 'Your premium Taiwan trip companion for 6 travelers.',
  },
}

export const viewport: Viewport = {
  themeColor: '#207a94',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" sizes="2000x2000" href="/TaiSync_AppLogo.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <div className="app-container">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  )
}
