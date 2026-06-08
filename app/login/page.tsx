import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import LoginForm from './login-form'

export default async function LoginPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    redirect('/dashboard')
  }

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-500 to-primary-700">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-white/5 blur-3xl" />
      </div>

      {/* Pattern overlay */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
          backgroundSize: '32px 32px',
        }}
      />

      {/* Content */}
      <div className="relative z-10 w-full max-w-sm mx-auto px-6">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-2xl mb-5 ring-4 ring-white/20">
            <img
              src="/TaiSync_Logo.png"
              alt="TaiSync"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">TaiSync</h1>
          <p className="text-white/70 text-sm mt-1.5 text-center leading-relaxed">
            Taiwan Trip Companion<br />November 21–26, 2026
          </p>
        </div>

        {/* Login Card */}
        <LoginForm />

        {/* Footer */}
        <p className="text-center text-white/40 text-xs mt-8">
          Only invited members can access TaiSync
        </p>
      </div>
    </div>
  )
}
