// ============================================================
// Debt Simplification Algorithm
// ============================================================
// Uses a greedy min-transactions approach:
// 1. Calculate net balance for each person
// 2. Use two-pointer on sorted positives/negatives to minimize txns

import type { MemberBalance, Debt, Profile } from '@/lib/types'

interface NetBalance {
  userId: string
  profile: Profile
  net: number // positive = is owed money, negative = owes money
}

export function simplifyDebts(balances: MemberBalance[]): Debt[] {
  const nets: NetBalance[] = balances.map((b) => ({
    userId: b.user_id,
    profile: b.profile,
    net: b.net_balance,
  }))

  const creditors = nets.filter((n) => n.net > 0.01).sort((a, b) => b.net - a.net)
  const debtors = nets.filter((n) => n.net < -0.01).sort((a, b) => a.net - b.net)

  const debts: Debt[] = []
  let i = 0
  let j = 0

  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i]
    const debtor = debtors[j]

    const amount = Math.min(creditor.net, -debtor.net)

    if (amount > 0.01) {
      debts.push({
        from_user_id: debtor.userId,
        to_user_id: creditor.userId,
        amount_ntd: Math.round(amount * 100) / 100,
        amount_php: 0, // Will be filled in with exchange rate
        from_profile: debtor.profile,
        to_profile: creditor.profile,
      })
    }

    creditor.net -= amount
    debtor.net += amount

    if (Math.abs(creditor.net) < 0.01) i++
    if (Math.abs(debtor.net) < 0.01) j++
  }

  return debts
}

export function calculateBalances(
  expenses: Array<{
    paid_by: string
    amount_ntd: number
    participants: Array<{ user_id: string; amount_ntd: number }>
  }>,
  members: Array<{ user_id: string; profile: Profile }>
): MemberBalance[] {
  const balanceMap: Map<string, { paid: number; owed: number }> = new Map()

  // Initialize all members
  for (const member of members) {
    balanceMap.set(member.user_id, { paid: 0, owed: 0 })
  }

  // Process each expense
  for (const expense of expenses) {
    // Add amount to payer
    const payer = balanceMap.get(expense.paid_by)
    if (payer) {
      payer.paid += expense.amount_ntd
    }

    // Add share to each participant
    for (const participant of expense.participants) {
      const p = balanceMap.get(participant.user_id)
      if (p) {
        p.owed += participant.amount_ntd
      }
    }
  }

  return members.map((member) => {
    const balance = balanceMap.get(member.user_id) ?? { paid: 0, owed: 0 }
    return {
      user_id: member.user_id,
      profile: member.profile,
      total_paid: balance.paid,
      total_owed: balance.owed,
      net_balance: balance.paid - balance.owed,
    }
  })
}
