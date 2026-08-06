import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type CenterMorphModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  ariaLabel: string
  ariaDescribedBy?: string
  children: ReactNode
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const foldedClip = 'inset(48% 48% 48% 48% round 26px)'
const openClip = 'inset(0% 0% 0% 0% round 26px)'

export function CenterMorphModal({ open, onOpenChange, ariaLabel, ariaDescribedBy, children }: CenterMorphModalProps) {
  const [mounted, setMounted] = useState(false)
  const [cachedChildren, setCachedChildren] = useState<ReactNode>(null)
  const reduceMotion = useReducedMotion() ?? false
  const layerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)

  useEffect(() => { setMounted(true) }, [])
  useEffect(() => { onOpenChangeRef.current = onOpenChange }, [onOpenChange])
  useEffect(() => { if (open && children) setCachedChildren(children) }, [children, open])

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusFrame = requestAnimationFrame(() => {
      const firstFocusable = Array.from(layerRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []).find((element) => element.tabIndex >= 0)
      ;(firstFocusable ?? panelRef.current)?.focus()
    })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onOpenChangeRef.current(false)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(layerRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []).filter((element) => element.tabIndex >= 0)
      if (!focusable.length) {
        event.preventDefault()
        panelRef.current?.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocusRef.current?.focus()
    }
  }, [open])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence onExitComplete={() => { if (!open) setCachedChildren(null) }}>
      {open && <div className="center-morph-layer" ref={layerRef}>
        <motion.button type="button" className="center-morph-backdrop" aria-label="Dismiss finish match dialog" tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0.1 : 0.28 }} onClick={() => onOpenChange(false)} />
        <div className="center-morph-scroll">
          <motion.div ref={panelRef} className="center-morph-panel" role="dialog" aria-modal="true" aria-label={ariaLabel} aria-describedby={ariaDescribedBy} tabIndex={-1} initial={reduceMotion ? { opacity: 0, clipPath: openClip } : { opacity: 1, clipPath: foldedClip }} animate={{ opacity: 1, clipPath: openClip }} exit={reduceMotion ? { opacity: 0, clipPath: openClip } : { opacity: 1, clipPath: foldedClip }} transition={reduceMotion ? { duration: 0.14 } : { duration: 0.43, ease: [0.2, 0, 0.2, 1] }}>
            {children ?? cachedChildren}
            <motion.button type="button" className="center-morph-close" aria-label="Close finish match dialog" onClick={() => onOpenChange(false)} initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.88 }} transition={{ delay: reduceMotion ? 0 : 0.16, duration: reduceMotion ? 0.12 : 0.2 }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </motion.button>
          </motion.div>
        </div>
      </div>}
    </AnimatePresence>,
    document.body,
  )
}
