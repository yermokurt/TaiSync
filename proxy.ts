import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    // The generated worker must be served as JavaScript without an auth
    // redirect. Static assets do not need Supabase session refreshes either.
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:js|css|svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
}
