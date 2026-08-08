import { describe, expect, it } from 'vitest'
import { getRotationRound, selectNextMatch, type MatchmakingPlayer, type PlayerTier } from './matchmaking'

function player(
  id: string,
  queuePosition: number,
  overrides: Partial<MatchmakingPlayer<string>> = {},
): MatchmakingPlayer<string> {
  return {
    _id: id,
    tier: 'Intermediate',
    wins: 0,
    losses: 0,
    gamesPlayed: 0,
    queued: true,
    queuePosition,
    ...overrides,
  }
}

function participantIds(match: NonNullable<ReturnType<typeof selectNextMatch<string>>>) {
  return [...match.teamA, ...match.teamB]
}

describe('selectNextMatch', () => {
  it('uses the first queued players for the opening doubles lineup and separates the strongest tiers', () => {
    const tierByPlayer: Record<string, PlayerTier> = {
      p1: 'Novice',
      p2: 'Beginner',
      p3: 'Advanced',
      p4: 'Final Boss',
      p5: 'Final Boss',
      p6: 'Advanced',
    }
    const players = Object.entries(tierByPlayer).map(([id, tier], index) => player(id, index, { tier }))
    const match = selectNextMatch({ players, matches: [], format: 'doubles', gameLimit: null })!

    expect(new Set(participantIds(match))).toEqual(new Set(['p1', 'p2', 'p3', 'p4']))
    expect(match.teamA.includes('p4')).not.toBe(match.teamA.includes('p3'))
  })

  it('pairs singles winners before falling back to queue order', () => {
    const players = [
      player('winner-first', 0, { gamesPlayed: 1, wins: 1 }),
      player('loser-next', 1, { gamesPlayed: 1, losses: 1 }),
      player('winner-later', 2, { gamesPlayed: 1, wins: 1 }),
    ]
    const match = selectNextMatch({ players, matches: [], format: 'singles', gameLimit: null })!

    expect(participantIds(match)).toEqual(['winner-first', 'winner-later'])
  })

  it('uses every least-played player and keeps an uneven doubles roster within one game', () => {
    const players = [
      player('rested', 0),
      ...['a', 'b', 'c', 'd'].map((id, index) => player(id, index + 1, { gamesPlayed: 1, wins: index % 2 })),
    ]
    const match = selectNextMatch({ players, matches: [], format: 'doubles', gameLimit: null })!
    const selected = new Set(participantIds(match))
    const nextCounts = players.map((candidate) => candidate.gamesPlayed + (selected.has(candidate._id) ? 1 : 0))

    expect(selected.has('rested')).toBe(true)
    expect(Math.max(...nextCounts) - Math.min(...nextCounts)).toBe(1)
  })

  it('builds doubles teams with a winner and loser on each side', () => {
    const players = [
      player('winner-a', 0, { gamesPlayed: 1, wins: 1, tier: 'Advanced' }),
      player('winner-b', 1, { gamesPlayed: 1, wins: 1, tier: 'Advanced' }),
      player('winner-c', 2, { gamesPlayed: 1, wins: 1, tier: 'Beginner' }),
      player('loser-a', 3, { gamesPlayed: 1, losses: 1, tier: 'Advanced' }),
      player('loser-b', 4, { gamesPlayed: 1, losses: 1, tier: 'Beginner' }),
      player('loser-c', 5, { gamesPlayed: 1, losses: 1, tier: 'Novice' }),
    ]
    const match = selectNextMatch({ players, matches: [], format: 'doubles', gameLimit: null })!

    for (const team of [match.teamA, match.teamB]) {
      expect(team.some((id) => id.startsWith('winner'))).toBe(true)
      expect(team.some((id) => id.startsWith('loser'))).toBe(true)
    }
  })

  it('places the two highest tiers on opposing doubles teams', () => {
    const players = [
      player('boss', 0, { gamesPlayed: 1, tier: 'Final Boss' }),
      player('advanced', 1, { gamesPlayed: 1, tier: 'Advanced' }),
      player('beginner', 2, { gamesPlayed: 1, tier: 'Beginner' }),
      player('novice', 3, { gamesPlayed: 1, tier: 'Novice' }),
    ]
    const match = selectNextMatch({ players, matches: [], format: 'doubles', gameLimit: null })!

    expect(match.teamA.includes('boss')).not.toBe(match.teamA.includes('advanced'))
  })

  it('avoids a recent singles rematch before using queue position', () => {
    const players = [
      player('anchor', 0, { gamesPlayed: 2, wins: 1, losses: 1 }),
      player('recent', 1, { gamesPlayed: 2, wins: 1, losses: 1 }),
      player('fresh', 2, { gamesPlayed: 2, wins: 1, losses: 1 }),
    ]
    const match = selectNextMatch({
      players,
      matches: [{ teamA: ['anchor'], teamB: ['recent'] }],
      format: 'singles',
      gameLimit: null,
    })!

    expect(participantIds(match)).toEqual(['anchor', 'fresh'])
  })

  it('excludes unavailable players and reports the next personal round', () => {
    const players = [
      player('eligible-a', 0, { gamesPlayed: 2 }),
      player('eligible-b', 1, { gamesPlayed: 2 }),
      player('at-limit', 2, { gamesPlayed: 3 }),
      player('not-queued', 3, { gamesPlayed: 1, queued: false }),
      player('removed', 4, { removedAt: Date.now() }),
    ]

    expect(getRotationRound(players, 3)).toBe(3)
    expect(selectNextMatch({ players, matches: [], format: 'singles', gameLimit: 3 })).toEqual({
      teamA: ['eligible-a'],
      teamB: ['eligible-b'],
    })
    expect(selectNextMatch({ players: players.slice(2), matches: [], format: 'singles', gameLimit: 3 })).toBeNull()
  })

  it('keeps an opted-in player eligible beyond the session game limit', () => {
    const players = [
      player('override', 3, { gamesPlayed: 4, wins: 2, losses: 2, gameLimitOverride: true }),
      player('eligible', 2, { gamesPlayed: 2, wins: 1, losses: 1 }),
      player('capped', 0, { gamesPlayed: 3 }),
      player('sitting-out', 1, { gamesPlayed: 1, queued: false }),
    ]

    expect(getRotationRound(players, 3)).toBe(3)
    expect(new Set(participantIds(selectNextMatch({ players, matches: [], format: 'singles', gameLimit: 3 })!)))
      .toEqual(new Set(['eligible', 'override']))
  })
})
