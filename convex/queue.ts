import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const tierValidator = v.union(
  v.literal("Novice"),
  v.literal("Beginner"),
  v.literal("Intermediate"),
  v.literal("Advanced"),
  v.literal("Final Boss"),
);

const playerReturn = v.object({
  _id: v.id("players"),
  _creationTime: v.number(),
  sessionId: v.id("sessions"),
  name: v.string(),
  initials: v.string(),
  tier: tierValidator,
  guestKey: v.union(v.string(), v.null()),
  wins: v.number(),
  losses: v.number(),
  gamesPlayed: v.number(),
  queued: v.boolean(),
  queuePosition: v.number(),
  removedAt: v.optional(v.number()),
});

const sessionReturn = v.object({
  _id: v.id("sessions"),
  _creationTime: v.number(),
  name: v.string(),
  format: v.union(v.literal("singles"), v.literal("doubles")),
  courtCount: v.number(),
  pointsToWin: v.number(),
  winBy: v.number(),
  scoreTracking: v.union(v.literal("winner"), v.literal("score")),
  gameLimit: v.union(v.number(), v.null()),
  status: v.union(v.literal("active"), v.literal("ended")),
  createdAt: v.number(),
  endedAt: v.optional(v.number()),
});

const matchReturn = v.object({
  _id: v.id("matches"),
  _creationTime: v.number(),
  sessionId: v.id("sessions"),
  courtNumber: v.number(),
  teamA: v.array(v.id("players")),
  teamB: v.array(v.id("players")),
  status: v.union(v.literal("playing"), v.literal("completed")),
  scoreA: v.union(v.number(), v.null()),
  scoreB: v.union(v.number(), v.null()),
  winner: v.union(v.literal("A"), v.literal("B"), v.null()),
  startedAt: v.number(),
  completedAt: v.union(v.number(), v.null()),
});

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export const createSession = mutation({
  args: {
    name: v.string(),
    format: v.union(v.literal("singles"), v.literal("doubles")),
    courtCount: v.number(),
    pointsToWin: v.number(),
    winBy: v.number(),
    scoreTracking: v.union(v.literal("winner"), v.literal("score")),
    gameLimit: v.union(v.number(), v.null()),
    ownerKey: v.string(),
    players: v.array(
      v.object({
        name: v.string(),
        tier: tierValidator,
        isMe: v.boolean(),
      }),
    ),
  },
  returns: v.id("sessions"),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) throw new Error("Session name is required.");
    if (args.courtCount < 1 || args.courtCount > 12) {
      throw new Error("Choose between 1 and 12 courts.");
    }
    if (args.players.length > 100) throw new Error("A session supports up to 100 players.");

    const sessionId = await ctx.db.insert("sessions", {
      name,
      format: args.format,
      courtCount: Math.floor(args.courtCount),
      pointsToWin: Math.floor(args.pointsToWin),
      winBy: Math.floor(args.winBy),
      scoreTracking: args.scoreTracking,
      gameLimit: args.gameLimit === null ? null : Math.floor(args.gameLimit),
      ownerKey: args.ownerKey,
      status: "active",
      createdAt: Date.now(),
    });

    for (const [index, player] of args.players.entries()) {
      const playerName = player.name.trim();
      if (!playerName) continue;
      await ctx.db.insert("players", {
        sessionId,
        name: playerName,
        initials: getInitials(playerName),
        tier: player.tier,
        guestKey: player.isMe ? args.ownerKey : null,
        wins: 0,
        losses: 0,
        gamesPlayed: 0,
        queued: true,
        queuePosition: index,
      });
    }
    return sessionId;
  },
});

export const getRecentPlayers = query({
  args: { ownerKey: v.string() },
  returns: v.array(
    v.object({
      name: v.string(),
      tier: tierValidator,
      isMe: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const recentSessions = await ctx.db
      .query("sessions")
      .withIndex("by_ownerKey", (q) => q.eq("ownerKey", args.ownerKey))
      .order("desc")
      .take(3);
    const recentPlayers: Array<{
      name: string;
      tier: "Novice" | "Beginner" | "Intermediate" | "Advanced" | "Final Boss";
      isMe: boolean;
    }> = [];
    const seenNames = new Set<string>();
    let includedHost = false;

    for (const session of recentSessions) {
      const players = await ctx.db
        .query("players")
        .withIndex("by_sessionId", (q) => q.eq("sessionId", session._id))
        .take(100);
      players.sort((a, b) => a.queuePosition - b.queuePosition);

      for (const player of players) {
        if (player.removedAt !== undefined) continue;
        const normalizedName = player.name.trim().toLocaleLowerCase();
        const isHost = player.guestKey === args.ownerKey;
        if (!normalizedName || seenNames.has(normalizedName) || (isHost && includedHost)) continue;
        seenNames.add(normalizedName);
        includedHost ||= isHost;
        recentPlayers.push({ name: player.name, tier: player.tier, isMe: isHost });
        if (recentPlayers.length === 24) return recentPlayers;
      }
    }

    return recentPlayers;
  },
});

export const getSessionHistory = query({
  args: { ownerKey: v.string() },
  returns: v.array(
    v.object({
      sessionId: v.id("sessions"),
      name: v.string(),
      format: v.union(v.literal("singles"), v.literal("doubles")),
      courtCount: v.number(),
      status: v.union(v.literal("active"), v.literal("ended")),
      activityAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_ownerKey", (q) => q.eq("ownerKey", args.ownerKey))
      .order("desc")
      .take(20);

    return sessions.map((session) => ({
      sessionId: session._id,
      name: session.name,
      format: session.format,
      courtCount: session.courtCount,
      status: session.status,
      activityAt: session.endedAt ?? session.createdAt,
    }));
  },
});

export const getSession = query({
  args: { sessionId: v.id("sessions") },
  returns: v.union(
    v.null(),
    v.object({
      session: sessionReturn,
      players: v.array(playerReturn),
      matches: v.array(matchReturn),
    }),
  ),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session) return null;
    const players = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .take(100);
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .order("desc")
      .take(100);
    const { ownerKey: _ownerKey, ...publicSession } = session;
    return {
      session: publicSession,
      players: players
        .filter((player) => player.removedAt === undefined)
        .sort((a, b) => a.queuePosition - b.queuePosition),
      matches,
    };
  },
});

export const addPlayer = mutation({
  args: {
    sessionId: v.id("sessions"),
    ownerKey: v.string(),
    name: v.string(),
    tier: tierValidator,
  },
  returns: v.id("players"),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can add players.");
    if (session.status !== "active") throw new Error("This session has ended.");
    const players = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .take(100);
    const name = args.name.trim();
    if (!name) throw new Error("Player name is required.");
    return await ctx.db.insert("players", {
      sessionId: args.sessionId,
      name,
      initials: getInitials(name),
      tier: args.tier,
      guestKey: null,
      wins: 0,
      losses: 0,
      gamesPlayed: 0,
      queued: true,
      queuePosition: Math.max(-1, ...players.map((player) => player.queuePosition)) + 1,
    });
  },
});

export const updatePlayerTier = mutation({
  args: {
    playerId: v.id("players"),
    ownerKey: v.string(),
    tier: tierValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await ctx.db.get("players", args.playerId);
    if (!player || player.removedAt !== undefined) throw new Error("That player is no longer in this session.");
    const session = await ctx.db.get("sessions", player.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can edit players.");
    if (session.status !== "active") throw new Error("This session has ended.");
    await ctx.db.patch(player._id, { tier: args.tier });
    return null;
  },
});

export const removePlayer = mutation({
  args: {
    playerId: v.id("players"),
    ownerKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await ctx.db.get("players", args.playerId);
    if (!player || player.removedAt !== undefined) throw new Error("That player is no longer in this session.");
    const session = await ctx.db.get("sessions", player.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can delete players.");
    if (session.status !== "active") throw new Error("This session has ended.");

    const playingMatches = await ctx.db
      .query("matches")
      .withIndex("by_sessionId_and_status", (q) =>
        q.eq("sessionId", player.sessionId).eq("status", "playing"),
      )
      .take(session.courtCount);
    if (playingMatches.some((match) => match.teamA.includes(player._id) || match.teamB.includes(player._id))) {
      throw new Error("Finish this player's active match before deleting them.");
    }

    await ctx.db.patch(player._id, { queued: false, removedAt: Date.now() });
    return null;
  },
});

export const addCourt = mutation({
  args: {
    sessionId: v.id("sessions"),
    ownerKey: v.string(),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) {
      throw new Error("Only the host can change the number of courts.");
    }
    if (session.status !== "active") throw new Error("This session has ended.");
    if (session.courtCount >= 12) throw new Error("A session supports up to 12 courts.");
    const courtCount = session.courtCount + 1;
    await ctx.db.patch(session._id, { courtCount });
    return courtCount;
  },
});

export const removeCourt = mutation({
  args: {
    sessionId: v.id("sessions"),
    ownerKey: v.string(),
    courtNumber: v.number(),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) {
      throw new Error("Only the host can change the number of courts.");
    }
    if (session.status !== "active") throw new Error("This session has ended.");
    if (session.courtCount <= 1) throw new Error("A session needs at least one court.");
    if (!Number.isInteger(args.courtNumber) || args.courtNumber < 1 || args.courtNumber > session.courtCount) {
      throw new Error("That court does not exist.");
    }

    const playingMatches = await ctx.db
      .query("matches")
      .withIndex("by_sessionId_and_status", (q) =>
        q.eq("sessionId", args.sessionId).eq("status", "playing"),
      )
      .take(12);
    if (playingMatches.some((match) => match.courtNumber === args.courtNumber)) {
      throw new Error(`Finish the match on Court ${args.courtNumber} before removing it.`);
    }
    for (const match of playingMatches) {
      if (match.courtNumber > args.courtNumber) {
        await ctx.db.patch(match._id, { courtNumber: match.courtNumber - 1 });
      }
    }

    const courtCount = session.courtCount - 1;
    await ctx.db.patch(session._id, { courtCount });
    return courtCount;
  },
});

export const startNextMatch = mutation({
  args: {
    sessionId: v.id("sessions"),
    ownerKey: v.string(),
    courtNumber: v.number(),
  },
  returns: v.id("matches"),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can start matches.");
    if (session.status !== "active") throw new Error("This session has ended.");
    if (args.courtNumber < 1 || args.courtNumber > session.courtCount) throw new Error("Invalid court.");
    const playing = await ctx.db
      .query("matches")
      .withIndex("by_sessionId_and_status", (q) =>
        q.eq("sessionId", args.sessionId).eq("status", "playing"),
      )
      .take(session.courtCount);
    if (playing.some((match) => match.courtNumber === args.courtNumber)) {
      throw new Error("That court is already in use.");
    }

    const playersNeeded = session.format === "doubles" ? 4 : 2;
    const players = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .take(100);
    const nextPlayers = players
      .filter((player) => player.removedAt === undefined && player.queued && (session.gameLimit === null || player.gamesPlayed < session.gameLimit))
      .sort((a, b) => a.queuePosition - b.queuePosition)
      .slice(0, playersNeeded);
    if (nextPlayers.length < playersNeeded) {
      throw new Error(`Add at least ${playersNeeded - nextPlayers.length} more eligible player${playersNeeded - nextPlayers.length === 1 ? "" : "s"}.`);
    }
    for (const player of nextPlayers) await ctx.db.patch(player._id, { queued: false });
    const teamSize = playersNeeded / 2;
    return await ctx.db.insert("matches", {
      sessionId: args.sessionId,
      courtNumber: Math.floor(args.courtNumber),
      teamA: nextPlayers.slice(0, teamSize).map((player) => player._id),
      teamB: nextPlayers.slice(teamSize).map((player) => player._id),
      status: "playing",
      scoreA: null,
      scoreB: null,
      winner: null,
      startedAt: Date.now(),
      completedAt: null,
    });
  },
});

export const endSession = mutation({
  args: {
    sessionId: v.id("sessions"),
    ownerKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const session = await ctx.db.get("sessions", args.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can end this session.");
    if (session.status === "ended") return null;

    const playingMatches = await ctx.db
      .query("matches")
      .withIndex("by_sessionId_and_status", (q) =>
        q.eq("sessionId", args.sessionId).eq("status", "playing"),
      )
      .take(session.courtCount);
    if (playingMatches.length > 0) throw new Error("Finish every active match before ending the session.");

    await ctx.db.patch(session._id, { status: "ended", endedAt: Date.now() });
    return null;
  },
});

export const completeMatch = mutation({
  args: {
    matchId: v.id("matches"),
    ownerKey: v.string(),
    winner: v.union(v.literal("A"), v.literal("B")),
    scoreA: v.union(v.number(), v.null()),
    scoreB: v.union(v.number(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const match = await ctx.db.get("matches", args.matchId);
    if (!match || match.status !== "playing") throw new Error("This match is no longer active.");
    const session = await ctx.db.get("sessions", match.sessionId);
    if (!session || session.ownerKey !== args.ownerKey) throw new Error("Only the host can finish matches.");
    const players = await ctx.db
      .query("players")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", match.sessionId))
      .take(100);
    const nextPosition = Math.max(-1, ...players.map((player) => player.queuePosition)) + 1;
    const winningIds = args.winner === "A" ? match.teamA : match.teamB;
    const participantIds = [...match.teamA, ...match.teamB];
    for (const [index, playerId] of participantIds.entries()) {
      const player = players.find((candidate) => candidate._id === playerId);
      if (!player) continue;
      const won = winningIds.includes(playerId);
      const gamesPlayed = player.gamesPlayed + 1;
      await ctx.db.patch(playerId, {
        wins: player.wins + (won ? 1 : 0),
        losses: player.losses + (won ? 0 : 1),
        gamesPlayed,
        queued: session.gameLimit === null || gamesPlayed < session.gameLimit,
        queuePosition: nextPosition + index,
      });
    }
    await ctx.db.patch(match._id, {
      status: "completed",
      scoreA: session.scoreTracking === "score" ? args.scoreA : null,
      scoreB: session.scoreTracking === "score" ? args.scoreB : null,
      winner: args.winner,
      completedAt: Date.now(),
    });
    return null;
  },
});

export const getGuestProfile = query({
  args: { guestKey: v.string() },
  returns: v.object({
    name: v.union(v.string(), v.null()),
    wins: v.number(),
    losses: v.number(),
    gamesPlayed: v.number(),
    sessionsPlayed: v.number(),
    recentMatches: v.array(v.object({
      matchId: v.id("matches"),
      sessionName: v.string(),
      won: v.boolean(),
      score: v.union(v.string(), v.null()),
      completedAt: v.number(),
    })),
  }),
  handler: async (ctx, args) => {
    const profiles = await ctx.db
      .query("players")
      .withIndex("by_guestKey", (q) => q.eq("guestKey", args.guestKey))
      .take(20);
    const recentMatches = [];
    for (const profile of profiles) {
      const session = await ctx.db.get("sessions", profile.sessionId);
      const matches = await ctx.db
        .query("matches")
        .withIndex("by_sessionId_and_status", (q) =>
          q.eq("sessionId", profile.sessionId).eq("status", "completed"),
        )
        .order("desc")
        .take(20);
      for (const match of matches) {
        const side = match.teamA.includes(profile._id) ? "A" : match.teamB.includes(profile._id) ? "B" : null;
        if (!side || !match.winner || !match.completedAt) continue;
        recentMatches.push({
          matchId: match._id,
          sessionName: session?.name ?? "Pickleball session",
          won: side === match.winner,
          score: match.scoreA === null || match.scoreB === null ? null : `${match.scoreA}–${match.scoreB}`,
          completedAt: match.completedAt,
        });
      }
    }
    return {
      name: profiles.at(-1)?.name ?? null,
      wins: profiles.reduce((sum, player) => sum + player.wins, 0),
      losses: profiles.reduce((sum, player) => sum + player.losses, 0),
      gamesPlayed: profiles.reduce((sum, player) => sum + player.gamesPlayed, 0),
      sessionsPlayed: profiles.length,
      recentMatches: recentMatches.sort((a, b) => b.completedAt - a.completedAt).slice(0, 5),
    };
  },
});
