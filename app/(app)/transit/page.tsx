'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Train, Bus, ArrowRight, Search, Loader2, AlertTriangle, ExternalLink, Clock, CreditCard, Sparkles, Navigation, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

type TransitTab = 'mrt' | 'tra' | 'thsr' | 'bus'

const TABS: { id: TransitTab; label: string; emoji: string; icon: any }[] = [
  { id: 'mrt', label: 'MRT Metro', emoji: '🚇', icon: Train },
  { id: 'tra', label: 'TRA Railway', emoji: '🚂', icon: Train },
  { id: 'thsr', label: 'HSR Bullet', emoji: '🚄', icon: Train },
  { id: 'bus', label: 'City Bus', emoji: '🚌', icon: Bus },
]

const MRT_LINES = [
  { id: 'R', name: 'Red Line (Tamsui-Xinyi)', color: '#E3002C', stations: ['Tamsui', 'Taipei Main Station', 'Xinyi Anhe', 'Xiangshan'] },
  { id: 'G', name: 'Green Line (Songshan-Xindian)', color: '#008659', stations: ['Songshan', 'Zhongshan', 'Ximen', 'Xindian'] },
  { id: 'BL', name: 'Blue Line (Bannan)', color: '#0070BD', stations: ['Nangang', 'Taipei Main Station', 'Ximen', 'Dingpu'] },
  { id: 'O', name: 'Orange Line (Zhonghe-Xinlu)', color: '#F8B61C', stations: ['Nanshijiao', 'Dongmen', 'Minquan W. Rd.', 'Huilong'] },
  { id: 'Y', name: 'Yellow Line (Circular)', color: '#F9D000', stations: ['Dapinglin', 'Jingan', 'Banqiao', 'New Taipei Industrial Park'] },
]

const POPULAR_STATIONS = [
  'Taipei Main Station', 'Ximending', 'Xinyi Anhe', 'Daan Park',
  'Taipei 101', 'Shilin (Night Market)', 'Danshui', 'Airport MRT Terminal 1',
]

export default function TransitPage() {
  const [activeTab, setActiveTab] = useState<TransitTab>('mrt')
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null)
  const [isChecking, setIsChecking] = useState(false)

  useEffect(() => {
    const checkApi = async () => {
      setIsChecking(true)
      try {
        const res = await fetch('/api/transit?type=check&endpoint=/v2/Rail/Metro/Station/TRTC')
        const data = await res.json()
        setApiAvailable(!data.error || !data.error.includes('not configured'))
      } catch {
        setApiAvailable(false)
      }
      setIsChecking(false)
    }
    checkApi()
  }, [])

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] pb-32">
      {/* Page Header */}
      <div className="px-4 pt-5 pb-2">
        <h1 className="text-2xl font-black bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
          Taiwan Transit Hub
        </h1>
        <p className="text-xs text-slate-400 mt-1 font-semibold">Real-time route queries & local transit guides</p>
      </div>

      {/* API Status Banner */}
      {apiAvailable === false && (
        <div className="mx-4 mt-3 p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-3 shadow-md">
          <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-500">Taiwan TDX API Not Connected</p>
            <p className="text-[11px] text-amber-500/80 mt-1 leading-relaxed font-semibold">
              Add TDX_CLIENT_ID and TDX_CLIENT_SECRET to enable live transit data. The rest of TaiSync works fine without it.
            </p>
            <a href="https://tdx.transportdata.tw" target="_blank" rel="noopener noreferrer" className="text-xs text-amber-400 font-bold flex items-center gap-1 mt-2 hover:underline">
              Register at tdx.transportdata.tw <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="px-4 pt-4 pb-2">
        <div className="glass-card border-white/5 bg-slate-500/5 p-1 rounded-2xl flex gap-1 overflow-x-auto scrollbar-none select-none">
          {TABS.map(tab => {
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all duration-300',
                  isSelected 
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-md shadow-black/5' 
                    : 'text-slate-400 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                )}
              >
                <span>{tab.emoji}</span>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Content by tab */}
      <div className="px-4 mt-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'mrt' && <MRTTab available={apiAvailable === true} />}
            {activeTab === 'tra' && <TRATab available={apiAvailable === true} />}
            {activeTab === 'thsr' && <THSRTab available={apiAvailable === true} />}
            {activeTab === 'bus' && <BusTab available={apiAvailable === true} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

// ============================================================
// MRT Tab
// ============================================================
function MRTTab({ available }: { available: boolean }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  return (
    <div className="space-y-4">
      {/* Route planner */}
      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)] hover:border-blue-500/15 transition-all">
        <div className="flex items-center gap-2 mb-4 select-none">
          <Navigation size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Route Planner</p>
        </div>
        <div className="space-y-3">
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-blue-500 shrink-0" />
            <input value={from} onChange={e => setFrom(e.target.value)} placeholder="From station..." className="w-full input-base pl-9 py-2.5 text-xs" list="stations-from" />
            <datalist id="stations-from">
              {POPULAR_STATIONS.map(s => <option key={s} value={s} />)}
            </datalist>
          </div>
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <input value={to} onChange={e => setTo(e.target.value)} placeholder="To station..." className="w-full input-base pl-9 py-2.5 text-xs" list="stations-to" />
            <datalist id="stations-to">
              {POPULAR_STATIONS.map(s => <option key={s} value={s} />)}
            </datalist>
          </div>
          <button className={cn('w-full py-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all', available ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-lg shadow-blue-500/20' : 'bg-white/5 text-slate-400 cursor-not-allowed border border-white/5')}>
            <Search size={15} /> {available ? 'Search Route' : 'Connect TDX API to Search'}
          </button>
        </div>
      </div>

      {/* MRT Lines Reference */}
      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-4 select-none">
          <Train size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Taipei MRT Lines</p>
        </div>
        <div className="space-y-3">
          {MRT_LINES.map(line => (
            <div key={line.id} className="flex items-center gap-3.5 p-3 rounded-2xl bg-slate-500/5 border border-white/5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-black shrink-0 shadow-sm" style={{ background: line.color }}>
                {line.id}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-800 dark:text-white">{line.name}</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5 font-semibold">{line.stations.join(' ↔ ')}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* EasyCard Tips */}
      <div className="glass-card p-5 border border-white/5 bg-gradient-to-br from-blue-500/5 to-purple-500/5 relative overflow-hidden shadow-md">
        {/* Soft decorative glow */}
        <div className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-blue-500/10 blur-xl pointer-events-none" />
        <div className="flex items-center gap-2 mb-4 select-none">
          <Sparkles size={14} className="text-blue-400 animate-pulse" />
          <p className="text-xs font-black uppercase tracking-wider text-blue-400">Transit Assistant Tips</p>
        </div>
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 font-semibold leading-relaxed">
          {[
            'Purchase at Airport MRT terminals or any Taipei MRT station',
            'Top up at MRT machines (accepts cash ONLY)',
            'Works on MRT, buses, TRA train, and some convenience stores (7-Eleven, FamilyMart)',
            'Discount: Free transfers between MRT and buses within 1 hour using EasyCard',
            'Low balance alert at NT$30 — top up before traveling out of city centers',
          ].map((tip, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="text-blue-400 shrink-0 mt-0.5">•</span>
              <p>{tip}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ============================================================
// TRA Tab
// ============================================================
function TRATab({ available }: { available: boolean }) {
  return (
    <div className="space-y-4">
      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-1 select-none">
          <Train size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Taiwan Railways (TRA)</p>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-4 font-semibold">Conventional train system connecting major cities island-wide</p>
        {!available ? (
          <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 text-center">
            <p className="text-xs text-slate-400 font-semibold">Connect TDX API for live train schedules</p>
          </div>
        ) : (
          <div className="space-y-3">
            <input placeholder="From city / station..." className="input-base text-xs py-2.5" />
            <input placeholder="To city / station..." className="input-base text-xs py-2.5" />
            <input type="date" defaultValue={new Date('2026-11-21').toISOString().split('T')[0]} className="input-base text-xs py-2.5" />
            <button className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-xs shadow-lg shadow-blue-500/20">Search Trains</button>
          </div>
        )}
      </div>

      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-4 select-none">
          <Info size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Key Eastern Routes</p>
        </div>
        <div className="space-y-1">
          {[
            { from: 'Taipei', to: 'Hualien', time: '~2.5 hours', note: 'Eastern Coast scenic route' },
            { from: 'Taipei', to: 'Keelung', time: '~50 mins', note: 'Local commuter trains' },
            { from: 'Taipei', to: 'Jiufen (Ruifang)', time: '~40 mins', note: 'Transfer to gold town bus' },
          ].map((route, i) => (
            <div key={i} className="flex items-center gap-3.5 py-3 border-b border-white/5 last:border-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
                  <span>{route.from}</span>
                  <ArrowRight size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <span>{route.to}</span>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 font-semibold">{route.note}</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-blue-400 font-bold shrink-0">
                <Clock size={12} /> {route.time}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ============================================================
// THSR Tab
// ============================================================
function THSRTab({ available }: { available: boolean }) {
  return (
    <div className="space-y-4">
      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-1 select-none">
          <Train size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">High Speed Rail (THSR)</p>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-4 font-semibold">Connects Taipei and Kaohsiung in ~90 mins (Western Corridor)</p>
        {!available ? (
          <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 text-center">
            <p className="text-xs text-slate-400 font-semibold">Connect TDX API for bullet train schedules</p>
          </div>
        ) : (
          <div className="space-y-3">
            <input placeholder="From station..." className="input-base text-xs py-2.5" />
            <input placeholder="To station..." className="input-base text-xs py-2.5" />
            <input type="date" defaultValue={new Date('2026-11-21').toISOString().split('T')[0]} className="input-base text-xs py-2.5" />
            <button className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-xs shadow-lg shadow-blue-500/20">Search Trains</button>
          </div>
        )}
      </div>

      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-4 select-none">
          <Info size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">THSR Station Network</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          {['Nangang', 'Taipei', 'Banqiao', 'Taoyuan', 'Hsinchu', 'Miaoli', 'Taichung', 'Changhua', 'Yunlin', 'Chiayi', 'Tainan', 'Zuoying (Kaohsiung)'].map((station, i) => (
            <div key={i} className="flex items-center gap-2 py-2 border-b border-white/5 last:border-0">
              <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
              <span>{station} Station</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Bus Tab
// ============================================================
function BusTab({ available }: { available: boolean }) {
  return (
    <div className="space-y-4">
      <div className="glass-card p-5 border border-white/5 bg-[var(--card-bg)]">
        <div className="flex items-center gap-2 mb-1 select-none">
          <Bus size={14} className="text-blue-400" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">Taipei City Bus</p>
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-4 font-semibold">Extensive inner-city network covering all districts in Taipei</p>
        {!available ? (
          <div className="bg-slate-500/5 border border-white/5 rounded-2xl p-4 text-center">
            <p className="text-xs text-slate-400 font-semibold">Connect TDX API for real-time bus arrivals</p>
          </div>
        ) : (
          <div className="space-y-3">
            <input placeholder="Bus route number..." className="input-base text-xs py-2.5" />
            <button className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-xs shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2">
              <Search size={15} /> Search Route
            </button>
          </div>
        )}
      </div>

      <div className="glass-card p-5 border border-white/5 bg-gradient-to-br from-blue-500/5 to-purple-500/5 relative overflow-hidden shadow-md">
        {/* Decorative glow */}
        <div className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-purple-500/10 blur-xl pointer-events-none" />
        <div className="flex items-center gap-2 mb-4 select-none">
          <Sparkles size={14} className="text-blue-400 animate-pulse" />
          <p className="text-xs font-black uppercase tracking-wider text-blue-400">Bus Riding Guide</p>
        </div>
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 font-semibold leading-relaxed">
          {[
            'Pay with EasyCard — you must tap when boarding AND when alighting.',
            'Wave to the bus driver when they approach to request boarding.',
            'Press the red "Stop" button inside the bus early to signal alighting.',
            'Most drivers only speak Chinese — keep your Google Maps or destination name in Chinese ready to show.',
            'Commuter bus transfers: Tap EasyCard on bus, then tap on MRT within 1 hour for discount.',
          ].map((tip, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="text-blue-400 shrink-0 mt-0.5">•</span>
              <p>{tip}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
