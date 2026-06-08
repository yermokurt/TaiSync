'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { User, Users, LogOut, Crown, UserMinus, Mail, ChevronRight, Shield, Globe, Sun, Moon, Laptop, Plus, X, Coins } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import Avatar from '@/components/shared/Avatar'
import { useCurrencyPreference } from '@/lib/hooks/useCurrencyPreference'
import type { Profile, TripMember, MemberRole } from '@/lib/types'

export default function SettingsPage() {
  const router = useRouter()
  const supabase = createClient()
  const { theme, setTheme } = useTheme()
  const { currency, setCurrency } = useCurrencyPreference()

  const [profile, setProfile] = useState<Profile | null>(null)
  const [members, setMembers] = useState<(TripMember & { profile: Profile })[]>([])
  const [userRole, setUserRole] = useState<MemberRole>('member')
  const [userId, setUserId] = useState<string | null>(null)
  const [tripId, setTripId] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteMessage, setInviteMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [removingMember, setRemovingMember] = useState<string | null>(null)
  const [signOutLoading, setSignOutLoading] = useState(false)
  const [mounted, setMounted] = useState(false)

  // Avoid hydration mismatch for theme buttons
  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)

      const [profileResult, memberResult] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('trip_members').select('trip_id, role').eq('user_id', user.id).single(),
      ])

      setProfile(profileResult.data)
      setEditName(profileResult.data?.full_name ?? '')
      setUserRole(memberResult.data?.role as MemberRole)
      setTripId(memberResult.data?.trip_id ?? null)

      if (memberResult.data?.trip_id) {
        const { data: membersData } = await supabase
          .from('trip_members')
          .select('*, profile:profiles!user_id(*)')
          .eq('trip_id', memberResult.data.trip_id)
        setMembers((membersData ?? []) as any[])
      }
    }
    init()
  }, [])

  const saveName = async () => {
    if (!userId || !editName.trim()) return
    await supabase.from('profiles').update({ full_name: editName.trim() }).eq('id', userId)
    setProfile(prev => prev ? { ...prev, full_name: editName.trim() } : prev)
    setIsEditing(false)
  }

  const inviteMember = async () => {
    if (!tripId || !inviteEmail.trim() || userRole !== 'owner') return
    setInviteLoading(true)
    setInviteMessage(null)

    // Look up user by email
    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', inviteEmail.trim())
      .single()

    if (!targetProfile) {
      setInviteMessage({ type: 'error', text: 'No user found with that email. They must sign up first.' })
      setInviteLoading(false)
      return
    }

    // Check if already a member
    const { data: existing } = await supabase
      .from('trip_members')
      .select('id')
      .eq('trip_id', tripId)
      .eq('user_id', targetProfile.id)
      .single()

    if (existing) {
      setInviteMessage({ type: 'error', text: 'This person is already a member.' })
      setInviteLoading(false)
      return
    }

    const { error } = await supabase.from('trip_members').insert({
      trip_id: tripId,
      user_id: targetProfile.id,
      role: 'member',
      invited_by: userId,
    })

    if (error) {
      setInviteMessage({ type: 'error', text: 'Failed to invite member.' })
    } else {
      setInviteMessage({ type: 'success', text: `Successfully invited ${inviteEmail}!` })
      setInviteEmail('')
      // Refresh members
      const { data: membersData } = await supabase.from('trip_members').select('*, profile:profiles!user_id(*)').eq('trip_id', tripId)
      setMembers((membersData ?? []) as any[])
    }

    setInviteLoading(false)
  }

  const removeMember = async (memberId: string) => {
    if (!tripId || userRole !== 'owner') return
    await supabase.from('trip_members').delete().eq('id', memberId).eq('trip_id', tripId)
    setMembers(prev => prev.filter(m => m.id !== memberId))
    setRemovingMember(null)
  }

  const handleSignOut = async () => {
    setSignOutLoading(true)
    await supabase.auth.signOut()
    router.push('/login')
  }

  const isOwner = userRole === 'owner'

  // Estimate trip progress based on time
  const getTripTimelineProgress = () => {
    const today = new Date().getTime()
    const tripStart = new Date('2026-11-21').getTime()
    const creationTime = new Date('2026-06-01').getTime()

    if (today > tripStart) return 100
    const totalDuration = tripStart - creationTime
    const elapsed = today - creationTime
    return Math.max(5, Math.min(95, Math.round((elapsed / totalDuration) * 100)))
  }

  return (
    <div className="min-h-dvh pb-32 max-w-2xl mx-auto px-4 pt-4">

      <div className="space-y-6">

        {/* iOS-Style Profile Avatar Header Card */}
        <div className="glass-card p-6 border-white/5 dark:border-white/10 shadow-xl relative overflow-hidden bg-gradient-to-br from-blue-500/5 via-transparent to-purple-500/5">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
            <Avatar profile={profile} size="xl" index={0} />
            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                {isEditing ? (
                  <div className="flex gap-2 w-full mt-1.5">
                    <input
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="flex-1 text-xs border border-slate-500/10 bg-slate-950/20 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-400"
                      placeholder="Enter name"
                      autoFocus
                    />
                    <button onClick={saveName} className="px-3 py-2 bg-blue-500 text-white rounded-xl text-xs font-bold">Save</button>
                    <button onClick={() => setIsEditing(false)} className="px-3 py-2 bg-slate-500/10 text-slate-300 rounded-xl text-xs">Cancel</button>
                  </div>
                ) : (
                  <>
                    <h2 className="text-xl font-bold text-slate-800 dark:text-white truncate">{profile?.full_name ?? 'TaiSync Traveler'}</h2>
                    <span className={cn(
                      'inline-flex items-center gap-1 text-[9px] px-2.5 py-0.5 rounded-full font-bold self-center sm:self-auto uppercase tracking-wider',
                      isOwner ? 'bg-amber-500/10 text-amber-500 border border-amber-500/15' : 'bg-blue-500/10 text-blue-400 border border-blue-500/15'
                    )}>
                      {isOwner ? <Crown size={10} /> : null} {isOwner ? 'Trip Owner' : 'Squad Member'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-center sm:justify-start gap-1">
                <Mail size={12} className="text-slate-400" /> {profile?.email}
              </p>
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold mt-2.5"
                >
                  Edit Profile Name
                </button>
              )}
            </div>
          </div>

          {/* Trip Timeline Progress Slider */}
          <div className="mt-6 pt-5 border-t border-slate-500/10">
            <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              <span>Taiwan 2026 Trip Planning Progress</span>
              <span className="text-blue-400">{getTripTimelineProgress()}% Ready</span>
            </div>
            <div className="h-1.5 w-full bg-slate-500/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition-all duration-1000"
                style={{ width: `${getTripTimelineProgress()}%` }}
              />
            </div>
          </div>
        </div>

        {/* Group 1: Theme Settings Switcher */}
        {mounted && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-card p-5 border-white/5 dark:border-white/10 shadow-md">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3.5 flex items-center gap-1.5">
                <Sun size={14} className="text-indigo-400" />
                <span>Theme Preferences</span>
              </h3>

              {/* Sliding Pill Selector */}
              <div className="flex bg-slate-500/5 p-1 rounded-2xl border border-white/5">
                {[
                  { value: 'light', label: 'Light', icon: Sun },
                  { value: 'dark', label: 'Dark', icon: Moon },
                  { value: 'system', label: 'System', icon: Laptop }
                ].map((itemTheme) => (
                  <button
                    key={itemTheme.value}
                    onClick={() => setTheme(itemTheme.value)}
                    className={cn(
                      'flex-1 py-2.5 rounded-xl text-xs font-bold capitalize transition-all duration-300 flex items-center justify-center gap-1.5',
                      theme === itemTheme.value
                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-md'
                        : 'text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    )}
                  >
                    <itemTheme.icon size={12} />
                    <span>{itemTheme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Currency Preference Panel */}
            <div className="glass-card p-5 border-white/5 dark:border-white/10 shadow-md">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3.5 flex items-center gap-1.5">
                <Coins size={14} className="text-blue-400" />
                <span>Currency Settings</span>
              </h3>

              <div className="flex bg-slate-500/5 p-1 rounded-2xl border border-white/5">
                {[
                  { value: 'NTD', label: 'NTD' },
                  { value: 'PHP', label: 'PHP' }
                ].map((itemCurr) => (
                  <button
                    key={itemCurr.value}
                    onClick={() => setCurrency(itemCurr.value as 'NTD' | 'PHP')}
                    className={cn(
                      'flex-1 py-2.5 rounded-xl text-xs font-bold transition-all duration-300 flex items-center justify-center gap-1.5',
                      currency === itemCurr.value
                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-md'
                        : 'text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    )}
                  >
                    <span>{itemCurr.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Admin Dashboard (Owner or Admin Only) */}
        {(userRole === 'owner' || userRole === 'admin') && (
          <div className="glass-card p-5 border-white/5 dark:border-white/10 shadow-md bg-gradient-to-br from-blue-500/5 via-transparent to-cyan-500/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield size={16} className="text-blue-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white">Admin User Control</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Approve and activate new registered users</p>
                </div>
              </div>
              <Link
                href="/admin/users"
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-[10px] font-bold shadow-md hover:shadow-lg hover:shadow-blue-500/25 transition-all flex items-center gap-1"
              >
                <span>Manage Users</span>
                <ChevronRight size={10} />
              </Link>
            </div>
          </div>
        )}

        {/* Group 2: Trip Members Squad Panel */}
        <div className="glass-card p-5 border-white/5 dark:border-white/10 shadow-md space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Users size={14} className="text-teal-400" />
              <span>Trip Squad ({members.length})</span>
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-blue-500/10 border-blue-500/20 text-blue-400">
              Approved Members
            </span>
          </div>

          <div className="space-y-2">
            {members.map((m, i) => (
              <div key={m.id} className="flex items-center gap-3 p-3 rounded-2xl glass-card bg-slate-500/5 border-transparent">
                <Avatar profile={m.profile} size="md" index={i} showStatus />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{m.profile?.full_name ?? 'Member'}</p>
                    {m.role === 'owner' && <Crown size={11} className="text-amber-400 shrink-0" />}
                  </div>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">{m.profile?.email}</p>
                </div>
                {isOwner && m.user_id !== userId && (
                  <button
                    onClick={() => setRemovingMember(m.id)}
                    className="w-8 h-8 rounded-xl bg-slate-500/5 hover:bg-rose-500/15 border border-transparent hover:border-rose-500/20 flex items-center justify-center text-slate-400 hover:text-rose-400 transition-all shrink-0"
                    title="Remove Member"
                  >
                    <UserMinus size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Invitation block (owner only) */}
          {isOwner && (
            <div className="pt-3 border-t border-slate-500/10">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-2">Invite Traveler by Email</label>
              <div className="flex gap-2">
                <input
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  placeholder="traveler@email.com"
                  type="email"
                  className="flex-1 input-base"
                />
                <button
                  onClick={inviteMember}
                  disabled={!inviteEmail || inviteLoading}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-xs font-bold hover:shadow-lg hover:shadow-blue-500/10 transition-all disabled:opacity-50 shrink-0"
                >
                  {inviteLoading ? 'Sending...' : 'Invite'}
                </button>
              </div>
              {inviteMessage && (
                <p className={cn(
                  'text-xs mt-2 font-medium',
                  inviteMessage.type === 'success' ? 'text-emerald-500' : 'text-rose-500'
                )}>
                  {inviteMessage.text}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Group 3: Trip Metadata Details */}
        <div className="glass-card p-5 border-white/5 dark:border-white/10 shadow-md">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3.5 flex items-center gap-1.5">
            <Globe size={14} className="text-orange-400" />
            <span>Destination Info</span>
          </h3>

          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between py-2.5 border-b border-slate-500/10">
              <span className="text-slate-500 dark:text-slate-400">Target Country</span>
              <span className="font-bold text-slate-800 dark:text-white">Taiwan 🇹🇼</span>
            </div>
            <div className="flex items-center justify-between py-2.5 border-b border-slate-500/10">
              <span className="text-slate-500 dark:text-slate-400">Scheduled Dates</span>
              <span className="font-bold text-slate-800 dark:text-white">Nov 21 – 26, 2026</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-500 dark:text-slate-400">Trip Duration</span>
              <span className="font-bold text-slate-800 dark:text-white">6 Days Stops</span>
            </div>
          </div>
        </div>

        {/* Group 4: Administrative Actions (Sign Out) */}
        <button
          onClick={handleSignOut}
          disabled={signOutLoading}
          className="w-full glass-card hover:border-rose-500/25 p-4 flex items-center gap-3 text-rose-500 bg-rose-500/5 border-transparent hover:bg-rose-500/10 transition-all text-left shadow-sm"
        >
          <LogOut size={16} className="shrink-0" />
          <span className="text-xs font-bold">{signOutLoading ? 'Signing out...' : 'Sign Out of Session'}</span>
        </button>

        <p className="text-center text-[10px] text-slate-400 dark:text-slate-500 pt-2 font-medium">
          TaiSync v1.0.0 • Designed for modern iOS travel experience
        </p>
      </div>

      {/* Remove Member Modal */}
      <AnimatePresence>
        {removingMember && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: '-40%' }}
              animate={{ opacity: 1, scale: 1, y: '-50%' }}
              exit={{ opacity: 0, scale: 0.95, y: '-40%' }}
              className="fixed left-6 right-6 md:left-1/2 top-1/2 md:-translate-x-1/2 z-50 md:w-[400px] glass-panel border border-rose-500/20 rounded-3xl p-6 shadow-xl"
            >
              <div className="w-11 h-11 rounded-2xl bg-rose-500/10 flex items-center justify-center mx-auto mb-3">
                <UserMinus size={18} className="text-rose-500" />
              </div>
              <h3 className="text-base font-bold text-center mb-1 text-slate-800 dark:text-white">Remove Squad Member?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-normal">
                They will lose immediate access to all trip planning coordinates, expenses, and maps.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setRemovingMember(null)}
                  className="py-3 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => removeMember(removingMember)}
                  className="py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs shadow-lg shadow-rose-500/20 transition-all"
                >
                  Remove Member
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
