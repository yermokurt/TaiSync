'use client'

import { useCallback, useEffect, useMemo, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { Clock, ShieldAlert, LogOut, Loader2, RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

function PendingApprovalContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const statusParam = searchParams.get('status') || 'pending'
  const [email, setEmail] = useState<string | null>(null)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [isChecking, setIsChecking] = useState(false)
  const [profileStatus, setProfileStatus] = useState<'pending' | 'active' | 'deactivated'>('pending')
  const supabase = useMemo(() => createClient(), [])

  const checkApprovalStatus = useCallback(async (userId: string) => {
    setIsChecking(true)
    const { data: profile } = await supabase
      .from('profiles')
      .select('status')
      .eq('id', userId)
      .single()
    setIsChecking(false)

    if (profile?.status === 'active') {
      router.replace('/dashboard')
      router.refresh()
    } else if (profile?.status === 'deactivated') {
      setProfileStatus('deactivated')
    }
  }, [router, supabase])

  useEffect(() => {
    let active = true
    let channel: ReturnType<typeof supabase.channel> | null = null

    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        if (!active) return
        setEmail(user.email ?? null)
        await checkApprovalStatus(user.id)
        if (!active) return

        channel = supabase
          .channel(`pending-approval-${user.id}`)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, (payload) => {
            const status = (payload.new as { status?: 'pending' | 'active' | 'deactivated' }).status
            if (status === 'active') {
              router.replace('/dashboard')
              router.refresh()
            } else if (status === 'deactivated') {
              setProfileStatus('deactivated')
            }
          })
          .subscribe()
      } else {
        router.push('/login')
      }
    }
    void fetchUser()
    return () => {
      active = false
      if (channel) void supabase.removeChannel(channel)
    }
  }, [checkApprovalStatus, router, supabase])

  const handleSignOut = async () => {
    setIsSigningOut(true)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const isDeactivated = statusParam === 'deactivated' || profileStatus === 'deactivated'

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-br from-[#0a1628] via-[#0d1f3c] to-[#0a1628] px-6">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-blue-500/10 blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl animate-pulse" />
      </div>

      <div className="relative z-10 w-full max-w-md mx-auto">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-2xl mb-4 ring-2 ring-white/10">
            <img
              src="/TaiSync_Logo.png"
              alt="TaiSync"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-xl font-black text-white tracking-tight">TaiSync</h1>
        </div>

        {/* Status Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
          className="glass-panel rounded-3xl p-8 border border-white/5 shadow-2xl text-center relative overflow-hidden"
        >
          {/* Top glow */}
          <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${isDeactivated ? 'from-rose-500 to-orange-500' : 'from-blue-500 to-cyan-500'}`} />

          <div className="flex flex-col items-center">
            {isDeactivated ? (
              <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mb-6">
                <ShieldAlert size={30} className="animate-bounce" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-6">
                <Clock size={30} className="animate-spin-slow" />
              </div>
            )}

            <h2 className="text-lg font-bold text-white mb-2">
              {isDeactivated ? 'Account Deactivated' : 'Approval Pending'}
            </h2>

            {email && (
              <p className="text-xs text-slate-500 mb-4 bg-white/5 px-3 py-1.5 rounded-full border border-white/5 font-semibold">
                Logged in as: {email}
              </p>
            )}

            <p className="text-xs text-slate-400 dark:text-slate-400 leading-relaxed max-w-sm font-medium">
              {isDeactivated ? (
                <span>
                  Your access has been deactivated by the system owner. If you believe this is an error, please get in touch with the administrator at <strong className="text-rose-400 font-bold">yermokurt8@gmail.com</strong>.
                </span>
              ) : (
                <span>
                  Your registration is successful! To access TaiSync, the trip owner (<strong className="text-cyan-400 font-bold">yermokurt8@gmail.com</strong>) needs to approve and activate your account.
                  <br />
                  <span className="text-[10px] text-slate-500 mt-3 block">
                    This page will automatically redirect once your account is approved.
                  </span>
                </span>
              )}
            </p>

            <div className="w-full h-px bg-white/5 my-6" />

            <div className="w-full flex gap-3">
              {!isDeactivated && <button
                onClick={() => { void supabase.auth.getUser().then(({ data }) => { if (data.user) void checkApprovalStatus(data.user.id) }) }}
                disabled={isChecking}
                className="flex-1 py-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 font-bold text-xs border border-cyan-400/15 flex items-center justify-center gap-2 transition-all active:scale-98 disabled:opacity-50"
              >
                {isChecking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                Check approval status
              </button>}
              <button
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs border border-white/5 flex items-center justify-center gap-2 transition-all active:scale-98 disabled:opacity-50"
              >
                {isSigningOut ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <LogOut size={14} />
                    Sign Out
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>

        {/* Footer */}
        <p className="text-center text-slate-500 text-[10px] mt-8 font-medium">
          TaiSync Taiwan Trip planner &copy; 2026
        </p>
      </div>
    </div>
  )
}

export default function PendingApprovalPage() {
  return (
    <Suspense fallback={
      <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#0a1628] to-[#0d1f3c]">
        <Loader2 size={32} className="text-blue-500 animate-spin" />
      </div>
    }>
      <PendingApprovalContent />
    </Suspense>
  )
}
