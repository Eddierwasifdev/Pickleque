import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion'
import { useEffect, useId, useRef, useState } from 'react'

type Tier = 'Novice' | 'Beginner' | 'Intermediate' | 'Advanced' | 'Final Boss'
type MenuView = 'actions' | 'edit' | 'tier' | 'delete'

type PlayerQueueMenuProps = {
  playerName: string
  tier: Tier
  wins: number
  losses: number
  availability: 'queued' | 'sitting-out'
  busy: boolean
  onEdit: (name: string, wins: number, losses: number) => Promise<boolean>
  onAvailabilityChange: (available: boolean) => Promise<boolean>
  onTierChange: (tier: Tier) => Promise<boolean>
  onDelete: () => Promise<boolean>
}

const tiers: Tier[] = ['Novice', 'Beginner', 'Intermediate', 'Advanced', 'Final Boss']
const morphTransition = { type: 'spring' as const, stiffness: 430, damping: 34 }
const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035, delayChildren: 0.06 } },
}
const itemVariants: Variants = {
  hidden: { opacity: 0, y: -5, filter: 'blur(2px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)' },
}

function DotsIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" /></svg>
}

function CheckIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
}

function BackIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
}

function recordValue(value: string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(10000, Math.max(0, Math.trunc(parsed))) : 0
}

function AvailabilityIcon({ available }: { available: boolean }) {
  return available
    ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 5 11 7-11 7Z" /></svg>
    : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>
}

export function PlayerQueueMenu({ playerName, tier, wins, losses, availability, busy, onEdit, onAvailabilityChange, onTierChange, onDelete }: PlayerQueueMenuProps) {
  const reduceMotion = useReducedMotion() ?? false
  const layoutId = `${useId()}-player-menu`
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<MenuView>('actions')
  const [editName, setEditName] = useState(playerName)
  const [editWins, setEditWins] = useState(wins)
  const [editLosses, setEditLosses] = useState(losses)
  const transition = reduceMotion ? { duration: 0 } : morphTransition

  const close = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus())
  }

  useEffect(() => {
    if (!open) return
    const focusFrame = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus())
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  const startEdit = () => {
    setEditName(playerName)
    setEditWins(wins)
    setEditLosses(losses)
    setView('edit')
  }

  const saveEdit = async () => {
    if (await onEdit(editName, editWins, editLosses)) close(true)
  }

  const chooseTier = async (nextTier: Tier) => {
    if (nextTier === tier) {
      close(true)
      return
    }
    if (await onTierChange(nextTier)) close(true)
  }

  const remove = async () => {
    if (await onDelete()) close()
  }

  const changeAvailability = async () => {
    if (await onAvailabilityChange(availability === 'sitting-out')) close(true)
  }

  return (
    <div className={`player-queue-menu ${open ? 'open' : ''}`} ref={rootRef}>
      <AnimatePresence initial={false} mode="popLayout">
        {!open ? (
          <motion.button
            key="trigger"
            layoutId={layoutId}
            ref={triggerRef}
            type="button"
            className="player-menu-trigger"
            aria-label={`Manage ${playerName}`}
            aria-haspopup="menu"
            aria-expanded="false"
            disabled={busy}
            onClick={() => { setView('actions'); setOpen(true) }}
            transition={transition}
          >
            <DotsIcon />
          </motion.button>
        ) : (
          <motion.div
            key="panel"
            layoutId={layoutId}
            ref={panelRef}
            className="player-menu-panel"
            role="menu"
            aria-label={`Manage ${playerName}`}
            transition={transition}
          >
            <div className="player-menu-head">
              {view === 'actions' ? (
                <button type="button" onClick={() => close(true)}>
                  <span><small>Player options</small><strong>{playerName}</strong></span>
                  <DotsIcon />
                </button>
              ) : (
                <button type="button" onClick={() => setView('actions')}>
                  <BackIcon />
                  <span><small>{playerName}</small><strong>{view === 'edit' ? 'Edit player' : view === 'tier' ? 'Change tier' : 'Delete player'}</strong></span>
                </button>
              )}
            </div>

            <div className="player-menu-divider" />
            <AnimatePresence mode="wait" initial={false}>
              {view === 'actions' && (
                <motion.div key="actions" className="player-menu-items" initial="hidden" animate="show" exit={{ opacity: 0 }} variants={reduceMotion ? undefined : listVariants}>
                  <motion.button variants={reduceMotion ? undefined : itemVariants} type="button" role="menuitem" disabled={busy} onClick={changeAvailability}>
                    <span className="player-menu-item-icon"><AvailabilityIcon available={availability === 'sitting-out'} /></span><span><strong>{availability === 'queued' ? 'Sit out' : 'Ready to play'}</strong><small>{availability === 'queued' ? 'Pause rotation' : 'Return to rotation'}</small></span>
                  </motion.button>
                  <motion.button variants={reduceMotion ? undefined : itemVariants} type="button" role="menuitem" disabled={busy} onClick={startEdit}>
                    <span className="player-menu-item-icon">✎</span><span><strong>Edit player</strong><small>Name and win-loss record</small></span><b>›</b>
                  </motion.button>
                  <motion.button variants={reduceMotion ? undefined : itemVariants} type="button" role="menuitem" onClick={() => setView('tier')}>
                    <span className="player-menu-item-icon">T</span><span><strong>Change tier</strong><small>Currently {tier}</small></span><b>›</b>
                  </motion.button>
                  <motion.button variants={reduceMotion ? undefined : itemVariants} type="button" role="menuitem" className="danger" onClick={() => setView('delete')}>
                    <span className="player-menu-item-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></svg></span><span><strong>Delete player</strong><small>Remove from this session</small></span>
                  </motion.button>
                </motion.div>
              )}

              {view === 'edit' && (
                <motion.div key="edit" className="player-menu-edit" initial={reduceMotion ? undefined : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <label>Player name<input value={editName} maxLength={80} onChange={(event) => setEditName(event.target.value)} /></label>
                  <div><label>Wins<input type="number" min="0" max="10000" value={editWins} onChange={(event) => setEditWins(recordValue(event.target.value))} /></label><label>Losses<input type="number" min="0" max="10000" value={editLosses} onChange={(event) => setEditLosses(recordValue(event.target.value))} /></label></div>
                  <footer><button type="button" onClick={() => setView('actions')} disabled={busy}>Cancel</button><button type="button" className="save-player" onClick={saveEdit} disabled={busy || !editName.trim()}>{busy ? 'Saving…' : 'Save'}</button></footer>
                </motion.div>
              )}

              {view === 'tier' && (
                <motion.div key="tiers" className="player-menu-items tier-items" initial="hidden" animate="show" exit={{ opacity: 0 }} variants={reduceMotion ? undefined : listVariants}>
                  {tiers.map((option) => <motion.button key={option} variants={reduceMotion ? undefined : itemVariants} type="button" role="menuitemradio" aria-checked={tier === option} disabled={busy} onClick={() => chooseTier(option)}><span>{option}</span>{tier === option && <CheckIcon />}</motion.button>)}
                </motion.div>
              )}

              {view === 'delete' && (
                <motion.div key="delete" className="player-menu-confirm" initial={reduceMotion ? undefined : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <p>Remove <strong>{playerName}</strong> from the queue and standings?</p>
                  <div><button type="button" onClick={() => setView('actions')} disabled={busy}>Cancel</button><button type="button" className="confirm-delete" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button></div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
