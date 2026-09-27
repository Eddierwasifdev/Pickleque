import { useMemo } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'
import { playerWinRate, rankSessionPlayers, type LeaderboardPlayer } from './sessionRanking'

const playerColors = ['mint', 'orange', 'aqua', 'pink', 'gold', 'violet']

type SessionWrappedProps = {
  session: {
    name: string
    courtCount: number
  }
  players: LeaderboardPlayer[]
  completedMatches: number
  onPlayerClick: (playerId: Id<'players'>) => void
}

export function SessionWrapped({ session, players, completedMatches, onPlayerClick }: SessionWrappedProps) {
  const champion = useMemo(() => rankSessionPlayers(players)[0], [players])
  const winRate = champion ? Math.round(playerWinRate(champion) * 100) : 0
  const championColor = champion ? playerColors[Math.max(0, players.findIndex((player) => player._id === champion._id)) % playerColors.length] : playerColors[0]
  const timesPlayed = useMemo(
    () => players.reduce((sum, player) => sum + player.wins + player.losses, 0),
    [players],
  )

  return (
    <section className="session-wrapped" aria-labelledby="wrapped-title">
      <div className="wrapped-intro">
        <p className="eyebrow">Session wrapped</p>
        <h2 id="wrapped-title">That’s a wrap!</h2>
        <p>{champion ? <><strong>{champion.name}</strong> finished at the top of {session.name}.</> : <>Final results for {session.name}.</>}</p>
      </div>

      {champion && <article className="champion-card">
        <div className="champion-copy">
          <span className="champion-label"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4" /></svg> Top player</span>
          <button type="button" className="champion-player" onClick={() => onPlayerClick(champion._id)} aria-label={`View ${champion.name}'s session profile`}>
            <span className={`champion-avatar player-seed ${championColor}`} aria-hidden="true">{champion.initials}</span>
            <span><small>#1 of {players.length}</small><strong>{champion.name}</strong><em>{champion.tier}</em></span>
          </button>
        </div>
        <dl className="champion-stats">
          <div><dt>Wins</dt><dd>{champion.wins}</dd></div>
          <div><dt>Losses</dt><dd>{champion.losses}</dd></div>
          <div><dt>Win rate</dt><dd>{winRate}%</dd></div>
        </dl>
      </article>}

      <div className="wrapped-stats">
        <h3 className="wrapped-stats-title">Session stats</h3>
        <dl className="wrapped-stats-grid" aria-label="Session stats">
          <div><dt>Times played</dt><dd>{timesPlayed}</dd></div>
          <div><dt>Matches</dt><dd>{completedMatches}</dd></div>
          <div><dt>Players</dt><dd>{players.length}</dd></div>
          <div><dt>Courts</dt><dd>{session.courtCount}</dd></div>
        </dl>
      </div>
    </section>
  )
}
