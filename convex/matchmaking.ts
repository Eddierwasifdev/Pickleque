export type PlayerTier = "Novice" | "Beginner" | "Intermediate" | "Advanced" | "Final Boss";

export type MatchmakingPlayer<PlayerId extends string = string> = {
  _id: PlayerId;
  tier: PlayerTier;
  wins: number;
  losses: number;
  gamesPlayed: number;
  queued: boolean;
  queuePosition: number;
  gameLimitOverride?: boolean;
  removedAt?: number;
};

export type MatchmakingMatch<PlayerId extends string = string> = {
  teamA: PlayerId[];
  teamB: PlayerId[];
};

export type SuggestedMatch<PlayerId extends string = string> = {
  teamA: PlayerId[];
  teamB: PlayerId[];
};

const tierRanks: Record<PlayerTier, number> = {
  Novice: 0,
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  "Final Boss": 4,
};

function compareTuples(left: number[], right: number[]) {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function winRate(player: MatchmakingPlayer) {
  const recordedGames = player.wins + player.losses;
  return recordedGames === 0 ? 0 : player.wins / recordedGames;
}

function strength(player: MatchmakingPlayer) {
  return tierRanks[player.tier] + winRate(player);
}

function pairHistory<PlayerId extends string>(
  first: PlayerId,
  second: PlayerId,
  matches: MatchmakingMatch<PlayerId>[],
) {
  let teammates = 0;
  let opponents = 0;
  for (const match of matches) {
    const firstSide = match.teamA.includes(first) ? "A" : match.teamB.includes(first) ? "B" : null;
    const secondSide = match.teamA.includes(second) ? "A" : match.teamB.includes(second) ? "B" : null;
    if (!firstSide || !secondSide) continue;
    if (firstSide === secondSide) teammates += 1;
    else opponents += 1;
  }
  return { teammates, opponents };
}

function arrangeDoubles<PlayerId extends string>(
  players: MatchmakingPlayer<PlayerId>[],
  matches: MatchmakingMatch<PlayerId>[],
) {
  const ranked = [...players].sort((left, right) =>
    winRate(right) - winRate(left)
    || tierRanks[right.tier] - tierRanks[left.tier]
    || left.queuePosition - right.queuePosition
    || left._id.localeCompare(right._id),
  );
  const [anchorA, anchorB, partnerOne, partnerTwo] = ranked;
  const arrangements = [
    { teamA: [anchorA, partnerOne], teamB: [anchorB, partnerTwo] },
    { teamA: [anchorA, partnerTwo], teamB: [anchorB, partnerOne] },
  ];

  return arrangements
    .map((arrangement) => {
      const teamGap = Math.abs(
        arrangement.teamA.reduce((sum, player) => sum + strength(player), 0)
        - arrangement.teamB.reduce((sum, player) => sum + strength(player), 0),
      );
      const teammateRepeats = [...arrangement.teamA, ...arrangement.teamB]
        .reduce((sum, player, index, all) => index % 2 === 0
          ? sum + pairHistory(player._id, all[index + 1]._id, matches).teammates
          : sum, 0);
      const opponentRepeats = arrangement.teamA.reduce((sum, playerA) =>
        sum + arrangement.teamB.reduce((teamSum, playerB) =>
          teamSum + pairHistory(playerA._id, playerB._id, matches).opponents, 0), 0);
      const identityTieBreak = [...arrangement.teamA, ...arrangement.teamB]
        .map((player) => player._id)
        .join("");
      return { arrangement, score: [teamGap, teammateRepeats, opponentRepeats], identityTieBreak };
    })
    .sort((left, right) => compareTuples(left.score, right.score) || left.identityTieBreak.localeCompare(right.identityTieBreak))[0]
    .arrangement satisfies { teamA: MatchmakingPlayer<PlayerId>[]; teamB: MatchmakingPlayer<PlayerId>[] };
}

function getEligiblePlayers<PlayerId extends string>(players: MatchmakingPlayer<PlayerId>[], gameLimit: number | null) {
  return players
    .filter((player) => player.removedAt === undefined
      && player.queued
      && (gameLimit === null || player.gamesPlayed < gameLimit || player.gameLimitOverride === true))
    .sort((left, right) => left.queuePosition - right.queuePosition
      || left._id.localeCompare(right._id));
}

export function getRotationRound<PlayerId extends string>(
  players: MatchmakingPlayer<PlayerId>[],
  gameLimit: number | null,
) {
  const eligible = getEligiblePlayers(players, gameLimit);
  return eligible.length === 0 ? null : Math.min(...eligible.map((player) => player.gamesPlayed)) + 1;
}

export function selectNextMatch<PlayerId extends string>(args: {
  players: MatchmakingPlayer<PlayerId>[];
  matches: MatchmakingMatch<PlayerId>[];
  format: "singles" | "doubles";
  gameLimit: number | null;
}): SuggestedMatch<PlayerId> | null {
  const playersNeeded = args.format === "doubles" ? 4 : 2;
  const eligible = getEligiblePlayers(args.players, args.gameLimit);
  if (eligible.length < playersNeeded) return null;

  const nextPlayers = eligible.slice(0, playersNeeded);
  if (args.format === "singles") {
    return { teamA: [nextPlayers[0]._id], teamB: [nextPlayers[1]._id] };
  }
  const arranged = arrangeDoubles(nextPlayers, args.matches);
  return {
    teamA: arranged.teamA.map((player) => player._id),
    teamB: arranged.teamB.map((player) => player._id),
  };
}
