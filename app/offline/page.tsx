'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { WifiOff, Home } from 'lucide-react'

export default function OfflinePage() {
  return (
    <div className="min-h-dvh bg-gradient-to-br from-primary-600 to-primary-800 flex flex-col items-center justify-center px-6 text-center">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-accent/20 blur-3xl" />
      </div>

      <div className="relative z-10">
        {/* Logo */}
        <div className="w-20 h-20 rounded-3xl overflow-hidden shadow-2xl mx-auto mb-6 ring-4 ring-white/20">
          <img src="/TaiSync_Logo.png" alt="TaiSync" className="w-full h-full object-cover" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-5">
            <WifiOff size={32} className="text-white" />
          </div>

          <h1 className="text-2xl font-bold text-white mb-2">You're Offline</h1>
          <p className="text-white/70 text-sm mb-2">
            No internet connection detected.
          </p>
          <p className="text-white/60 text-sm mb-8">
            Your cached data (places, itinerary, travel info) is still available.
          </p>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white text-primary-600 font-semibold text-sm shadow-lg"
          >
            <Home size={16} />
            Go to Dashboard
          </Link>
        </motion.div>

        <p className="text-white/30 text-xs mt-12">
          TaiSync stores key data offline for your convenience.
        </p>
      </div>
    </div>
  )
}
