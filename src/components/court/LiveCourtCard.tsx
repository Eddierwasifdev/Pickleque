import { motion, useReducedMotion } from 'framer-motion'
import type { Id } from '../../../convex/_generated/dataModel'

type Tier = 'Novice' | 'Beginner' | 'Intermediate' | 'Advanced' | 'Final Boss'

type CourtPlayer = {
  _id: Id<'players'>
  name: string
  initials: string
  tier: Tier
}

type CourtMatch = {
  _id: Id<'matches'>
  teamA: Id<'players'>[]
  teamB: Id<'players'>[]
}

type LiveCourtCardProps = {
  courtNumber: number
  match?: CourtMatch
  players: CourtPlayer[]
  onStart: () => void
  onEdit: () => void
  onFinish: () => void
  onRemove: () => void
  busy: boolean
  removing: boolean
  canRemove: boolean
}

const tiers: Tier[] = ['Novice', 'Beginner', 'Intermediate', 'Advanced', 'Final Boss']
const playerColors = ['mint', 'orange', 'aqua', 'pink', 'gold', 'violet']

const movementPaths = [
  { x: [0, 9, 3, -7, 0], y: [0, 5, -4, 3, 0], rotate: [0, 2, -1, -2, 0] },
  { x: [0, -8, -3, 7, 0], y: [0, -5, 3, -4, 0], rotate: [0, -2, 1, 2, 0] },
  { x: [0, 7, -4, -8, 0], y: [0, -4, -1, 5, 0], rotate: [0, 1, -2, 1, 0] },
  { x: [0, -7, 4, 8, 0], y: [0, 4, 1, -5, 0], rotate: [0, -1, 2, -1, 0] },
]

function CourtIcon({ name }: { name: 'arrow' | 'edit' | 'plus' | 'trash' }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'arrow' ? <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></> : name === 'edit' ? <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></> : name === 'trash' ? <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="m7 7 1 13h8l1-13" /></> : <><path d="M12 5v14" /><path d="M5 12h14" /></>}
    </svg>
  )
}

export function LiveCourtCard({ courtNumber, match, players, onStart, onEdit, onFinish, onRemove, busy, removing, canRemove }: LiveCourtCardProps) {
  const reduceMotion = useReducedMotion()
  const participants = match
    ? [...match.teamA, ...match.teamB]
        .map((id) => players.find((player) => player._id === id))
        .filter((player): player is CourtPlayer => Boolean(player))
    : []

  const teamName = (ids: Id<'players'>[]) => ids
    .map((id) => players.find((player) => player._id === id)?.name.split(' ')[0])
    .filter(Boolean)
    .join(' · ')

  return (
    <motion.article
      className={`live-court-card ${!match ? 'empty' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      layout
    >
      <div className="court-card-head">
        <div>
          <span className="court-number">COURT {courtNumber}</span>
        </div>
        <div className="court-card-actions">
          {match && <button className="edit-lineup-link" onClick={onEdit} aria-label={`Edit lineup on Court ${courtNumber}`} title="Edit lineup"><CourtIcon name="edit" /> <span>Edit lineup</span></button>}
          {match && <button className="finish-link" onClick={onFinish}>Finish match <CourtIcon name="arrow" /></button>}
          <button className="remove-court-button" onClick={onRemove} disabled={!canRemove || removing} aria-label={`Remove Court ${courtNumber}`} title={match ? 'Finish this match before removing the court' : canRemove ? `Remove Court ${courtNumber}` : 'A session needs at least one court'}><CourtIcon name="trash" /></button>
        </div>
      </div>

      {match ? <>
        <div className="court live-court live-court-trigger" role="button" tabIndex={0} onClick={onFinish} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onFinish() } }} aria-label={`Finish match on Court ${courtNumber}`} title="Finish this match">
          <div className="court-lines"><span className="net" /><span className="kitchen left" /><span className="kitchen right" /></div>
          <motion.span
            className="rally-ball"
            aria-hidden="true"
            animate={reduceMotion ? undefined : { x: [-22, 18, -12, 20, -22], y: [11, -10, 5, -7, 11], opacity: [0, 1, 1, 1, 0] }}
            transition={{ duration: 3.4, ease: 'easeInOut', repeat: Infinity }}
          />
          {participants.map((player, index) => {
            const position = participants.length === 2 ? [2, 4][index] : index + 1
            return (
              <motion.div
                key={player._id}
                className={`court-player animated-player ${playerColors[(courtNumber * 2 + index) % playerColors.length]} p${position}`}
                animate={reduceMotion ? undefined : movementPaths[index % movementPaths.length]}
                transition={{
                  duration: 4.2 + index * 0.35,
                  times: [0, 0.24, 0.5, 0.76, 1],
                  ease: 'easeInOut',
                  repeat: Infinity,
                  delay: index * 0.22,
                }}
              >
                <b>{player.initials}</b>
                <small>{tiers.indexOf(player.tier) + 1}</small>
              </motion.div>
            )
          })}
        </div>
        <div className="court-matchup"><span>{teamName(match.teamA)}</span><em>VS</em><span>{teamName(match.teamB)}</span></div>
      </> : (
        <div className="empty-court">
          <div className="empty-court-art"><span /><i /></div>
          <h3>Court is ready</h3>
          <p>Send the next players in the queue.</p>
          <button className="button button-light" disabled={busy} onClick={onStart}><CourtIcon name="plus" /> {busy ? 'Starting…' : 'Start next match'}</button>
        </div>
      )}
    </motion.article>
  )
}
