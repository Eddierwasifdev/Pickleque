/// <reference types="vite/client" />

import { convexTest, type TestConvex } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'

const modules = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'])

const ownerKey = 'test-host'
const tiers = ['Novice', 'Beginner', 'Intermediate', 'Advanced', 'Final Boss'] as const

async function createSession(
  t: TestConvex<typeof schema>,
  options: { players?: number; courts?: number; gameLimit?: number | null } = {},
) {
  const playerCount = options.players ?? 8
  return await t.mutation(api.queue.createSession, {
    name: 'Rotation test',
    format: 'doubles',
    courtCount: options.courts ?? 1,
    pointsToWin: 11,
    winBy: 2,
    scoreTracking: 'winner',
    gameLimit: options.gameLimit ?? null,
    ownerKey,
    players: Array.from({ length: playerCount }, (_, index) => ({
      name: `Player ${index + 1}`,
      tier: tiers[index % tiers.length],
      isMe: index === 0,
    })),
  })
}

describe('queue rotation mutations', () => {
  it('sits a player out without changing stats and removes them from the suggestion', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 6 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    const player = before.players[0]
    expect([...before.rotation.suggestedMatch!.teamA, ...before.rotation.suggestedMatch!.teamB]).toContain(player._id)

    await expect(t.mutation(api.queue.setPlayerAvailability, {
      playerId: player._id,
      ownerKey: 'wrong-host',
      available: false,
    })).rejects.toThrow('Only the host')
    await t.mutation(api.queue.setPlayerAvailability, { playerId: player._id, ownerKey, available: false })
    await t.mutation(api.queue.setPlayerAvailability, { playerId: player._id, ownerKey, available: false })

    const after = (await t.query(api.queue.getSession, { sessionId }))!
    const updated = after.players.find((candidate) => candidate._id === player._id)!
    expect(updated.queued).toBe(false)
    expect({ wins: updated.wins, losses: updated.losses, gamesPlayed: updated.gamesPlayed }).toEqual({
      wins: player.wins,
      losses: player.losses,
      gamesPlayed: player.gamesPlayed,
    })
    expect([...after.rotation.suggestedMatch!.teamA, ...after.rotation.suggestedMatch!.teamB]).not.toContain(player._id)
    expect(after.rotation.round).toBe(1)
  })

  it('edits a player name and record without moving their FIFO turn', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 6 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    const player = before.players[0]
    const upNextBefore = new Set([
      ...before.rotation.suggestedMatch!.teamA,
      ...before.rotation.suggestedMatch!.teamB,
    ])

    await expect(t.mutation(api.queue.updatePlayerRecord, {
      playerId: player._id,
      ownerKey: 'wrong-host',
      name: 'Edited Player',
      wins: 9,
      losses: 4,
    })).rejects.toThrow('Only the host')
    await t.mutation(api.queue.updatePlayerRecord, {
      playerId: player._id,
      ownerKey,
      name: 'Edited Player',
      wins: 9,
      losses: 4,
    })

    const after = (await t.query(api.queue.getSession, { sessionId }))!
    const updated = after.players.find((candidate) => candidate._id === player._id)!
    expect(updated).toMatchObject({
      name: 'Edited Player',
      initials: 'EP',
      wins: 9,
      losses: 4,
      gamesPlayed: player.gamesPlayed,
      queued: player.queued,
      queuePosition: player.queuePosition,
    })
    expect(new Set([
      ...after.rotation.suggestedMatch!.teamA,
      ...after.rotation.suggestedMatch!.teamB,
    ])).toEqual(upNextBefore)
  })

  it('returns a rested player at the back of the FIFO queue', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 6 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    const returningPlayer = before.players[0]
    await t.run(async (ctx) => {
      for (const player of before.players) {
        await ctx.db.patch(player._id, {
          gamesPlayed: player._id === returningPlayer._id ? 0 : 1,
          queued: player._id !== returningPlayer._id,
        })
      }
    })
    const previousLastPosition = Math.max(...before.players.map((player) => player.queuePosition))

    await t.mutation(api.queue.setPlayerAvailability, { playerId: returningPlayer._id, ownerKey, available: true })
    await t.mutation(api.queue.setPlayerAvailability, { playerId: returningPlayer._id, ownerKey, available: true })
    const after = (await t.query(api.queue.getSession, { sessionId }))!
    const updated = after.players.find((player) => player._id === returningPlayer._id)!

    expect(updated.queued).toBe(true)
    expect(updated.queuePosition).toBeGreaterThan(previousLastPosition)
    expect([...after.rotation.suggestedMatch!.teamA, ...after.rotation.suggestedMatch!.teamB]).not.toContain(returningPlayer._id)
  })

  it('keeps players within one game over six uneven doubles rotations', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 5 })

    for (let game = 0; game < 6; game += 1) {
      const matchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
      await t.mutation(api.queue.completeMatch, {
        matchId,
        ownerKey,
        winner: game % 2 === 0 ? 'A' : 'B',
        scoreA: null,
        scoreB: null,
      })
      const data = await t.query(api.queue.getSession, { sessionId })
      expect(data).not.toBeNull()
      const counts = data!.players.map((player) => player.gamesPlayed)
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
      if (game >= 1) expect(Math.min(...counts)).toBeGreaterThanOrEqual(1)
    }
  })

  it('assigns different players when two courts start from the same queue', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 8, courts: 2 })
    const firstMatchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
    const secondMatchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 2 })
    const data = await t.query(api.queue.getSession, { sessionId })
    const first = data!.matches.find((match) => match._id === firstMatchId)!
    const second = data!.matches.find((match) => match._id === secondMatchId)!

    expect(new Set([...first.teamA, ...first.teamB, ...second.teamA, ...second.teamB]).size).toBe(8)
  })

  it('rebuilds a lineup, appends replaced players, and leaves statistics unchanged', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 6 })
    const matchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    const match = before.matches.find((candidate) => candidate._id === matchId)!
    const waiting = before.players.filter((player) => player.queued)
    const lastWaitingPosition = Math.max(...waiting.map((player) => player.queuePosition))
    const retained = match.teamA[0]
    const newTeamA = [retained, waiting[0]._id]
    const newTeamB = [match.teamB[0], waiting[1]._id]

    await expect(t.mutation(api.queue.editMatchLineup, {
      matchId,
      ownerKey: 'wrong-host',
      teamA: newTeamA,
      teamB: newTeamB,
    })).rejects.toThrow('Only the host')
    await expect(t.mutation(api.queue.editMatchLineup, {
      matchId,
      ownerKey,
      teamA: [retained, retained],
      teamB: newTeamB,
    })).rejects.toThrow('different player')

    await t.mutation(api.queue.editMatchLineup, { matchId, ownerKey, teamA: newTeamA, teamB: newTeamB })
    const after = (await t.query(api.queue.getSession, { sessionId }))!
    const updatedMatch = after.matches.find((candidate) => candidate._id === matchId)!
    const selected = new Set([...newTeamA, ...newTeamB])
    const replaced = before.players.filter((player) =>
      [...match.teamA, ...match.teamB].includes(player._id) && !selected.has(player._id))

    expect(updatedMatch.teamA).toEqual(newTeamA)
    expect(updatedMatch.teamB).toEqual(newTeamB)
    for (const player of after.players) {
      const original = before.players.find((candidate) => candidate._id === player._id)!
      expect({ wins: player.wins, losses: player.losses, gamesPlayed: player.gamesPlayed }).toEqual({
        wins: original.wins,
        losses: original.losses,
        gamesPlayed: original.gamesPlayed,
      })
      if (selected.has(player._id)) expect(player.queued).toBe(false)
    }
    expect(replaced.every((player) => after.players.find((candidate) => candidate._id === player._id)?.queued)).toBe(true)
    expect(replaced.every((player) => {
      const replacementPosition = after.players.find((candidate) => candidate._id === player._id)!.queuePosition
      return replacementPosition > lastWaitingPosition
    })).toBe(true)
  })

  it('rejects players already active on another court', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 8, courts: 2 })
    const firstMatchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
    const secondMatchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 2 })
    const data = (await t.query(api.queue.getSession, { sessionId }))!
    const first = data.matches.find((match) => match._id === firstMatchId)!
    const second = data.matches.find((match) => match._id === secondMatchId)!

    await expect(t.mutation(api.queue.editMatchLineup, {
      matchId: firstMatchId,
      ownerKey,
      teamA: [first.teamA[0], second.teamA[0]],
      teamB: first.teamB,
    })).rejects.toThrow('another court')
    await expect(t.mutation(api.queue.setPlayerAvailability, {
      playerId: first.teamA[0],
      ownerKey,
      available: false,
    })).rejects.toThrow('active match')
  })

  it('rejects a capped lineup player until Ready to play enables their override', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 5, gameLimit: 1 })
    const matchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    const match = before.matches.find((candidate) => candidate._id === matchId)!
    const waiting = before.players.find((player) => player.queued)!
    await t.run(async (ctx) => {
      await ctx.db.patch(waiting._id, { gamesPlayed: 1 })
    })

    await expect(t.mutation(api.queue.editMatchLineup, {
      matchId,
      ownerKey,
      teamA: [match.teamA[0], waiting._id],
      teamB: match.teamB,
    })).rejects.toThrow('game limit')

    await t.mutation(api.queue.setPlayerAvailability, { playerId: waiting._id, ownerKey, available: true })
    await t.mutation(api.queue.editMatchLineup, {
      matchId,
      ownerKey,
      teamA: [match.teamA[0], waiting._id],
      teamB: match.teamB,
    })
    const after = (await t.query(api.queue.getSession, { sessionId }))!
    expect(after.players.find((player) => player._id === waiting._id)?.gameLimitOverride).toBe(true)
  })

  it('keeps Ready to play overrides queued after additional games beyond the limit', async () => {
    const t = convexTest(schema, modules)
    const sessionId = await createSession(t, { players: 4, gameLimit: 1 })
    const before = (await t.query(api.queue.getSession, { sessionId }))!
    await t.run(async (ctx) => {
      for (const player of before.players) await ctx.db.patch(player._id, { gamesPlayed: 1, queued: false })
    })
    for (const player of before.players) {
      await t.mutation(api.queue.setPlayerAvailability, { playerId: player._id, ownerKey, available: true })
    }

    const matchId = await t.mutation(api.queue.startNextMatch, { sessionId, ownerKey, courtNumber: 1 })
    await t.mutation(api.queue.completeMatch, { matchId, ownerKey, winner: 'A', scoreA: null, scoreB: null })
    const after = (await t.query(api.queue.getSession, { sessionId }))!
    expect(after.players.every((player) => player.gamesPlayed === 2)).toBe(true)
    expect(after.players.every((player) => player.gameLimitOverride === true && player.queued)).toBe(true)
  })

  it('rejects availability changes for ended and deleted players', async () => {
    const t = convexTest(schema, modules)
    const endedSessionId = await createSession(t, { players: 4 })
    const endedData = (await t.query(api.queue.getSession, { sessionId: endedSessionId }))!
    await t.mutation(api.queue.endSession, { sessionId: endedSessionId, ownerKey })
    await expect(t.mutation(api.queue.setPlayerAvailability, {
      playerId: endedData.players[0]._id,
      ownerKey,
      available: false,
    })).rejects.toThrow('session has ended')

    const activeSessionId = await createSession(t, { players: 4 })
    const activeData = (await t.query(api.queue.getSession, { sessionId: activeSessionId }))!
    await t.mutation(api.queue.removePlayer, { playerId: activeData.players[0]._id, ownerKey })
    await expect(t.mutation(api.queue.setPlayerAvailability, {
      playerId: activeData.players[0]._id,
      ownerKey,
      available: true,
    })).rejects.toThrow('no longer in this session')
  })
})
