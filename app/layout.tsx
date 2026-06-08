import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { ThemeProvider } from 'next-themes'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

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
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <div className="app-container">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  )
}
