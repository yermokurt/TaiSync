'use client'

import { useRef, useCallback, useState, useEffect } from 'react'
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SheetSnap = 'half' | 'full' | 'collapsed'

interface Props {
  isOpen: boolean
  onClose: () => void
  title?: string
  /** Show an X close button in the header */
  showClose?: boolean
  children: React.ReactNode
  /** Which snap point to start at on mobile. Defaults to 'half'. */
  initialSnap?: SheetSnap
  /** className applied to the content wrapper (below handle + header) */
  contentClassName?: string
}

// ── Snap positions (translateY in px from the bottom of the sheet's container)
// The sheet is position:fixed inset-x-0 bottom-0 with full height.
// We control which part is visible by translating downward.
const SNAP_PX: Record<SheetSnap, string> = {
  full:      '72px',               // Near the top, leaves topbar space
  half:      'calc(100dvh - 380px)', // Shows ~380px
  collapsed: 'calc(100dvh - 80px)', // Peeking — just the handle
}

export default function BottomSheetModal({
  isOpen,
  onClose,
  title,
  showClose = true,
  children,
  initialSnap = 'half',
  contentClassName,
}: Props) {
  const [snap, setSnap] = useState<SheetSnap>(initialSnap)

  // framer-motion MotionValue tracks the Y drag offset, initialized to 1000 (offscreen)
  const y = useMotionValue(1000)
  const skipNextSync = useRef(false)

  // ── Lock body scroll when open ──────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [isOpen])

  // ── Convert snap state ('half', 'full', 'collapsed') to numeric pixel Y ──
  const getSnapPixelY = useCallback((s: SheetSnap) => {
    const viewH = window.innerHeight
    if (s === 'full') return 72
    if (s === 'half') return viewH - 380
    return viewH - 80 // collapsed
  }, [])

  // ── Synchronize snap state to y animation ──────────────────────────────
  useEffect(() => {
    if (!isOpen) return
    if (skipNextSync.current) {
      skipNextSync.current = false
      return
    }
    if (isDragging.current) return
    const targetY = getSnapPixelY(snap)
    animate(y, targetY, { type: 'spring', stiffness: 320, damping: 34 })
  }, [snap, isOpen, getSnapPixelY, y])

  // ── Reset snap when opened ──────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      const targetY = getSnapPixelY(initialSnap)
      y.set(window.innerHeight) // Start at bottom of screen
      animate(y, targetY, { type: 'spring', stiffness: 320, damping: 34 })
      setSnap(initialSnap)
    }
  }, [isOpen, initialSnap, getSnapPixelY, y])

  // ── Drag tracking refs ─────────────────────────────────────────────────
  const dragStartClientY = useRef(0)
  const dragStartTranslateY = useRef(0)
  const isDragging = useRef(false)
  const sheetEl = useRef<HTMLDivElement>(null)

  const onDragHandlePointerDown = useCallback((e: React.PointerEvent) => {
    isDragging.current = true
    dragStartClientY.current = e.clientY
    dragStartTranslateY.current = y.get()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    e.preventDefault()
  }, [y])

  const onDragHandlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return
    const delta = e.clientY - dragStartClientY.current
    const rawY = dragStartTranslateY.current + delta
    const clamped = Math.max(72, Math.min(window.innerHeight - 60, rawY))
    y.set(clamped)
  }, [y])

  const onDragHandlePointerUp = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return
    isDragging.current = false

    const currentY = y.get()
    const viewH = window.innerHeight

    if (currentY > viewH * 0.85) {
      // Swipe down to close
      animate(y, viewH, { type: 'spring', stiffness: 300, damping: 30 }).then(() => {
        onClose()
      })
    } else {
      // Determine nearest snap point for logic/styling, but do NOT animate y (let it stay at currentY)
      let nextSnap: SheetSnap
      if (currentY < viewH * 0.3)      nextSnap = 'full'
      else if (currentY < viewH * 0.75) nextSnap = 'half'
      else                             nextSnap = 'collapsed'

      skipNextSync.current = true
      setSnap(nextSnap)
    }
  }, [onClose, y])

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* ── Backdrop ─────────────────────────────────────── */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* ── MOBILE bottom sheet ───────────────────────────── */}
          <motion.div
            key="sheet-mobile"
            ref={sheetEl}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            className={cn(
              // Fixed to bottom, full screen height, slides into view
              'lg:hidden fixed inset-x-0 bottom-0 z-[61]',
              'h-[100dvh] rounded-t-3xl',
              'bg-[var(--bg-base)] border-t border-[var(--glass-border)]',
              'shadow-[0_-8px_40px_rgba(0,0,0,0.25)]',
              'flex flex-col',
              'overflow-hidden',         // Clip rounded corners
            )}
            style={{ y: y }}
          >
            {/* ── Drag handle ────────────────────────────────── */}
            <div
              className="w-full pt-3 pb-2 flex flex-col items-center cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
              style={{ touchAction: 'none' }}
              onPointerDown={onDragHandlePointerDown}
              onPointerMove={onDragHandlePointerMove}
              onPointerUp={onDragHandlePointerUp}
              onPointerCancel={onDragHandlePointerUp}
            >
              <div className="w-10 h-1.5 rounded-full bg-slate-400/30" />
            </div>

            {/* ── Header ─────────────────────────────────────── */}
            {(title || showClose) && (
              <div className="flex items-center justify-between px-5 pb-4 shrink-0">
                {title && (
                  <h2 className="text-base font-black text-slate-800 dark:text-white">
                    {title}
                  </h2>
                )}
                {showClose && (
                  <button
                    onClick={onClose}
                    className="ml-auto w-8 h-8 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            )}

            {/* ── Scrollable content ──────────────────────────── */}
            <div
              className={cn('flex-1 overflow-y-auto overscroll-contain px-5 pb-8', contentClassName)}
              style={{ touchAction: 'pan-y' }}   // Allow scroll but not drag
            >
              {children}
            </div>
          </motion.div>

          {/* ── DESKTOP centered dialog ───────────────────────── */}
          <motion.div
            key="sheet-desktop"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            className={cn(
              'hidden lg:flex flex-col',
              'fixed left-1/2 top-1/2 z-[61]',
              '-translate-x-1/2 -translate-y-1/2',
              'w-[480px] max-w-[90vw] max-h-[80vh]',
              'rounded-3xl bg-[var(--bg-base)]',
              'border border-[var(--glass-border)] shadow-2xl',
              'overflow-hidden',
            )}
          >
            {/* Desktop header */}
            {(title || showClose) && (
              <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0 border-b border-[var(--glass-border)]">
                {title && (
                  <h2 className="text-base font-black text-slate-800 dark:text-white">
                    {title}
                  </h2>
                )}
                {showClose && (
                  <button
                    onClick={onClose}
                    className="ml-auto w-8 h-8 rounded-full bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center text-slate-400 transition-colors"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            )}

            {/* Desktop scrollable content */}
            <div className={cn('flex-1 overflow-y-auto px-6 py-5', contentClassName)}>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
