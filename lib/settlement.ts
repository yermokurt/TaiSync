import type { MemberBalance, Debt, Profile } from '@/lib/types'

interface NetBalance {
  userId: string
  profile: Profile
  net: number // positive = is owed money, negative = owes money
}

/**
 * Greedily resolves net balances to find the minimum transaction transfers.
 * Returns transfers/debts in raw NTD only.
 */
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
        amount_php: 0, // Computed dynamically in presentation layers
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
