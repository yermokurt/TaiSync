'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function HomePage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/dashboard')
  }, [router])

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-primary-100 to-primary-50">
      <div className="flex flex-col items-center gap-4">
        <div className="w-20 h-20 rounded-3xl overflow-hidden shadow-lg">
          <img src="/TaiSync_Logo.png" alt="TaiSync" className="w-full h-full object-cover" />
        </div>
        <p className="text-primary-500 font-medium animate-pulse">Loading TaiSync...</p>
      </div>
    </div>
  )
}
