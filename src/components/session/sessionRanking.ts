import type { Id } from '../../../convex/_generated/dataModel'

export type LeaderboardPlayer = {
  _id: Id<'players'>
  name: string
  initials: string
  tier: string
  wins: number
  losses: number
  gamesPlayed: number
}

export function playerWinRate(player: LeaderboardPlayer) {
  const recordedGames = player.wins + player.losses
  return recordedGames === 0 ? 0 : player.wins / recordedGames
}

export function rankSessionPlayers(players: LeaderboardPlayer[]) {
  return [...players].sort((a, b) => {
    const byWins = b.wins - a.wins
    if (byWins !== 0) return byWins

    const byWinRate = playerWinRate(b) - playerWinRate(a)
    if (byWinRate !== 0) return byWinRate

    const byGamesPlayed = (b.wins + b.losses) - (a.wins + a.losses)
    if (byGamesPlayed !== 0) return byGamesPlayed

    const byName = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    if (byName !== 0) return byName

    return a._id.localeCompare(b._id)
  })
}
