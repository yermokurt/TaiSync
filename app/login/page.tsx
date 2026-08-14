import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import LoginForm from './login-form'

export const metadata = { title: 'Login | TaiSync' }

export default async function LoginPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    redirect('/dashboard')
  }

  return (
    <div className="min-h-dvh w-full flex-1 flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-br from-[#0a1628] via-[#0d1f3c] to-[#0a1628] px-4 py-12">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full bg-blue-500/10 blur-[120px]" />
        <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] rounded-full bg-cyan-500/10 blur-[120px]" />
      </div>

      {/* Pattern overlay */}
      <div
        className="absolute inset-0 opacity-[0.02] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
          backgroundSize: '32px 32px',
        }}
      />

      {/* Content */}
      <div className="relative z-10 w-full max-w-[420px] mx-auto flex flex-col items-center">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8 select-none">
          <div className="w-20 h-20 rounded-3xl overflow-hidden shadow-2xl mb-4 ring-4 ring-white/10">
            <img
              src="/TaiSync_Logo.png"
              alt="TaiSync"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">TaiSync</h1>
          <p className="text-slate-400 text-xs mt-1 text-center font-medium leading-relaxed">
            Taiwan Trip Companion · Nov 21–26, 2026
          </p>
        </div>

        {/* Login Card */}
        <LoginForm />

        {/* Footer */}
        <p className="text-center text-slate-500 text-[10px] font-bold uppercase tracking-wider mt-8">
          Create an account to request access to the trip
        </p>
      </div>
    </div>
  )
}
