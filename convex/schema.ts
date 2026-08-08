import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  sessions: defineTable({
    name: v.string(),
    format: v.union(v.literal("singles"), v.literal("doubles")),
    courtCount: v.number(),
    pointsToWin: v.number(),
    winBy: v.number(),
    scoreTracking: v.union(v.literal("winner"), v.literal("score")),
    gameLimit: v.union(v.number(), v.null()),
    ownerKey: v.string(),
    status: v.union(v.literal("active"), v.literal("ended")),
    createdAt: v.number(),
    endedAt: v.optional(v.number()),
  })
    .index("by_ownerKey", ["ownerKey"])
    .index("by_ownerKey_and_status", ["ownerKey", "status"]),

  players: defineTable({
    sessionId: v.id("sessions"),
    name: v.string(),
    initials: v.string(),
    tier: v.union(
      v.literal("Novice"),
      v.literal("Beginner"),
      v.literal("Intermediate"),
      v.literal("Advanced"),
      v.literal("Final Boss"),
    ),
    guestKey: v.union(v.string(), v.null()),
    wins: v.number(),
    losses: v.number(),
    gamesPlayed: v.number(),
    queued: v.boolean(),
    queuePosition: v.number(),
    gameLimitOverride: v.optional(v.boolean()),
    removedAt: v.optional(v.number()),
  })
    .index("by_sessionId", ["sessionId"])
    .index("by_guestKey", ["guestKey"]),

  matches: defineTable({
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
  })
    .index("by_sessionId", ["sessionId"])
    .index("by_sessionId_and_status", ["sessionId", "status"]),
});
