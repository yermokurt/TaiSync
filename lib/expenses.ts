import type { Expense, MemberBalance, TripMember, Profile } from '@/lib/types'

/**
 * Calculates total group spending in raw NTD.
 */
export function calculateTotalSpending(expenses: Expense[]): number {
  return expenses.reduce((sum, e) => sum + Number(e.amount_ntd), 0)
}

/**
 * Calculates category breakdown totals in raw NTD.
 */
export function calculateCategorySpending(expenses: Expense[]): Record<string, number> {
  const breakdown: Record<string, number> = {
    food: 0,
    transportation: 0,
    hotel: 0,
    shopping: 0,
    tickets: 0,
    miscellaneous: 0,
  }

  expenses.forEach((e) => {
    if (e.category in breakdown) {
      breakdown[e.category] += Number(e.amount_ntd)
    } else {
      breakdown.miscellaneous += Number(e.amount_ntd)
    }
  })

  return breakdown
}

/**
 * Calculates net balance per member in raw NTD.
 * positive = owed money, negative = owes money.
 */
export function calculateMemberBalances(
  expenses: any[],
  members: any[]
): MemberBalance[] {
  const balanceMap: Map<string, { paid: number; owed: number }> = new Map()

  // Initialize all members
  for (const member of members) {
    balanceMap.set(member.user_id, { paid: 0, owed: 0 })
  }

  // Process each expense in NTD only
  for (const expense of expenses) {
    const payerId = expense.paid_by
    const payer = balanceMap.get(payerId)
    if (payer) {
      payer.paid += Number(expense.amount_ntd)
    }

    // Add share in NTD to each participant
    const participants = expense.participants ?? []
    for (const participant of participants) {
      const p = balanceMap.get(participant.user_id)
      if (p) {
        p.owed += Number(participant.amount_ntd)
      }
    }
  }

  return members.map((member) => {
    const balance = balanceMap.get(member.user_id) ?? { paid: 0, owed: 0 }
    return {
      user_id: member.user_id,
      profile: member.profile,
      total_paid: Math.round(balance.paid * 100) / 100,
      total_owed: Math.round(balance.owed * 100) / 100,
      net_balance: Math.round((balance.paid - balance.owed) * 100) / 100,
    }
  })
}
