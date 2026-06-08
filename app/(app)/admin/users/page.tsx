'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Search, ShieldCheck, UserCheck, UserX, Loader2, Users, AlertCircle, ShieldAlert, FileText, ChevronRight, History, Plus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import Avatar from '@/components/shared/Avatar'
import { updateUserStatusAction, updateUserRoleAction, createMemberAction } from './actions'
import type { Profile, MemberRole, ProfileStatus, UserManagementAudit } from '@/lib/types'

type FilterType = 'all' | 'active' | 'pending' | 'deactivated' | 'admin'

interface ExtendedProfile extends Profile {
  trip_members?: { role: MemberRole }[]
}

export default function UserManagementPage() {
  const router = useRouter()
  const supabase = createClient()
  
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentUserRole, setCurrentUserRole] = useState<MemberRole | null>(null)
  
  const [profiles, setProfiles] = useState<ExtendedProfile[]>([])
  const [audits, setAudits] = useState<UserManagementAudit[]>([])
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<FilterType>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Add Member Modal State
  const [showAddMemberModal, setShowAddMemberModal] = useState(false)
  const [newMemberName, setNewMemberName] = useState('')
  const [newMemberEmail, setNewMemberEmail] = useState('')
  const [newMemberPassword, setNewMemberPassword] = useState('')
  const [newMemberRole, setNewMemberRole] = useState<MemberRole>('member')
  const [newMemberStatus, setNewMemberStatus] = useState<ProfileStatus>('active')
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Reason Modal State
  const [showReasonModal, setShowReasonModal] = useState<{
    userId: string
    actionType: 'status' | 'role'
    targetValue: ProfileStatus | MemberRole
    title: string
    confirmLabel: string
  } | null>(null)
  const [reasonInput, setReasonInput] = useState('')

  // Load profiles, roles, and audit trail
  const loadData = async (active = true) => {
    // 1. Get current authenticated user details
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }

    if (active) {
      setCurrentUserId(user.id)
    }

    // Check role from trip_members directly
    const { data: currentMember } = await supabase
      .from('trip_members')
      .select('role')
      .eq('user_id', user.id)
      .single()

    if (!currentMember || (currentMember.role !== 'owner' && currentMember.role !== 'admin')) {
      router.push('/dashboard')
      return
    }

    if (active) {
      setCurrentUserRole(currentMember.role as MemberRole)
    }

    // 2. Fetch all profiles + joined trip_members role (disambiguating user_id foreign key relation)
    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('*, trip_members!user_id(role)')
      .order('created_at', { ascending: false })

    // 3. Fetch user management audit trail + joined target/performer profiles
    const { data: auditsData } = await supabase
      .from('user_management_audit')
      .select(`
        *,
        target_profile:profiles!target_user_id(*),
        performer_profile:profiles!performed_by(*)
      `)
      .order('created_at', { ascending: false })
      .limit(20)

    if (profilesError) {
      if (active) setError(profilesError.message)
    } else if (active) {
      setProfiles((profilesData as ExtendedProfile[]) || [])
      setAudits((auditsData as UserManagementAudit[]) || [])
    }

    if (active) setIsLoading(false)
  }

  useEffect(() => {
    let active = true
    loadData(active)

    // Subscribe to both profiles and audit changes
    const profilesChannel = supabase
      .channel('admin-realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadData(active)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_management_audit' }, () => {
        loadData(active)
      })
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(profilesChannel)
    }
  }, [])

  // Create Member Dispatcher
  const handleCreateMember = async () => {
    setCreateLoading(true)
    setCreateError(null)

    const result = await createMemberAction(
      newMemberEmail,
      newMemberPassword || undefined,
      newMemberName,
      newMemberRole,
      newMemberStatus
    )

    if (!result.success) {
      setCreateError(result.error ?? 'Failed to create member.')
    } else {
      setShowAddMemberModal(false)
      setNewMemberName('')
      setNewMemberEmail('')
      setNewMemberPassword('')
      setNewMemberRole('member')
      setNewMemberStatus('active')
      await loadData(true)
    }
    setCreateLoading(false)
  }

  // Action Dispatcher
  const handleConfirmAction = async () => {
    if (!showReasonModal) return
    const { userId, actionType, targetValue } = showReasonModal
    
    setActionLoadingId(userId)
    setError(null)
    const reasonToSend = reasonInput.trim() || undefined
    setShowReasonModal(null)
    setReasonInput('')

    let result
    if (actionType === 'status') {
      result = await updateUserStatusAction(userId, targetValue as ProfileStatus, reasonToSend)
    } else {
      result = await updateUserRoleAction(userId, targetValue as MemberRole, reasonToSend)
    }

    if (!result.success) {
      setError(result.error ?? 'Failed to execute management command.')
    } else {
      await loadData(true)
    }
    setActionLoadingId(null)
  }

  // Filter & Search Logic
  const filteredProfiles = useMemo(() => {
    return profiles.filter(p => {
      const searchLower = search.toLowerCase()
      const matchesName = p.full_name?.toLowerCase().includes(searchLower) ?? false
      const matchesEmail = p.email.toLowerCase().includes(searchLower)
      const matchesSearch = matchesName || matchesEmail

      if (!matchesSearch) return false

      const role = p.trip_members?.[0]?.role
      if (activeFilter === 'all') return true
      if (activeFilter === 'active') return p.status === 'active'
      if (activeFilter === 'pending') return p.status === 'pending'
      if (activeFilter === 'deactivated') return p.status === 'deactivated'
      if (activeFilter === 'admin') return role === 'admin' || role === 'owner'
      return true
    })
  }, [profiles, search, activeFilter])

  // Count stats
  const stats = useMemo(() => {
    const total = profiles.length
    const activeCount = profiles.filter(p => p.status === 'active').length
    const pendingCount = profiles.filter(p => p.status === 'pending').length
    const deactivatedCount = profiles.filter(p => p.status === 'deactivated').length
    const adminCount = profiles.filter(p => {
      const r = p.trip_members?.[0]?.role
      return r === 'admin' || r === 'owner'
    }).length

    return { total, activeCount, pendingCount, deactivatedCount, adminCount }
  }, [profiles])

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-base)]">
        <Loader2 size={32} className="text-blue-500 animate-spin" />
      </div>
    )
  }

  const isOwner = currentUserRole === 'owner'

  return (
    <div className="min-h-dvh pb-32 bg-[var(--bg-base)]">
      {/* Header */}
      <div className="max-w-6xl mx-auto px-4 pt-6 pb-2">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <Link
              href="/settings"
              className="w-9 h-9 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <h1 className="text-xl font-black text-slate-800 dark:text-white leading-tight">User Control Center</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Role-Based Access Control & Operations Logs</p>
            </div>
          </div>
          <button
            onClick={() => setShowAddMemberModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0"
          >
            <Plus size={14} />
            <span>Add Member</span>
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6 select-none">
          <div className="glass-card p-4 border-[var(--glass-border)] bg-[var(--glass-bg)]">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Users</span>
            <span className="text-xl font-black text-slate-800 dark:text-white mt-1 block">{stats.total}</span>
          </div>
          <div className="glass-card p-4 border-[var(--glass-border)] bg-[var(--glass-bg)]">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Active Approved</span>
            <span className="text-xl font-black text-emerald-500 mt-1 block">{stats.activeCount}</span>
          </div>
          <div className={`glass-card p-4 border-[var(--glass-border)] transition-all ${stats.pendingCount > 0 ? 'bg-amber-500/10 border-amber-500/20' : 'bg-[var(--glass-bg)]'}`}>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Pending Approval</span>
            <span className={`text-xl font-black mt-1 block ${stats.pendingCount > 0 ? 'text-amber-500 animate-pulse' : 'text-slate-800 dark:text-white'}`}>
              {stats.pendingCount}
            </span>
          </div>
          <div className="glass-card p-4 border-[var(--glass-border)] bg-[var(--glass-bg)]">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Deactivated</span>
            <span className="text-xl font-black text-rose-500 mt-1 block">{stats.deactivatedCount}</span>
          </div>
          <div className="glass-card p-4 border-[var(--glass-border)] bg-[var(--glass-bg)]">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Managers (RBAC)</span>
            <span className="text-xl font-black text-indigo-400 mt-1 block">{stats.adminCount}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Main user list table (7 cols on desktop) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search users by name or email..."
                  className="w-full bg-white dark:bg-slate-900/50 rounded-xl pl-9 pr-4 py-2.5 text-xs border border-[var(--glass-border)] shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="flex overflow-x-auto gap-1 bg-slate-500/5 p-1 rounded-xl border border-[var(--glass-border)] select-none">
                {(['all', 'active', 'pending', 'deactivated', 'admin'] as FilterType[]).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveFilter(tab)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-[10px] font-bold capitalize transition-all shrink-0',
                      activeFilter === tab
                        ? 'bg-blue-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Alert */}
            {error && (
              <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                <AlertCircle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Travelers table cards */}
            <div className="space-y-3">
              {filteredProfiles.length === 0 ? (
                <div className="glass-card p-12 text-center border-[var(--glass-border)] bg-[var(--glass-bg)]">
                  <Users size={28} className="text-slate-300 mx-auto mb-3" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">No travelers match the filters</h3>
                </div>
              ) : (
                filteredProfiles.map((p, idx) => {
                  const targetRole = p.trip_members?.[0]?.role || 'member'
                  const isTargetOwner = targetRole === 'owner'
                  const isSelf = p.id === currentUserId

                  const joinedDate = new Date(p.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })

                  return (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.02 }}
                      className="glass-card p-4 border-[var(--glass-border)] bg-[var(--glass-bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Avatar profile={p} size="md" index={idx} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-[var(--text-primary)] text-xs truncate">
                              {p.full_name ?? 'TaiSync Traveler'}
                            </h3>
                            <span className={cn(
                              'text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border',
                              targetRole === 'owner' && 'bg-amber-500/10 text-amber-500 border-amber-500/15',
                              targetRole === 'admin' && 'bg-indigo-500/10 text-indigo-400 border-indigo-500/15',
                              targetRole === 'member' && 'bg-slate-500/10 text-slate-400 border-slate-500/15'
                            )}>
                              {targetRole}
                            </span>
                            <span className={cn(
                              'text-[9px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border',
                              p.status === 'active' && 'bg-emerald-500/10 text-emerald-500 border-emerald-500/15',
                              p.status === 'pending' && 'bg-amber-500/10 text-amber-500 border-amber-500/15',
                              p.status === 'deactivated' && 'bg-rose-500/10 text-rose-500 border-rose-500/15'
                            )}>
                              {p.status}
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--text-secondary)] font-medium truncate mt-0.5">{p.email}</p>
                          <p className="text-[9px] text-slate-400 mt-1 font-medium">
                            Joined {joinedDate}
                            {p.last_login_at && ` · Active ${new Date(p.last_login_at).toLocaleDateString()}`}
                          </p>
                        </div>
                      </div>

                      {/* Operations controls */}
                      {!isTargetOwner && !isSelf && (
                        <div className="flex flex-wrap gap-2 self-end sm:self-center">
                          {/* Approve/Activate/Deactivate status */}
                          {p.status === 'pending' && (
                            <button
                              onClick={() => setShowReasonModal({
                                userId: p.id,
                                actionType: 'status',
                                targetValue: 'active',
                                title: 'Approve User Registration',
                                confirmLabel: 'Approve and Activate'
                              })}
                              disabled={actionLoadingId === p.id}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[9px] flex items-center gap-1 transition-all"
                            >
                              {actionLoadingId === p.id ? <Loader2 size={10} className="animate-spin" /> : <UserCheck size={10} />}
                              Approve
                            </button>
                          )}
                          {p.status === 'active' && (
                            <button
                              onClick={() => setShowReasonModal({
                                userId: p.id,
                                actionType: 'status',
                                targetValue: 'deactivated',
                                title: `Deactivate User Account`,
                                confirmLabel: 'Deactivate Account'
                              })}
                              disabled={actionLoadingId === p.id}
                              className="px-3 py-1.5 rounded-lg bg-slate-500/5 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-400 font-bold text-[9px] flex items-center gap-1 transition-all"
                            >
                              {actionLoadingId === p.id ? <Loader2 size={10} className="animate-spin" /> : <UserX size={10} />}
                              Deactivate
                            </button>
                          )}
                          {p.status === 'deactivated' && (
                            <button
                              onClick={() => setShowReasonModal({
                                userId: p.id,
                                actionType: 'status',
                                targetValue: 'active',
                                title: 'Re-activate User Account',
                                confirmLabel: 'Activate Account'
                              })}
                              disabled={actionLoadingId === p.id}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[9px] flex items-center gap-1 transition-all"
                            >
                              {actionLoadingId === p.id ? <Loader2 size={10} className="animate-spin" /> : <UserCheck size={10} />}
                              Activate
                            </button>
                          )}

                          {/* Role promo/demotion (Strictly Owner Only) */}
                          {isOwner && p.status === 'active' && (
                            <>
                              {targetRole === 'member' ? (
                                <button
                                  onClick={() => setShowReasonModal({
                                    userId: p.id,
                                    actionType: 'role',
                                    targetValue: 'admin',
                                    title: 'Promote Member to Administrator',
                                    confirmLabel: 'Assign Admin Role'
                                  })}
                                  disabled={actionLoadingId === p.id}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-bold text-[9px] flex items-center gap-1 transition-all hover:bg-indigo-500 hover:text-white"
                                >
                                  Make Admin
                                </button>
                              ) : (
                                <button
                                  onClick={() => setShowReasonModal({
                                    userId: p.id,
                                    actionType: 'role',
                                    targetValue: 'member',
                                    title: 'Demote Administrator to Member',
                                    confirmLabel: 'Demote to Member'
                                  })}
                                  disabled={actionLoadingId === p.id}
                                  className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold text-[9px] flex items-center gap-1 transition-all hover:bg-rose-500 hover:text-white"
                                >
                                  Demote Admin
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )
                })
              )}
            </div>
          </div>

          {/* Sidebar visual Activity Log (4 cols on desktop) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="glass-card p-5 border-[var(--glass-border)] bg-[var(--glass-bg)] relative overflow-hidden">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                <History size={13} className="text-indigo-400" />
                <span>Audits & Activity Log</span>
              </h3>

              <div className="space-y-3.5 max-h-[550px] overflow-y-auto pr-1">
                {audits.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs font-semibold">
                    No management history found.
                  </div>
                ) : (
                  audits.map(audit => {
                    const performerName = audit.performer_profile?.full_name?.split(' ')[0] ?? 'Admin'
                    const targetName = audit.target_profile?.full_name?.split(' ')[0] ?? 'Traveler'
                    const auditDate = new Date(audit.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })

                    // Humanize actions
                    let actionText = ''
                    if (audit.action === 'approve_user') actionText = `approved user ${targetName}`
                    else if (audit.action === 'activate_user') actionText = `activated user ${targetName}`
                    else if (audit.action === 'deactivate_user') actionText = `deactivated user ${targetName}`
                    else if (audit.action === 'promote_admin') actionText = `promoted ${targetName} to Administrator`
                    else if (audit.action === 'demote_admin') actionText = `demoted Administrator ${targetName} to member`

                    return (
                      <div key={audit.id} className="p-3 rounded-xl bg-slate-500/5 border border-white/5 text-[10px] leading-relaxed">
                        <div className="flex justify-between items-start mb-1 font-semibold">
                          <span className="text-slate-400">{performerName}</span>
                          <span className="text-slate-500 text-[9px]">{auditDate}</span>
                        </div>
                        <p className="text-slate-300 font-medium">{actionText}</p>
                        {audit.reason && (
                          <p className="text-slate-400 dark:text-slate-500 mt-1 bg-slate-950/15 p-1.5 rounded-lg italic">
                            Reason: "{audit.reason}"
                          </p>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sleek Glassmorphic Reason Modal */}
      <AnimatePresence>
        {showReasonModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
              onClick={() => { setShowReasonModal(null); setReasonInput('') }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: '-40%' }}
              animate={{ opacity: 1, scale: 1, y: '-50%' }}
              exit={{ opacity: 0, scale: 0.95, y: '-40%' }}
              className="fixed left-6 right-6 md:left-1/2 top-1/2 md:-translate-x-1/2 z-50 md:w-[420px] glass-panel border border-white/10 rounded-3xl p-6 shadow-2xl"
            >
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center mb-4">
                <FileText size={16} className="text-indigo-400" />
              </div>
              
              <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-1">
                {showReasonModal.title}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal mb-4 font-semibold">
                Please enter a reason or notes for this user log entry (optional).
              </p>

              <div className="space-y-4">
                <input
                  value={reasonInput}
                  onChange={e => setReasonInput(e.target.value)}
                  placeholder="e.g. Flight registration confirmed, team onboarding..."
                  maxLength={150}
                  className="w-full bg-slate-900/20 rounded-xl px-3 py-2 text-xs border border-white/5 focus:outline-none focus:ring-1 focus:ring-indigo-400 text-slate-100 placeholder:text-slate-600"
                />

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => { setShowReasonModal(null); setReasonInput('') }}
                    className="py-2.5 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-bold text-[10px] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmAction}
                    className="py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-[10px] shadow-md hover:shadow-lg transition-all"
                  >
                    {showReasonModal.confirmLabel}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Sleek Glassmorphic Add Member Modal */}
      <AnimatePresence>
        {showAddMemberModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
              onClick={() => { setShowAddMemberModal(false); setCreateError(null) }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: '-40%' }}
              animate={{ opacity: 1, scale: 1, y: '-50%' }}
              exit={{ opacity: 0, scale: 0.95, y: '-40%' }}
              className="fixed left-6 right-6 md:left-1/2 top-1/2 md:-translate-x-1/2 z-50 md:w-[450px] glass-panel border border-white/10 rounded-3xl p-6 shadow-2xl bg-[#0b1329]"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">Add New Member</h3>
                <button onClick={() => { setShowAddMemberModal(false); setCreateError(null) }} className="text-slate-400 hover:text-white">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault()
                handleCreateMember()
              }} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Full Name</label>
                  <input
                    value={newMemberName}
                    onChange={e => setNewMemberName(e.target.value)}
                    placeholder="e.g. John Doe"
                    required
                    className="w-full bg-slate-900/20 rounded-xl px-3.5 py-2.5 text-xs border border-white/10 focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={newMemberEmail}
                    onChange={e => setNewMemberEmail(e.target.value)}
                    placeholder="e.g. john@example.com"
                    required
                    className="w-full bg-slate-900/20 rounded-xl px-3.5 py-2.5 text-xs border border-white/10 focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Temporary Password</label>
                  <input
                    type="text"
                    value={newMemberPassword}
                    onChange={e => setNewMemberPassword(e.target.value)}
                    placeholder="Defaults to Welcome123!"
                    className="w-full bg-slate-900/20 rounded-xl px-3.5 py-2.5 text-xs border border-white/10 focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Initial Role</label>
                    <select
                      value={newMemberRole}
                      onChange={e => setNewMemberRole(e.target.value as MemberRole)}
                      className="w-full bg-slate-900/20 rounded-xl px-3.5 py-2.5 text-xs border border-white/10 focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                    >
                      <option value="member">Squad Member</option>
                      {isOwner && <option value="admin">Administrator</option>}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Status</label>
                    <select
                      value={newMemberStatus}
                      onChange={e => setNewMemberStatus(e.target.value as ProfileStatus)}
                      className="w-full bg-slate-900/20 rounded-xl px-3.5 py-2.5 text-xs border border-white/10 focus:outline-none focus:ring-1 focus:ring-blue-400 text-slate-800 dark:text-slate-100"
                    >
                      <option value="active">Active / Approved</option>
                      <option value="pending">Pending Approval</option>
                      <option value="deactivated">Deactivated</option>
                    </select>
                  </div>
                </div>

                {createError && (
                  <div className="text-xs text-rose-500 font-semibold bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/20">
                    {createError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => { setShowAddMemberModal(false); setCreateError(null) }}
                    className="py-2.5 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-bold text-[10px] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createLoading}
                    className="py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-[10px] shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-1"
                  >
                    {createLoading ? <Loader2 size={12} className="animate-spin" /> : 'Create Account'}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
