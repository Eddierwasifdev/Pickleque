import { useState } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'

type Tier = 'Novice' | 'Beginner' | 'Intermediate' | 'Advanced' | 'Final Boss'

type LineupPlayer = {
  _id: Id<'players'>
  name: string
  tier: Tier
}

type EditLineupModalProps = {
  courtNumber: number
  format: 'singles' | 'doubles'
  match: {
    teamA: Id<'players'>[]
    teamB: Id<'players'>[]
  }
  players: LineupPlayer[]
  busy: boolean
  onSubmit: (teamA: Id<'players'>[], teamB: Id<'players'>[]) => void
}

function SaveIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
}

export function EditLineupModal({ courtNumber, format, match, players, busy, onSubmit }: EditLineupModalProps) {
  const [teamA, setTeamA] = useState(match.teamA)
  const [teamB, setTeamB] = useState(match.teamB)
  const selectedIds = [...teamA, ...teamB]
  const complete = selectedIds.length === (format === 'doubles' ? 4 : 2)
  const unique = new Set(selectedIds).size === selectedIds.length

  const setSlot = (team: 'A' | 'B', index: number, value: string) => {
    const setter = team === 'A' ? setTeamA : setTeamB
    setter((current) => current.map((playerId, slot) => slot === index ? value as Id<'players'> : playerId))
  }

  const renderTeam = (team: 'A' | 'B', ids: Id<'players'>[]) => (
    <section className="lineup-team">
      <div className="lineup-team-heading"><span>{team}</span><strong>Team {team}</strong></div>
      {ids.map((playerId, index) => (
        <label key={`${team}-${index}`}>
          <span>Player {index + 1}</span>
          <select value={playerId} onChange={(event) => setSlot(team, index, event.target.value)}>
            {players.map((player) => (
              <option key={player._id} value={player._id} disabled={selectedIds.includes(player._id) && player._id !== playerId}>
                {player.name} · {player.tier}
              </option>
            ))}
          </select>
        </label>
      ))}
    </section>
  )

  return (
    <div className="edit-lineup-modal">
      <p className="eyebrow">Court {courtNumber}</p>
      <h2>Edit lineup</h2>
      <p id="edit-lineup-description" className="lineup-summary">{format === 'doubles' ? 'Doubles' : 'Singles'} · {selectedIds.length} players</p>
      <div className="lineup-teams">
        {renderTeam('A', teamA)}
        <span className="lineup-versus">VS</span>
        {renderTeam('B', teamB)}
      </div>
      <button className="button button-primary full-button" disabled={busy || !complete || !unique} onClick={() => onSubmit(teamA, teamB)}>
        {busy ? 'Saving…' : 'Save lineup'} {!busy && <SaveIcon />}
      </button>
    </div>
  )
}
