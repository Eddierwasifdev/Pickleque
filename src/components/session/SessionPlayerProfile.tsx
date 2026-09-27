import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'
import { playerWinRate, type LeaderboardPlayer } from './sessionRanking'

type ProfileMatch = {
  _id: Id<'matches'>
  teamA: Id<'players'>[]
  teamB: Id<'players'>[]
  status: 'playing' | 'completed'
  winner: 'A' | 'B' | null
  scoreA: number | null
  scoreB: number | null
  completedAt: number | null
}

type SessionPlayerProfileProps = {
  player: LeaderboardPlayer
  players: LeaderboardPlayer[]
  matches: ProfileMatch[]
  onPlayerClick: (playerId: Id<'players'>) => void
}

export function SessionPlayerProfile({ player, players, matches, onPlayerClick }: SessionPlayerProfileProps) {
  const history = useMemo(() => matches.filter((match) => match.status === 'completed' && (match.teamA.includes(player._id) || match.teamB.includes(player._id))), [matches, player._id])
  const percentage = Math.round(playerWinRate(player) * 100)
  const playerById = (id: Id<'players'>) => players.find((candidate) => candidate._id === id)

  const participantNames = (ids: Id<'players'>[]) => ids.map((id) => {
    const participant = playerById(id)
    return participant
      ? <button type="button" key={id} onClick={() => onPlayerClick(id)}>{participant.name}</button>
      : <span key={id}>Former player</span>
  }).reduce<ReactNode[]>((items, item, index) => index === 0 ? [item] : [...items, ', ', item], [])

  return (
    <div className="session-player-profile">
      <div className="session-profile-head">
        <span className="session-profile-avatar">{player.initials}</span>
        <div><p className="eyebrow">Session profile</p><h2>{player.name}</h2><span>{player.tier}</span></div>
      </div>

      <dl className="session-profile-stats">
        <div><dt>Played</dt><dd>{player.wins + player.losses}</dd></div>
        <div><dt>Wins</dt><dd>{player.wins}</dd></div>
        <div><dt>Losses</dt><dd>{player.losses}</dd></div>
        <div><dt>Win rate</dt><dd>{percentage}%</dd></div>
      </dl>

      <section className="session-match-history" aria-labelledby="session-history-title">
        <div><p className="eyebrow">Match history</p><h3 id="session-history-title">Games played</h3></div>
        {history.length ? <ol>{history.map((match) => {
          const side = match.teamA.includes(player._id) ? 'A' : 'B'
          const teammates = (side === 'A' ? match.teamA : match.teamB).filter((id) => id !== player._id)
          const opponents = side === 'A' ? match.teamB : match.teamA
          const won = match.winner === side
          const ownScore = side === 'A' ? match.scoreA : match.scoreB
          const opponentScore = side === 'A' ? match.scoreB : match.scoreA
          return <li key={match._id}>
            <span className={won ? 'history-result win' : 'history-result loss'}>{won ? 'W' : 'L'}</span>
            <span className="history-matchup"><strong>{teammates.length ? <>With {participantNames(teammates)}</> : 'Singles'}</strong><small>vs {participantNames(opponents)}</small></span>
            <span className="history-score"><strong>{ownScore === null || opponentScore === null ? (won ? 'Won' : 'Lost') : `${ownScore}–${opponentScore}`}</strong><small>{match.completedAt ? new Date(match.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</small></span>
          </li>
        })}</ol> : <div className="empty-history"><p>No completed matches yet.</p></div>}
      </section>
    </div>
  )
}
