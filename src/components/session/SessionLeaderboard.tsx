import { motion, useReducedMotion } from 'framer-motion'
import { useMemo } from 'react'
import type { Id } from '../../../convex/_generated/dataModel'
import firstPlaceMedal from '../../assets/medal.png'
import secondPlaceMedal from '../../assets/medal(1).png'
import thirdPlaceMedal from '../../assets/medal(2).png'
import { playerWinRate, rankSessionPlayers, type LeaderboardPlayer } from './sessionRanking'

type SessionLeaderboardProps = {
  players: LeaderboardPlayer[]
  final?: boolean
  onPlayerClick?: (playerId: Id<'players'>) => void
}

const medals = [firstPlaceMedal, secondPlaceMedal, thirdPlaceMedal]
const playerColors = ['mint', 'orange', 'aqua', 'pink', 'gold', 'violet']

function rankLabel(rank: number) {
  const lastTwoDigits = rank % 100
  const suffix = lastTwoDigits >= 11 && lastTwoDigits <= 13
    ? 'th'
    : rank % 10 === 1
      ? 'st'
      : rank % 10 === 2
        ? 'nd'
        : rank % 10 === 3
          ? 'rd'
          : 'th'
  return `${rank}${suffix} place`
}

export function SessionLeaderboard({ players, final = false, onPlayerClick }: SessionLeaderboardProps) {
  const reduceMotion = useReducedMotion() ?? false
  const rankedPlayers = useMemo(() => rankSessionPlayers(players), [players])

  return (
    <section className="leaderboard-section" aria-labelledby="leaderboard-title">
      <div className="leaderboard-heading">
        <div>
          <p className="eyebrow">{final ? 'Final standings' : 'Live standings'}</p>
          <h2 id="leaderboard-title">Leaderboard</h2>
          <p>{final ? 'The final results from this session.' : 'Rankings update automatically as matches finish.'}</p>
        </div>
      </div>

      <ol className="leaderboard-list" aria-label="Current session standings">
        {rankedPlayers.map((player, index) => {
          const rank = index + 1
          const percentage = Math.round(playerWinRate(player) * 100)
          return (
            <motion.li
              layout="position"
              key={player._id}
              className={rank <= 3 ? `leaderboard-row leaderboard-rank-${rank}` : 'leaderboard-row'}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
            >
              <div className="leaderboard-rank" role="img" aria-label={rankLabel(rank)}>
                {rank <= 3
                  ? <img src={medals[index]} alt="" aria-hidden="true" />
                  : <strong aria-hidden="true">{rank}</strong>}
              </div>

              <button type="button" className="leaderboard-player leaderboard-player-button" onClick={() => onPlayerClick?.(player._id)} disabled={!onPlayerClick} aria-label={onPlayerClick ? `View ${player.name}'s session profile` : undefined}>
                <span className={`player-seed ${playerColors[index % playerColors.length]}`}>{player.initials}</span>
                <span>
                  <strong>{player.name}</strong>
                  <small>{player.tier}</small>
                </span>
              </button>

              <dl className="leaderboard-stats">
                <div><dt>Played</dt><dd>{player.wins + player.losses}</dd></div>
                <div><dt>Wins</dt><dd>{player.wins}</dd></div>
                <div><dt>Losses</dt><dd>{player.losses}</dd></div>
                <div><dt>Win rate</dt><dd>{percentage}%</dd></div>
              </dl>
            </motion.li>
          )
        })}
      </ol>
    </section>
  )
}
