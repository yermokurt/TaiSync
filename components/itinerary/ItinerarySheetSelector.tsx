'use client'

import { useState } from 'react'
import { AlertTriangle, Check, FileSpreadsheet, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ItineraryWorkbook } from '@/lib/itinerary-import'

interface Props {
  workbook: ItineraryWorkbook
  initialSheetName?: string
  onCancel: () => void
  onContinue: (sheetName: string) => string | undefined
}

export default function ItinerarySheetSelector({ workbook, initialSheetName, onCancel, onContinue }: Props) {
  const [selectedSheetName, setSelectedSheetName] = useState(initialSheetName ?? workbook.sheets.find((sheet) => sheet.isItinerary)?.name ?? workbook.sheets[0]?.name ?? '')
  const [selectionError, setSelectionError] = useState<string | null>(null)

  const continueToPreview = () => setSelectionError(onContinue(selectedSheetName) ?? null)

  return <div className="fixed inset-0 z-[70] flex items-end lg:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 lg:p-6">
    <section className="w-full lg:max-w-xl max-h-[92dvh] overflow-hidden rounded-t-[2rem] lg:rounded-[2rem] border border-white/10 bg-slate-950/95 shadow-2xl shadow-black/50 flex flex-col">
      <header className="p-5 pb-4 border-b border-white/10 flex items-start gap-3">
        <div className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center"><FileSpreadsheet size={21} /></div>
        <div className="min-w-0 flex-1"><p className="text-sm font-black text-white">Select itinerary sheet</p><p className="text-xs text-slate-400 mt-1 truncate">{workbook.fileName}</p></div>
        <button onClick={onCancel} className="p-2 text-slate-400 hover:text-white" aria-label="Cancel import"><X size={18} /></button>
      </header>
      <div className="overflow-y-auto p-4 space-y-2">
        <p className="px-1 pb-1 text-xs text-slate-400">Choose one worksheet to review. Nothing is imported until you confirm the final step.</p>
        {workbook.sheets.map((sheet) => {
          const selected = selectedSheetName === sheet.name
          return <button key={sheet.name} onClick={() => { setSelectedSheetName(sheet.name); setSelectionError(null) }} className={cn('w-full text-left rounded-2xl border p-4 flex items-center gap-3 transition-all', selected ? 'border-emerald-400/70 bg-emerald-400/10 shadow-[0_0_24px_rgba(52,211,153,0.08)]' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]')}>
            <span className={cn('w-5 h-5 shrink-0 rounded-full border flex items-center justify-center', selected ? 'bg-emerald-400 border-emerald-400 text-slate-950' : 'border-slate-500')}>{selected && <Check size={13} strokeWidth={3} />}</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-white truncate">{sheet.name}</span><span className={cn('block text-xs mt-1', sheet.isItinerary ? 'text-emerald-200/80' : 'text-slate-500')}>{sheet.isItinerary ? `${sheet.activityCount} ${sheet.activityCount === 1 ? 'activity' : 'activities'} detected` : 'Not an itinerary sheet'}</span></span>
          </button>
        })}
        {selectionError && <div className="mt-3 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-100 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" /><span>{selectionError} Choose another sheet to continue.</span></div>}
      </div>
      <footer className="p-4 border-t border-white/10 flex gap-3"><button onClick={onCancel} className="px-4 py-3 rounded-xl text-xs font-bold text-slate-300">Cancel</button><button onClick={continueToPreview} disabled={!selectedSheetName} className="flex-1 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-sm font-black disabled:opacity-40">Continue</button></footer>
    </section>
  </div>
}
