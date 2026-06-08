import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Retrieve user session
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  // Define route exclusions
  const isPublicRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/offline') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next')

  // Unauthenticated users
  if (!user) {
    if (!isPublicRoute && pathname !== '/pending-approval') {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
    return supabaseResponse
  }

  // Authenticated users
  if (user) {
    let status = user.user_metadata?.status
    let role = user.user_metadata?.role

    // Fallback: If JWT claims are missing, query DB and synchronize to auth metadata
    if (!status || !role) {
      const [profileResult, memberResult] = await Promise.all([
        supabase.from('profiles').select('status').eq('id', user.id).single(),
        supabase.from('trip_members').select('role').eq('user_id', user.id).single(),
      ])

      status = profileResult.data?.status || 'pending'
      role = memberResult.data?.role || 'member'

      // Write metadata back using service role client to enable JWT-driven checks on next loads
      const adminClient = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll()
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) =>
                request.cookies.set(name, value)
              )
            },
          },
        }
      )

      await adminClient.auth.admin.updateUserById(user.id, {
        user_metadata: { status, role },
      })
    }

    // Asynchronously update last_login_at on successful validation (throttled to once per hour)
    const lastLoginCookie = request.cookies.get('taisync_last_login_logged')
    if (status === 'active' && !lastLoginCookie) {
      const adminClient = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll()
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) =>
                request.cookies.set(name, value)
              )
            },
          },
        }
      )
      adminClient
        .from('profiles')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', user.id)
        .then(({ error }) => {
          if (error) console.error('Failed to update last_login_at:', error.message)
        })

      // Set cookie to prevent redundant updates for 24 hours (86400 seconds)
      supabaseResponse.cookies.set('taisync_last_login_logged', 'true', {
        maxAge: 86400,
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
      })
    }

    // 1. Check if user is deactivated or pending approval
    if (status && status !== 'active') {
      if (pathname !== '/pending-approval') {
        const url = request.nextUrl.clone()
        url.pathname = '/pending-approval'
        url.searchParams.set('status', status)
        return NextResponse.redirect(url)
      }
    } else {
      // 2. Active approved user redirects
      if (pathname === '/pending-approval' || pathname === '/login' || pathname === '/') {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
      }

      // 3. User Management Page RBAC Protection (Owner or Admin only)
      if (pathname.startsWith('/admin/users')) {
        if (role !== 'owner' && role !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }
    }
  }

  return supabaseResponse
}
