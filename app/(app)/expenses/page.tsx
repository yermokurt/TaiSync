'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, X, Wallet, Loader2, Trash2, TrendingUp, TrendingDown, Minus, ArrowRight, RefreshCw, BarChart3, PieChart as PieIcon, ListFilter, Users2, AlertCircle, ChevronDown, Check } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTheme } from 'next-themes'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts'
import { useExpensesStore } from '@/lib/stores/useExpensesStore'
import { useExchangeStore } from '@/lib/stores/useExchangeStore'
import { useUIStore } from '@/lib/stores/useUIStore'
import { useCurrencyPreference } from '@/lib/hooks/useCurrencyPreference'
import { useCurrencyConversion } from '@/lib/hooks/useCurrencyConversion'
import { createClient } from '@/lib/supabase/client'
import { cn, formatCurrency, getExpenseCategoryColor } from '@/lib/utils'
import { convertNtdToPhp, convertPhpToNtd, roundToTwoDecimals } from '@/lib/currency'
import Avatar from '@/components/shared/Avatar'
import type { Profile, TripMember, ExpenseCategory } from '@/lib/types'

const CATEGORIES: { value: ExpenseCategory; label: string; emoji: string; color: string }[] = [
  { value: 'food', label: 'Food & Drinks', emoji: '🍜', color: '#3B82F6' },
  { value: 'transportation', label: 'Transport', emoji: '🚌', color: '#06B6D4' },
  { value: 'hotel', label: 'Hotel', emoji: '🏨', color: '#8B5CF6' },
  { value: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#EC4899' },
  { value: 'tickets', label: 'Tickets', emoji: '🎟️', color: '#F59E0B' },
  { value: 'miscellaneous', label: 'Other', emoji: '💳', color: '#10B981' },
]

const expenseSchema = z.object({
  title: z.string().min(1, 'Title required'),
  amount_ntd: z.coerce.number().min(1, 'Amount must be > 0'),
  category: z.enum(['food', 'transportation', 'hotel', 'shopping', 'tickets', 'miscellaneous']),
  split_type: z.enum(['equal', 'custom']),
  paid_by: z.string().min(1, 'Please select who paid'),
  notes: z.string().optional(),
  expense_date: z.string(),
  participants: z.array(z.object({
    user_id: z.string(),
    amount_ntd: z.coerce.number().min(0),
    include: z.boolean(),
  })),
})
type ExpenseFormValues = z.infer<typeof expenseSchema>

type ViewTab = 'expenses' | 'balances' | 'settlements'

const EXPENSE_PRESETS = [
  { title: '🚇 EasyCard Preload', amount_ntd: 500, category: 'transportation' as const, notes: 'Initial card deposit and transport pre-load.' },
  { title: '🚄 HSR Bullet Train Pass', amount_ntd: 2200, category: 'tickets' as const, notes: 'Taipei to Kaohsiung/Taichung bullet train ticket.' },
  { title: '🥟 Din Tai Fung Group Dinner', amount_ntd: 1800, category: 'food' as const, notes: 'Famous Xiao Long Bao dumplings dinner.' },
  { title: '🧋 Bubble Tea Round', amount_ntd: 180, category: 'food' as const, notes: 'Brown sugar milk teas for the group.' }
]

export default function ExpensesPage() {
  const { expenses, balances, debts, isLoading, fetchExpenses, addExpense, deleteExpense, subscribeToChanges } = useExpensesStore()
  const { isOfflineMode, lastUpdated, fetchExchangeRate } = useExchangeStore()
  const isAddExpenseOpen = useUIStore(s => s.isAddExpenseOpen)
  const openAddExpense = useUIStore(s => s.openAddExpense)
  const closeAddExpense = useUIStore(s => s.closeAddExpense)
  const { currency, setCurrency } = useCurrencyPreference()
  const { convert, rate: exchangeRateVal } = useCurrencyConversion()
  const showInPHP = currency === 'PHP'

  const [tripId, setTripId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [members, setMembers] = useState<(TripMember & { profile: Profile })[]>([])
  const [inputCurrency, setInputCurrency] = useState<'NTD' | 'PHP'>('NTD')
  const [activeTab, setActiveTab] = useState<ViewTab>('expenses')
  const [deletingExpense, setDeletingExpense] = useState<string | null>(null)
  const [splitError, setSplitError] = useState<string | null>(null)
  const [filterCategory, setFilterCategory] = useState<ExpenseCategory | 'all'>('all')
  const [showFilterDropdown, setShowFilterDropdown] = useState(false)
  const filterDropdownRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)
  const { resolvedTheme } = useTheme()

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema) as any,
    defaultValues: {
      category: 'food',
      split_type: 'equal',
      expense_date: new Date().toISOString().split('T')[0],
      participants: [],
    },
  })

  const watchedSplitType = watch('split_type')
  const watchedAmountNtd = watch('amount_ntd')
  const watchedParticipants = watch('participants')

  useEffect(() => {
    setSplitError(null)
  }, [watchedAmountNtd, watchedSplitType, watchedParticipants])

  // Close filter dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setShowFilterDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Clear or reset form when modal is opened for a new item
  useEffect(() => {
    if (isAddExpenseOpen && members.length > 0) {
      reset({
        title: '',
        amount_ntd: 0,
        category: 'food',
        split_type: 'equal',
        expense_date: new Date().toISOString().split('T')[0],
        participants: members.map((m) => ({
          user_id: m.user_id,
          amount_ntd: 0,
          include: true,
        })),
      })
    }
  }, [isAddExpenseOpen, members])

  useEffect(() => {
    setMounted(true)
    let active = true
    let unsubscribe: (() => void) | null = null

    const init = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)
      const { data: member } = await supabase.from('trip_members').select('trip_id').eq('user_id', user.id).single()
      if (!active || !member) return
      setTripId(member.trip_id)

      const { data: membersData } = await supabase
        .from('trip_members')
        .select('*, profile:profiles!user_id!inner(*)')
        .eq('trip_id', member.trip_id)
        .eq('profile.status', 'active')
      if (!active) return
      setMembers((membersData ?? []) as any[])

      await Promise.all([fetchExpenses(member.trip_id), fetchExchangeRate()])

      if (!active) return
      unsubscribe = subscribeToChanges(member.trip_id)
    }
    init()

    return () => {
      active = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

  // When participants/members change or split type changes, recalculate
  useEffect(() => {
    if (members.length > 0 && (!watchedParticipants || watchedParticipants.length === 0)) {
      const includeAll = members.map((m) => ({
        user_id: m.user_id,
        amount_ntd: 0,
        include: true,
      }))
      setValue('participants', includeAll)
    }
  }, [members])

  useEffect(() => {
    if (watchedSplitType === 'equal' && watchedAmountNtd > 0 && watchedParticipants) {
      const included = watchedParticipants.filter(p => p.include)
      if (included.length === 0) return
      const share = Math.round((watchedAmountNtd / included.length) * 100) / 100
      const updated = watchedParticipants.map(p => ({
        ...p,
        amount_ntd: p.include ? share : 0,
      }))
      setValue('participants', updated)
    }
  }, [watchedSplitType, watchedAmountNtd, watchedParticipants])

  const filteredExpenses = useMemo(() => {
    if (filterCategory === 'all') return expenses
    return expenses.filter(e => e.category === filterCategory)
  }, [expenses, filterCategory])

  const totalNtd = useMemo(() => expenses.reduce((sum, e) => sum + e.amount_ntd, 0), [expenses])

  const displayAmount = (ntd: number) => {
    return formatCurrency(convert(ntd), currency)
  }

  const memberByUserId = (id: string) => members.find(m => m.user_id === id)

  // Chart data calculations
  const categoryChartData = useMemo(() => {
    const data: Record<string, number> = {}
    expenses.forEach(e => {
      data[e.category] = (data[e.category] || 0) + e.amount_ntd
    })
    return Object.keys(data).map(key => {
      const cat = CATEGORIES.find(c => c.value === key)
      return {
        name: cat?.label || key,
        value: data[key],
        color: cat?.color || '#cbd5e1',
        emoji: cat?.emoji || '💳'
      }
    })
  }, [expenses])

  const memberChartData = useMemo(() => {
    return balances.map(b => ({
      name: b.profile?.full_name?.split(' ')[0] || 'Member',
      paid: b.total_paid,
      owed: b.total_owed,
    }))
  }, [balances])

  const onSubmit = async (data: ExpenseFormValues) => {
    if (!tripId || !userId) return

    if (data.split_type === 'custom') {
      const sum = data.participants
        .filter(p => p.include)
        .reduce((s, p) => s + (p.amount_ntd || 0), 0)
      
      const tolerance = 0.05
      if (Math.abs(sum - data.amount_ntd) > tolerance) {
        setSplitError(`The sum of individual splits (${sum.toFixed(2)} ${inputCurrency}) must equal the total expense amount (${data.amount_ntd.toFixed(2)} ${inputCurrency}).`)
        return
      }
    }

    setSplitError(null)

    let finalAmountNtd = data.amount_ntd
    let finalAmountPhp = convertNtdToPhp(data.amount_ntd, exchangeRateVal)
    const rateToSave = exchangeRateVal

    if (inputCurrency === 'PHP') {
      finalAmountPhp = data.amount_ntd
      finalAmountNtd = convertPhpToNtd(finalAmountPhp, exchangeRateVal)
    } else {
      finalAmountNtd = data.amount_ntd
      finalAmountPhp = convertNtdToPhp(finalAmountNtd, exchangeRateVal)
    }

    const selectedParticipants = data.participants.filter(p => p.include)
    const participantShares = selectedParticipants.map(p => {
      let pAmountNtd = 0
      let pAmountPhp = 0

      if (data.split_type === 'equal') {
        pAmountNtd = roundToTwoDecimals(finalAmountNtd / selectedParticipants.length)
        pAmountPhp = roundToTwoDecimals(finalAmountPhp / selectedParticipants.length)
      } else {
        if (inputCurrency === 'PHP') {
          pAmountPhp = p.amount_ntd
          pAmountNtd = convertPhpToNtd(pAmountPhp, exchangeRateVal)
        } else {
          pAmountNtd = p.amount_ntd
          pAmountPhp = convertNtdToPhp(pAmountNtd, exchangeRateVal)
        }
      }

      return {
        user_id: p.user_id,
        amount_ntd: pAmountNtd,
        amount_php: pAmountPhp,
      }
    })

    await addExpense(tripId, userId, {
      title: data.title,
      amount_ntd: finalAmountNtd,
      amount_php: finalAmountPhp,
      exchange_rate: rateToSave,
      category: data.category,
      split_type: data.split_type,
      paid_by: data.paid_by,
      notes: data.notes,
      expense_date: data.expense_date,
      participants: participantShares,
    })
    reset()
    closeAddExpense()
    setInputCurrency('NTD')
  }

  const handleSelectPreset = (preset: typeof EXPENSE_PRESETS[0]) => {
    setInputCurrency('NTD')
    reset({
      title: preset.title,
      amount_ntd: preset.amount_ntd,
      category: preset.category,
      split_type: 'equal',
      paid_by: userId ?? '',
      notes: preset.notes,
      expense_date: new Date().toISOString().split('T')[0],
      participants: members.map((m) => ({
        user_id: m.user_id,
        amount_ntd: 0,
        include: true,
      })),
    })
    const included = members.length
    if (included > 0) {
      const share = Math.round((preset.amount_ntd / included) * 100) / 100
      const updated = members.map(m => ({
        user_id: m.user_id,
        amount_ntd: share,
        include: true,
      }))
      setValue('participants', updated)
    }
    openAddExpense()
  }


  const isDark = resolvedTheme === 'dark'
  const textFill = isDark ? '#94A3B8' : '#64748B'

  return (
    <div className="min-h-dvh pb-32 bg-[var(--bg-base)]">

      {/* ─── Immersive Hero Banner ─────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 pt-4 pb-2">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0a1628] via-[#0d1f3c] to-[#0a1628] border border-white/5 shadow-2xl p-5">
          {/* Background glows */}
          <div className="absolute top-0 right-0 w-56 h-56 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-40 h-40 rounded-full bg-cyan-500/5 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex justify-between items-start mb-5">
            <div>
              <p className="text-[10px] uppercase font-bold tracking-widest text-cyan-400/80 mb-1">Total Group Spending</p>
              <h1 className="text-4xl font-black text-white tracking-tight leading-none">
                {displayAmount(totalNtd)}
              </h1>
              <p className="text-xs text-white/40 mt-1.5 font-medium">
                {showInPHP
                  ? `Original: ${formatCurrency(totalNtd)}`
                  : `≈ ${formatCurrency(totalNtd * exchangeRateVal, 'PHP')}`
                }
              </p>
            </div>
            <button
              onClick={() => setCurrency(showInPHP ? 'NTD' : 'PHP')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/12 text-white/70 hover:text-white text-[10px] font-bold transition-all border border-white/10 select-none shrink-0"
            >
              <RefreshCw size={10} />
              {showInPHP ? 'NTD' : 'PHP'}
            </button>
          </div>

          {isOfflineMode && lastUpdated && (
            <div className="relative z-10 mb-4 flex items-center gap-1.5 text-[10px] text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-xl border border-amber-500/20 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              Cached rate · {new Date(lastUpdated).toLocaleDateString()}
            </div>
          )}

          {/* Stats row */}
          <div className="relative z-10 grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-white/8">
            <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
              <p className="text-[9px] font-bold text-white/40 uppercase tracking-wider">Per Person</p>
              <p className="text-sm font-extrabold text-white mt-1">
                {displayAmount(members.length > 0 ? totalNtd / members.length : 0)}
              </p>
            </div>
            <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
              <p className="text-[9px] font-bold text-white/40 uppercase tracking-wider">Daily Avg</p>
              <p className="text-sm font-extrabold text-white mt-1">
                {displayAmount(totalNtd / 6)}
              </p>
            </div>
            <div className="bg-white/5 rounded-2xl p-3 border border-white/5">
              <p className="text-[9px] font-bold text-white/40 uppercase tracking-wider">Expenses</p>
              <p className="text-sm font-extrabold text-white mt-1">{expenses.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Tab Navigation ────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 pb-3 select-none">
        <div className="flex gap-1 bg-[var(--glass-bg)] border border-[var(--glass-border)] p-1 rounded-xl shadow-sm">
          {(['expenses', 'balances', 'settlements'] as ViewTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'flex-1 py-1.5 rounded-lg text-xs font-bold capitalize transition-all duration-200',
                activeTab === tab
                  ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Main split-screen adaptive workspace */}
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Transaction list or balances list */}
          <div className={cn("space-y-4", activeTab === 'expenses' && filteredExpenses.length === 0 ? "lg:col-span-12" : "lg:col-span-7")}>
            
            {/* EXPENSES TAB CONTENT */}
            {activeTab === 'expenses' && (
              <>
                {/* Category Filter — compact button + dropdown */}
                <div className="relative mb-1" ref={filterDropdownRef}>
                  <button
                    onClick={() => setShowFilterDropdown(prev => !prev)}
                    className={cn(
                      'flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border select-none',
                      filterCategory !== 'all'
                        ? 'bg-blue-500 border-blue-500/50 text-white shadow-md shadow-blue-500/25'
                        : 'border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <ListFilter size={12} />
                    <span>
                      {filterCategory === 'all'
                        ? 'Filter'
                        : CATEGORIES.find(c => c.value === filterCategory)?.label ?? 'Filter'}
                    </span>
                    {filterCategory !== 'all' && (
                      <span className="text-[9px] bg-white/20 px-1.5 py-0.5 rounded-full font-black">
                        {expenses.filter(e => e.category === filterCategory).length}
                      </span>
                    )}
                    <ChevronDown size={10} className={cn('transition-transform', showFilterDropdown && 'rotate-180')} />
                  </button>

                  <AnimatePresence>
                    {showFilterDropdown && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -4 }}
                        transition={{ duration: 0.15 }}
                        className="absolute left-0 top-full mt-2 z-30 w-48 glass-card border border-[var(--glass-border)] bg-[var(--bg-base)] shadow-xl rounded-2xl overflow-hidden p-1"
                      >
                        {/* All option */}
                        <button
                          onClick={() => { setFilterCategory('all'); setShowFilterDropdown(false) }}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all',
                            filterCategory === 'all'
                              ? 'bg-blue-500/10 text-blue-400'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <span>🗂️</span>
                            <span>All categories</span>
                          </div>
                          {filterCategory === 'all' && <Check size={12} className="text-blue-400 shrink-0" />}
                        </button>

                        {/* Category options */}
                        {CATEGORIES.map(cat => (
                          <button
                            key={cat.value}
                            onClick={() => { setFilterCategory(cat.value); setShowFilterDropdown(false) }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all',
                              filterCategory === cat.value
                                ? 'bg-blue-500/10 text-blue-400'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <span>{cat.emoji}</span>
                              <span>{cat.label}</span>
                            </div>
                            {filterCategory === cat.value && <Check size={12} className="text-blue-400 shrink-0" />}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Expenses List */}
                {isLoading ? (
                  <div className="flex items-center justify-center py-20">
                    <Loader2 size={28} className="text-blue-500 animate-spin" />
                  </div>
                ) : filteredExpenses.length === 0 ? (
                  <div className="w-full flex justify-center py-12 select-none">
                    <div className="w-full max-w-2xl flex flex-col items-center">
                      <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-4">
                        <Wallet size={24} className="text-blue-400" />
                      </div>
                      <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 text-center">No expenses logged yet</h3>
                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 max-w-xs mx-auto leading-relaxed font-semibold text-center">
                        "Track every shared memory and expense." Add your food, transportation, and tickets bills here.
                      </p>

                      {/* Presets list */}
                      <div className="w-full mt-8 space-y-3">
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider select-none mb-1 text-left">Common Taiwan Trip Expenses</p>
                        {EXPENSE_PRESETS.map(preset => (
                          <div key={preset.title} className="p-3.5 rounded-2xl glass-card bg-slate-500/5 hover:bg-slate-500/10 border-transparent hover:border-blue-500/15 flex gap-3 items-center justify-between transition-all animate-fade-in text-left">
                            <div className="min-w-0 flex-1">
                              <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">{preset.title}</h4>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-1 leading-normal font-medium">{preset.notes}</p>
                            </div>
                            <button
                              onClick={() => handleSelectPreset(preset)}
                              className="px-2.5 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500 text-blue-500 dark:text-blue-400 hover:text-white text-[10px] font-extrabold shrink-0 transition-all active:scale-90 flex items-center gap-1"
                            >
                              <span>+{displayAmount(preset.amount_ntd)}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredExpenses.map((expense, idx) => {
                      const payer = memberByUserId(expense.paid_by)
                      const cat = CATEGORIES.find(c => c.value === expense.category)
                      return (
                        <motion.div
                          key={expense.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.03 }}
                          className="glass-card hover:border-blue-500/20 p-0 border-[var(--glass-border)] overflow-hidden group"
                          whileHover={{ y: -2 }}
                        >
                          {/* Colored left accent bar */}
                          <div className="flex">
                            <div className="w-1 shrink-0 rounded-l-[inherit]" style={{ background: cat?.color ?? '#64748b' }} />
                            <div className="flex-1 p-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1.5">
                                    <span className="text-base shrink-0">{cat?.emoji}</span>
                                    <h3 className="font-bold text-[var(--text-primary)] text-sm truncate">{expense.title}</h3>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--text-secondary)]">
                                    {payer?.profile && <Avatar profile={payer.profile} size="sm" />}
                                    <span className="font-semibold">{payer?.profile?.full_name?.split(' ')[0] ?? 'Someone'}</span>
                                    <span className="text-[var(--glass-border)]">·</span>
                                    <span>{new Date(expense.expense_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-[var(--glass-bg)] border border-[var(--glass-border)] uppercase tracking-wider font-bold">
                                      {expense.split_type}
                                    </span>
                                  </div>
                                  {expense.notes && (
                                    <p className="text-xs text-[var(--text-secondary)] mt-2 bg-[var(--glass-bg)] px-3 py-2 rounded-xl border border-[var(--glass-border)] italic leading-relaxed">
                                      {expense.notes}
                                    </p>
                                  )}
                                </div>
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  {showInPHP ? (
                                    <>
                                      <p className="text-sm font-extrabold text-[var(--text-primary)]">
                                        {formatCurrency(Math.round(expense.amount_ntd * exchangeRateVal * 100) / 100, 'PHP')}
                                      </p>
                                      <p className="text-[10px] text-[var(--text-secondary)] font-medium">
                                        ≈ {formatCurrency(expense.amount_ntd)}
                                      </p>
                                    </>
                                  ) : (
                                    <>
                                      <p className="text-sm font-extrabold text-[var(--text-primary)]">
                                        {formatCurrency(expense.amount_ntd)}
                                      </p>
                                      <p className="text-[10px] text-[var(--text-secondary)] font-medium">
                                        ≈ {formatCurrency(Math.round(expense.amount_ntd * exchangeRateVal * 100) / 100, 'PHP')}
                                      </p>
                                    </>
                                  )}
                                  <button
                                    onClick={() => setDeletingExpense(expense.id)}
                                    className="w-8 h-8 rounded-xl bg-[var(--glass-bg)] hover:bg-rose-500/15 border border-transparent hover:border-rose-500/20 flex items-center justify-center text-[var(--text-secondary)] hover:text-rose-400 transition-all opacity-0 group-hover:opacity-100"
                                    title="Delete expense"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                )}
              </>
            )}

            {/* BALANCES TAB CONTENT */}
            {activeTab === 'balances' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-1 mb-2">
                  <Users2 size={13} className="text-[var(--text-secondary)]" />
                  <p className="text-xs text-[var(--text-secondary)] font-semibold">Net balance per person (positive = owed money)</p>
                </div>
                {balances.map((balance, idx) => (
                  <div key={balance.user_id} className="glass-card p-4 border-[var(--glass-border)] flex items-center gap-3">
                    <Avatar profile={balance.profile} size="md" index={idx} />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[var(--text-primary)] text-sm">{balance.profile?.full_name?.split(' ')[0] ?? 'Member'}</p>
                      <div className="flex items-center gap-2 mt-1 text-xs text-[var(--text-secondary)]">
                        <span>Paid: <span className="font-bold text-[var(--text-primary)]">{displayAmount(balance.total_paid)}</span></span>
                        <span className="opacity-30">·</span>
                        <span>Owes: <span className="font-bold text-[var(--text-primary)]">{displayAmount(balance.total_owed)}</span></span>
                      </div>
                    </div>
                    <div className={cn(
                      'flex items-center gap-1 font-extrabold text-sm px-3 py-1.5 rounded-2xl border shrink-0',
                      balance.net_balance > 0.01
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
                        : balance.net_balance < -0.01
                          ? 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                          : 'bg-[var(--glass-bg)] border-[var(--glass-border)] text-[var(--text-secondary)]'
                    )}>
                      {balance.net_balance > 0.01 ? <TrendingUp size={13} /> : balance.net_balance < -0.01 ? <TrendingDown size={13} /> : <Minus size={13} />}
                      <span>{balance.net_balance > 0.01 ? '+' : ''}{displayAmount(Math.abs(balance.net_balance))}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* SETTLEMENTS TAB CONTENT */}
            {activeTab === 'settlements' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1 px-1">
                  <RefreshCw size={12} className="text-slate-400" />
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Simplified transactions (designed to clear all debts in minimal transfers)</p>
                </div>
                {debts.length === 0 ? (
                  <div className="glass-card p-12 text-center border-transparent relative overflow-hidden">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
                      <span className="text-2xl">🎉</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">All settled up!</h3>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 max-w-xs mx-auto leading-relaxed">
                      No debts exist between members. Everyone is perfectly square.
                    </p>
                  </div>
                ) : (
                  debts.map((debt, idx) => (
                    <div key={idx} className="glass-card p-4 border-white/5 dark:border-white/10">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <Avatar profile={debt.from_profile} size="sm" index={idx} />
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{debt.from_profile?.full_name?.split(' ')[0]}</span>
                        </div>
                        
                        <div className="flex flex-col items-center flex-1 max-w-[120px]">
                          <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider mb-0.5">pays</span>
                          <div className="flex items-center justify-center w-full relative">
                            <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-blue-500/30 to-transparent" />
                            <ArrowRight size={14} className="text-blue-400 absolute" />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{debt.to_profile?.full_name?.split(' ')[0]}</span>
                          <Avatar profile={debt.to_profile} size="sm" index={idx + 3} />
                        </div>
                      </div>
                      
                      <div className="text-center mt-3 pt-3 border-t border-slate-500/10">
                        <p className="text-lg font-black text-blue-500">{displayAmount(debt.amount_ntd)}</p>
                        {showInPHP && (
                          <p className="text-[10px] text-slate-400">
                            {formatCurrency(debt.amount_php, 'PHP')}
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Column: Recharts visual breakdown analytics */}
          {!(activeTab === 'expenses' && filteredExpenses.length === 0) && (
            <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-4">
            
            {/* Category breakdown pie graph */}
            {mounted && categoryChartData.length > 0 && (
              <div className="glass-card p-5 border-white/5 dark:border-white/10">
                <div className="flex items-center gap-2 mb-4">
                  <PieIcon size={16} className="text-purple-400" />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Category Breakdown</h3>
                </div>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {categoryChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          background: isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
                          borderRadius: '12px',
                          color: isDark ? '#fff' : '#000',
                          fontSize: '11px'
                        }}
                        formatter={(value: any) => [displayAmount(Number(value) || 0), 'Spent']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {categoryChartData.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-1.5 rounded-lg bg-slate-500/5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate">{item.emoji} {item.name}</span>
                      <span className="text-[10px] font-medium text-slate-400 ml-auto">{displayAmount(item.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Member contribution graph */}
            {mounted && memberChartData.length > 0 && (
              <div className="glass-card p-5 border-white/5 dark:border-white/10">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 size={16} className="text-cyan-400" />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Contribution Comparison</h3>
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={memberChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fill: textFill, fontSize: 10 }} />
                      <YAxis tick={{ fill: textFill, fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          background: isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
                          borderRadius: '12px',
                          color: isDark ? '#fff' : '#000',
                          fontSize: '11px'
                        }}
                        formatter={(value: any) => [displayAmount(Number(value) || 0), 'Total']}
                      />
                      <Bar dataKey="paid" name="Paid Out" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="owed" name="Owes Total" fill="#EC4899" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex gap-4 justify-center mt-2 text-[10px] font-bold">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-[#3B82F6] rounded" />
                    <span className="text-slate-500 dark:text-slate-400">Total Paid Out</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-[#EC4899] rounded" />
                    <span className="text-slate-500 dark:text-slate-400">Total Share Owed</span>
                  </div>
                </div>
              </div>
            )}
            
          </div>
          )}
        </div>
      </div>

      {/* Add Expense Form Bottom Sheet Modal */}
      <AnimatePresence>
        {isAddExpenseOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" 
              onClick={() => { closeAddExpense(); reset() }} 
            />
            <motion.div 
              initial={{ y: '100%' }} 
              animate={{ y: 0 }} 
              exit={{ y: '100%' }} 
              drag="y"
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0, bottom: 0.4 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 80) { closeAddExpense(); reset() }
              }}
              transition={{ type: 'spring', stiffness: 350, damping: 38 }} 
              className="bottom-sheet glass-panel"
            >
              {/* Drag handle — only this div activates the drag gesture */}
              <motion.div
                dragListener={true}
                className="bottom-sheet-handle cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  const parent = e.currentTarget.closest('[data-framer-component-type]') as HTMLElement | null
                  parent?.dispatchEvent(new PointerEvent('pointerdown', e.nativeEvent))
                }}
              />
              <div className="px-5 pb-8 max-h-[88dvh] overflow-y-auto">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-lg font-black text-slate-800 dark:text-white">Add Expense</h2>
                  <button 
                    onClick={() => { closeAddExpense(); reset() }} 
                    className="w-9 h-9 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
                
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Title *</label>
                    <input {...register('title')} placeholder="e.g. Shilin Night Market snacks" className="input-base" />
                    {errors.title && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.title.message}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Amount ({inputCurrency}) *</label>
                        <div className="flex bg-slate-500/10 rounded-lg p-0.5 border border-white/5 select-none shrink-0">
                          {(['NTD', 'PHP'] as const).map(curr => (
                            <button
                              key={curr}
                              type="button"
                              onClick={() => setInputCurrency(curr)}
                              className={cn(
                                'px-2 py-0.5 rounded-md text-[9px] font-bold transition-all',
                                inputCurrency === curr
                                  ? 'bg-blue-500 text-white shadow-sm'
                                  : 'text-slate-400 hover:text-slate-200'
                              )}
                            >
                              {curr}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input {...register('amount_ntd')} type="number" step="0.01" placeholder="0.00" className="input-base" />
                      {errors.amount_ntd && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.amount_ntd.message}</p>}
                      
                      {watchedAmountNtd > 0 && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 font-semibold">
                          {inputCurrency === 'PHP' ? (
                            <span>≈ {(watchedAmountNtd / exchangeRateVal).toFixed(2)} NTD</span>
                          ) : (
                            <span>≈ {(watchedAmountNtd * exchangeRateVal).toFixed(2)} PHP</span>
                          )}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Date</label>
                      <input {...register('expense_date')} type="date" className="input-base" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Category</label>
                      <select {...register('category')} className="input-base bg-slate-900/40">
                        {CATEGORIES.map(c => <option key={c.value} value={c.value} className="bg-slate-900">{c.emoji} {c.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Paid By *</label>
                      <select {...register('paid_by')} className="input-base bg-slate-900/40">
                        <option value="" className="bg-slate-900">Select Payer...</option>
                        {members.map(m => <option key={m.user_id} value={m.user_id} className="bg-slate-900">{m.profile?.full_name?.split(' ')[0] ?? 'Member'}</option>)}
                      </select>
                      {errors.paid_by && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.paid_by.message}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-2">Split Strategy</label>
                    <div className="flex gap-2">
                      {(['equal', 'custom'] as const).map(type => (
                        <button 
                          key={type} 
                          type="button" 
                          onClick={() => setValue('split_type', type)} 
                          className={cn(
                            'flex-1 py-3 rounded-2xl text-xs font-bold transition-all duration-200 border', 
                            watchedSplitType === type 
                              ? 'bg-blue-500 border-blue-500 text-white shadow-sm' 
                              : 'bg-slate-500/5 border-transparent text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {type === 'equal' ? '⚖️ Equal Split' : '✏️ Custom Split'}
                        </button>
                      ))}
                    </div>
                  </div>
                  
                  {/* Participant splitting details */}
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-2.5 flex items-center gap-1.5">
                      <Users2 size={12} className="text-slate-400" />
                      Split Between Members
                    </label>
                    <div className="space-y-2.5">
                      {watchedParticipants?.map((p, idx) => {
                        const member = members.find(m => m.user_id === p.user_id)
                        if (!member) return null
                        return (
                          <div key={p.user_id} className="flex items-center gap-3 p-3 rounded-2xl glass-card bg-slate-500/5 border-transparent">
                            <input 
                              type="checkbox" 
                              checked={p.include} 
                              onChange={(e) => {
                                const updated = [...watchedParticipants]
                                updated[idx] = { 
                                  ...updated[idx], 
                                  include: e.target.checked,
                                  amount_ntd: e.target.checked ? updated[idx].amount_ntd : 0
                                }
                                setValue('participants', updated)
                              }} 
                              className="w-5 h-5 rounded-lg border-slate-500/30 accent-blue-500 cursor-pointer" 
                            />
                            <Avatar profile={member.profile} size="sm" index={idx} />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex-1">{member.profile?.full_name?.split(' ')[0] ?? 'Member'}</span>
                            {watchedSplitType === 'custom' && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  disabled={!p.include}
                                  value={p.include ? (p.amount_ntd || '') : ''}
                                  onChange={(e) => {
                                    const updated = [...watchedParticipants]
                                    updated[idx] = { ...updated[idx], amount_ntd: parseFloat(e.target.value) || 0 }
                                    setValue('participants', updated)
                                  }}
                                  placeholder="0.00"
                                  className="w-24 text-right text-xs border border-slate-500/10 rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400 bg-slate-900/20 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
                                />
                                <span className="text-[10px] text-slate-400 font-bold">{inputCurrency}</span>
                              </div>
                            )}
                            {watchedSplitType === 'equal' && p.include && (
                              <span className="text-xs text-blue-400 font-extrabold">
                                {inputCurrency === 'PHP' ? (
                                  <span>{formatCurrency(p.amount_ntd, 'PHP')}</span>
                                ) : (
                                  <span>{formatCurrency(p.amount_ntd)}</span>
                                )}
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">Notes</label>
                    <input {...register('notes')} placeholder="Any note (e.g. taxi split details)..." className="input-base" />
                  </div>
                  {splitError && (
                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{splitError}</span>
                    </div>
                  )}
                  <button type="submit" className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:shadow-blue-500/35 transition-all cursor-pointer">
                    Add Expense
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingExpense && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: '-40%' }} 
              animate={{ opacity: 1, scale: 1, y: '-50%' }} 
              exit={{ opacity: 0, scale: 0.95, y: '-40%' }} 
              className="fixed left-6 right-6 md:left-1/2 top-1/2 md:-translate-x-1/2 z-50 md:w-[400px] glass-panel border border-rose-500/20 rounded-3xl p-6 shadow-xl"
            >
              <h3 className="text-lg font-bold text-slate-800 dark:text-white text-center mb-1">Delete Expense?</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center mb-6">This will adjust all shared member balances accordingly.</p>
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => setDeletingExpense(null)} 
                  className="py-3 rounded-2xl bg-slate-500/10 hover:bg-slate-500/20 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => { deleteExpense(deletingExpense); setDeletingExpense(null) }} 
                  className="py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs shadow-lg shadow-rose-500/20 transition-all"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
