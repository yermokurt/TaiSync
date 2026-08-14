'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

/** Keeps next-themes at a single client boundary beneath the server root layout. */
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <NextThemesProvider attribute="class" defaultTheme="dark" enableSystem>{children}</NextThemesProvider>
}
