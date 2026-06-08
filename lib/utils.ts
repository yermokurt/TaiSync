import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number, currency: 'NTD' | 'PHP' = 'NTD'): string {
  if (currency === 'NTD') {
    return `NT$${amount.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
  }
  return `₱${amount.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return ''
  const [hours, minutes] = timeStr.split(':')
  const h = parseInt(hours)
  const m = minutes ?? '00'
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${m} ${ampm}`
}

export function getDaysUntilTrip(): number {
  const tripStart = new Date('2026-11-21T00:00:00')
  const now = new Date()
  const diff = tripStart.getTime() - now.getTime()
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

export function getTripDayLabel(dayNumber: number): string {
  const dates = [
    'Nov 21, 2026',
    'Nov 22, 2026',
    'Nov 23, 2026',
    'Nov 24, 2026',
    'Nov 25, 2026',
    'Nov 26, 2026',
  ]
  return dates[dayNumber - 1] ?? `Day ${dayNumber}`
}

export function getCategoryLabel(category: string): string {
  const labels: Record<string, string> = {
    food: 'Food & Dining',
    attraction: 'Attraction',
    shopping: 'Shopping',
    night_market: 'Night Market',
    cafe: 'Café',
    hotel: 'Hotel',
    convenience_store: 'Convenience Store',
    other: 'Other',
  }
  return labels[category] ?? category
}

export function getCategoryColor(category: string): string {
  const colors: Record<string, string> = {
    food: 'bg-orange-100 text-orange-700',
    attraction: 'bg-teal-100 text-teal-700',
    shopping: 'bg-purple-100 text-purple-700',
    night_market: 'bg-yellow-100 text-yellow-800',
    cafe: 'bg-amber-100 text-amber-800',
    hotel: 'bg-blue-100 text-blue-700',
    convenience_store: 'bg-emerald-100 text-emerald-700',
    other: 'bg-gray-100 text-gray-600',
  }
  return colors[category] ?? 'bg-gray-100 text-gray-600'
}

export function getExpenseCategoryColor(category: string): string {
  const colors: Record<string, string> = {
    food: 'bg-orange-100 text-orange-700',
    transportation: 'bg-blue-100 text-blue-700',
    hotel: 'bg-indigo-100 text-indigo-700',
    shopping: 'bg-purple-100 text-purple-700',
    tickets: 'bg-teal-100 text-teal-700',
    miscellaneous: 'bg-gray-100 text-gray-600',
  }
  return colors[category] ?? 'bg-gray-100 text-gray-600'
}

export function getPackingCategoryColor(category: string): string {
  const colors: Record<string, string> = {
    documents: 'bg-blue-100 text-blue-700',
    electronics: 'bg-purple-100 text-purple-700',
    clothing: 'bg-teal-100 text-teal-700',
    medication: 'bg-rose-100 text-rose-700',
    toiletries: 'bg-amber-100 text-amber-700',
    miscellaneous: 'bg-gray-100 text-gray-600',
  }
  return colors[category] ?? 'bg-gray-100 text-gray-600'
}

export function truncate(str: string, length: number): string {
  return str.length > length ? str.slice(0, length) + '...' : str
}
