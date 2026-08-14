'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, FileSpreadsheet, MapPin, X } from 'lucide-react'
import { cn, formatTime } from '@/lib/utils'
import type { ItineraryImportRow, ParsedItineraryImport } from '@/lib/itinerary-import'

interface Props {
  parsed: ParsedItineraryImport
  initialDay: number
  existingCounts: Record<number, number>
  isImporting: boolean
  onClose: () => void
  onChangeSheet?: () => void
  onConfirm: (rows: ItineraryImportRow[], dayNumber: number, behavior: 'add' | 'replace') => void
}

const dayLabel = (day: number) => `Day ${day} · Nov ${20 + day}`

export default function ItineraryImportSheet({ parsed, initialDay, existingCounts, isImporting, onClose, onChangeSheet, onConfirm }: Props) {
  const [rows, setRows] = useState(parsed.rows)
  const [dayNumber, setDayNumber] = useState(initialDay)
  const [behavior, setBehavior] = useState<'add' | 'replace'>('add')
  const [replaceConfirmed, setReplaceConfirmed] = useState(false)
  const selected = useMemo(() => rows.filter((row) => row.included), [rows])
  const warningCount = rows.filter((row) => row.warnings.length > 0).length
  const existingCount = existingCounts[dayNumber] ?? 0
  const confirm = () => {
    if (!selected.length || (behavior === 'replace' && existingCount > 0 && !replaceConfirmed)) return
    onConfirm(selected, dayNumber, behavior)
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-end lg:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 lg:p-6">
      <section className="w-full lg:max-w-2xl max-h-[92dvh] overflow-hidden rounded-t-[2rem] lg:rounded-[2rem] border border-white/10 bg-slate-950/95 shadow-2xl shadow-black/50 flex flex-col">
        <header className="p-5 pb-4 border-b border-white/10 flex items-start gap-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center"><FileSpreadsheet size={21} /></div>
          <div className="min-w-0 flex-1"><p className="text-sm font-black text-white">Review itinerary</p><p className="text-xs text-slate-400 mt-1 truncate">{parsed.worksheetName} · {parsed.detectedDate ?? 'Choose a trip day'}</p></div>
          {onChangeSheet && <button onClick={onChangeSheet} disabled={isImporting} className="p-2 text-slate-400 hover:text-white" aria-label="Choose another sheet"><ArrowLeft size={18} /></button>}
          <button onClick={onClose} disabled={isImporting} className="p-2 text-slate-400 hover:text-white"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Summary value={String(parsed.rows.length)} label="activities found" />
            <Summary value={String(selected.length)} label="ready to import" tone="emerald" />
            <Summary value={String(warningCount)} label="need a glance" tone={warningCount ? 'amber' : undefined} />
          </div>
          <div className="glass-card bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-3">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Import into</label>
            <div className="grid grid-cols-3 gap-2">{[1, 2, 3, 4, 5, 6].map((day) => <button key={day} onClick={() => setDayNumber(day)} className={cn('rounded-xl px-2 py-2 text-xs font-bold border transition-colors', dayNumber === day ? 'bg-blue-500 border-blue-400 text-white' : 'border-white/10 text-slate-400 hover:bg-white/5')}>{dayLabel(day)}</button>)}</div>
            {existingCount > 0 && <div className="flex gap-2"><button onClick={() => setBehavior('add')} className={cn('flex-1 p-3 rounded-xl text-xs font-bold border', behavior === 'add' ? 'border-blue-400 bg-blue-500/15 text-blue-200' : 'border-white/10 text-slate-400')}>Add to existing</button><button onClick={() => setBehavior('replace')} className={cn('flex-1 p-3 rounded-xl text-xs font-bold border', behavior === 'replace' ? 'border-rose-400 bg-rose-500/15 text-rose-100' : 'border-white/10 text-slate-400')}>Replace this day</button></div>}
            {behavior === 'replace' && existingCount > 0 && <label className="flex items-center gap-2 text-xs text-rose-200"><input type="checkbox" checked={replaceConfirmed} onChange={(e) => setReplaceConfirmed(e.target.checked)} /> I understand the current {existingCount} activities will be replaced.</label>}
          </div>
          {parsed.dateWarning && <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-100 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" /><span>{parsed.dateWarning}</span></div>}
          <div className="space-y-2">{rows.map((row) => <button key={row.id} onClick={() => setRows((all) => all.map((item) => item.id === row.id ? { ...item, included: !item.included } : item))} className={cn('text-left w-full rounded-2xl border p-3.5 transition-all', row.included ? 'bg-white/5 border-white/10' : 'opacity-45 border-transparent bg-transparent')}>
            <div className="flex gap-3"><div className={cn('mt-0.5 w-5 h-5 shrink-0 rounded-full border flex items-center justify-center', row.included ? 'bg-emerald-400 border-emerald-400 text-slate-950' : 'border-slate-500')}>{row.included && <Check size={13} strokeWidth={3} />}</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-[11px] font-bold text-blue-200">{row.startTime ? formatTime(row.startTime) : 'Time needed'}{row.endTime && <> <span className="text-slate-500">→</span> {formatTime(row.endTime)}</>}{row.durationMinutes && <span className="text-slate-500">· {row.durationMinutes} min</span>}</div><p className="text-sm font-bold text-white mt-1">{row.title}</p>{row.locationName && <p className="text-xs text-slate-400 mt-1 flex gap-1.5"><MapPin size={12} className="shrink-0" />{row.locationName}</p>}<div className="mt-2 flex gap-2 items-center"><span className="text-[10px] font-bold rounded-full bg-white/10 px-2 py-1 text-slate-300 capitalize">{row.category.replace('_', ' ')}</span>{row.estimatedFareNtd !== null && <span className="text-[10px] text-emerald-300 font-bold">NT${row.estimatedFareNtd}</span>}</div>{row.warnings.length > 0 && <p className="mt-2 text-[11px] text-amber-200 flex gap-1.5"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{row.warnings.join(' · ')}</p>}</div></div>
          </button>)}</div>
        </div>
        <footer className="p-4 border-t border-white/10 flex gap-3"><button onClick={onClose} disabled={isImporting} className="px-4 py-3 rounded-xl text-xs font-bold text-slate-300">Cancel</button><button onClick={confirm} disabled={isImporting || !selected.length || (behavior === 'replace' && existingCount > 0 && !replaceConfirmed)} className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-sm font-black disabled:opacity-40">{isImporting ? 'Importing locally…' : `Import ${selected.length} activities`}</button></footer>
      </section>
    </div>
  )
}

function Summary({ value, label, tone }: { value: string; label: string; tone?: 'emerald' | 'amber' }) { return <div className="rounded-xl bg-white/5 border border-white/5 p-2.5"><p className={cn('text-lg font-black text-white', tone === 'emerald' && 'text-emerald-300', tone === 'amber' && 'text-amber-200')}>{value}</p><p className="text-[9px] uppercase tracking-wider font-bold text-slate-500 mt-0.5">{label}</p></div> }
