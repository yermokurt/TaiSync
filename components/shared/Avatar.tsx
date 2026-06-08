import { cn } from '@/lib/utils'
import type { Profile } from '@/lib/types'

const COLORS = [
  'bg-teal-500',
  'bg-indigo-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-emerald-500',
  'bg-violet-500',
]

interface AvatarProps {
  profile?: Profile | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  showStatus?: boolean
  className?: string
  index?: number
}

const sizeClasses = {
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-11 h-11 text-base',
  xl: 'w-16 h-16 text-xl',
}

export default function Avatar({
  profile,
  size = 'md',
  showStatus = false,
  className,
  index = 0,
}: AvatarProps) {
  const initials = profile?.full_name
    ? profile.full_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : profile?.email?.[0]?.toUpperCase() ?? '?'

  const colorClass = COLORS[index % COLORS.length]

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      {profile?.avatar_url ? (
        <img
          src={profile.avatar_url}
          alt={profile.full_name ?? 'Member'}
          className={cn(
            'rounded-full object-cover ring-2 ring-white',
            sizeClasses[size]
          )}
        />
      ) : (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-semibold text-white ring-2 ring-white',
            colorClass,
            sizeClasses[size]
          )}
        >
          {initials}
        </div>
      )}

      {showStatus && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-white',
            profile?.is_online ? 'status-online' : 'status-offline'
          )}
        />
      )}
    </div>
  )
}
