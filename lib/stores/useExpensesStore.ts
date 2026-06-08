'use client'

import { create } from 'zustand'
import { createClient } from '@/lib/supabase/client'
import { useExchangeStore } from '@/lib/stores/useExchangeStore'
import { calculateTotalSpending, calculateCategorySpending, calculateMemberBalances } from '@/lib/expenses'
import { simplifyDebts } from '@/lib/settlement'
import type { Expense, ExpenseFormData, MemberBalance, Debt, Profile } from '@/lib/types'

interface ExpensesState {
  expenses: Expense[]
  balances: MemberBalance[]
  debts: Debt[]
  isLoading: boolean
  error: string | null
  fetchExpenses: (tripId: string) => Promise<void>
  addExpense: (tripId: string, userId: string, data: ExpenseFormData) => Promise<void>
  updateExpense: (id: string, data: Partial<ExpenseFormData>) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  subscribeToChanges: (tripId: string) => () => void
}

export const useExpensesStore = create<ExpensesState>((set, get) => ({
  expenses: [],
  balances: [],
  debts: [],
  isLoading: false,
  error: null,

  fetchExpenses: async (tripId) => {
    set({ isLoading: true })
    const supabase = createClient()

    // Retrieve fresh exchange rates from exchange store first
    await useExchangeStore.getState().fetchExchangeRate()
    const rate = useExchangeStore.getState().rate

    const [expensesResult, membersResult] = await Promise.all([
      supabase
        .from('expenses')
        .select(`
          *,
          paid_by_profile:profiles!expenses_paid_by_fkey(*),
          participants:expense_participants(*, profile:profiles(*))
        `)
        .eq('trip_id', tripId)
        .order('expense_date', { ascending: false }),

      supabase
        .from('trip_members')
        .select('user_id, profile:profiles!user_id!inner(*)')
        .eq('trip_id', tripId)
        .eq('profile.status', 'active'),
    ])

    if (expensesResult.error) {
      set({ error: expensesResult.error.message, isLoading: false })
      return
    }

    const expenses = expensesResult.data ?? []
    const members = (membersResult.data ?? []).map((m) => ({
      user_id: m.user_id,
      profile: m.profile as unknown as Profile,
    }))

    // 1. Calculate balances inside raw NTD space
    const balances = calculateMemberBalances(expenses, members)

    // 2. Resolve debts inside raw NTD space, then append calculated PHP at display runtime
    const debts = simplifyDebts(balances).map((d) => ({
      ...d,
      amount_php: Math.round(d.amount_ntd * rate * 100) / 100,
    }))

    set({ expenses, balances, debts, isLoading: false })
  },

  addExpense: async (tripId, userId, data) => {
    const supabase = createClient()

    // Insert NTD and PHP values to the database.
    const { data: expense, error } = await supabase
      .from('expenses')
      .insert({
        trip_id: tripId,
        title: data.title,
        amount_ntd: data.amount_ntd,
        amount_php: data.amount_php,
        exchange_rate: data.exchange_rate,
        category: data.category,
        split_type: data.split_type,
        paid_by: data.paid_by,
        notes: data.notes,
        expense_date: data.expense_date,
        added_by: userId,
      })
      .select('id')
      .single()

    if (error || !expense) return

    // Insert participants shares (NTD and PHP)
    if (data.participants.length > 0) {
      await supabase.from('expense_participants').insert(
        data.participants.map((p) => ({
          expense_id: expense.id,
          user_id: p.user_id,
          amount_ntd: p.amount_ntd,
          amount_php: p.amount_php,
        }))
      )
    }

    await get().fetchExpenses(tripId)
  },

  updateExpense: async (id, data) => {
    const supabase = createClient()
    
    // Maintain strict bounds on updates
    await supabase.from('expenses').update({
      title: data.title,
      amount_ntd: data.amount_ntd,
      amount_php: data.amount_php,
      exchange_rate: data.exchange_rate,
      category: data.category,
      split_type: data.split_type,
      paid_by: data.paid_by,
      notes: data.notes,
      expense_date: data.expense_date,
    }).eq('id', id)

    const tripId = get().expenses.find((e) => e.id === id)?.trip_id
    if (tripId) await get().fetchExpenses(tripId)
  },

  deleteExpense: async (id) => {
    const supabase = createClient()
    const tripId = get().expenses.find((e) => e.id === id)?.trip_id
    await supabase.from('expense_participants').delete().eq('expense_id', id)
    await supabase.from('expenses').delete().eq('id', id)
    if (tripId) await get().fetchExpenses(tripId)
  },

  subscribeToChanges: (tripId) => {
    const supabase = createClient()
    const channel = supabase
      .channel(`expenses-realtime-${tripId}-${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'expenses',
          filter: `trip_id=eq.${tripId}`,
        },
        () => {
          get().fetchExpenses(tripId)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  },
}))
