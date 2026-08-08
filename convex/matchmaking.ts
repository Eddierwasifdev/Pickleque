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
  return player.gamesPlayed === 0 ? 0 : player.wins / player.gamesPlayed;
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

function combinations<T>(values: T[], count: number) {
  const result: T[][] = [];
  const visit = (start: number, chosen: T[]) => {
    if (chosen.length === count) {
      result.push(chosen);
      return;
    }
    for (let index = start; index <= values.length - (count - chosen.length); index += 1) {
      visit(index + 1, [...chosen, values[index]]);
    }
  };
  visit(0, []);
  return result;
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

function selectSingles<PlayerId extends string>(
  forced: MatchmakingPlayer<PlayerId>[],
  pool: MatchmakingPlayer<PlayerId>[],
  matches: MatchmakingMatch<PlayerId>[],
) {
  const anchor = forced[0] ?? pool[0];
  const candidates = [...forced.slice(1), ...pool.filter((player) => player._id !== anchor._id)];
  const opponent = candidates.sort((left, right) => {
    const leftHistory = pairHistory(anchor._id, left._id, matches);
    const rightHistory = pairHistory(anchor._id, right._id, matches);
    return compareTuples(
      [Math.abs(winRate(anchor) - winRate(left)), Math.abs(tierRanks[anchor.tier] - tierRanks[left.tier]), leftHistory.opponents, left.queuePosition],
      [Math.abs(winRate(anchor) - winRate(right)), Math.abs(tierRanks[anchor.tier] - tierRanks[right.tier]), rightHistory.opponents, right.queuePosition],
    ) || left._id.localeCompare(right._id);
  })[0];
  return { teamA: [anchor._id], teamB: [opponent._id] };
}

function doublesGroupScore<PlayerId extends string>(
  players: MatchmakingPlayer<PlayerId>[],
  matches: MatchmakingMatch<PlayerId>[],
) {
  const byResult = [...players].sort((left, right) => winRate(right) - winRate(left));
  const resultBandPenalty = Math.abs(winRate(byResult[0]) - winRate(byResult[1]))
    + Math.abs(winRate(byResult[2]) - winRate(byResult[3]));
  const resultSpread = (winRate(byResult[0]) + winRate(byResult[1]))
    - (winRate(byResult[2]) + winRate(byResult[3]));
  const byTier = [...players].sort((left, right) => tierRanks[right.tier] - tierRanks[left.tier]);
  const tierPairPenalty = Math.abs(tierRanks[byTier[0].tier] - tierRanks[byTier[1].tier])
    + Math.abs(tierRanks[byTier[2].tier] - tierRanks[byTier[3].tier]);
  const arranged = arrangeDoubles(players, matches);
  const arrangementPlayers = [...arranged.teamA, ...arranged.teamB];
  const teamGap = Math.abs(
    strength(arrangementPlayers[0]) + strength(arrangementPlayers[1])
    - strength(arrangementPlayers[2]) - strength(arrangementPlayers[3]),
  );
  const teammateRepeats = pairHistory(arranged.teamA[0]._id, arranged.teamA[1]._id, matches).teammates
    + pairHistory(arranged.teamB[0]._id, arranged.teamB[1]._id, matches).teammates;
  const opponentRepeats = arranged.teamA.reduce((sum, playerA) =>
    sum + arranged.teamB.reduce((teamSum, playerB) =>
      teamSum + pairHistory(playerA._id, playerB._id, matches).opponents, 0), 0);
  const queueTotal = players.reduce((sum, player) => sum + player.queuePosition, 0);
  return [resultBandPenalty, -resultSpread, tierPairPenalty, teamGap, teammateRepeats, opponentRepeats, queueTotal];
}

function selectDoubles<PlayerId extends string>(
  forced: MatchmakingPlayer<PlayerId>[],
  pool: MatchmakingPlayer<PlayerId>[],
  matches: MatchmakingMatch<PlayerId>[],
) {
  const base = forced.length > 0 ? forced : [pool[0]];
  const available = pool.filter((player) => !base.some((selected) => selected._id === player._id));
  const needed = 4 - base.length;
  const choices = combinations(available, needed);
  const selected = choices
    .map((choice) => {
      const group = [...base, ...choice];
      return {
        group,
        score: doublesGroupScore(group, matches),
        identityTieBreak: group.map((player) => player._id).sort().join(""),
      };
    })
    .sort((left, right) => compareTuples(left.score, right.score) || left.identityTieBreak.localeCompare(right.identityTieBreak))[0]
    .group;
  const arranged = arrangeDoubles(selected, matches);
  return {
    teamA: arranged.teamA.map((player) => player._id),
    teamB: arranged.teamB.map((player) => player._id),
  };
}

function getEligiblePlayers<PlayerId extends string>(players: MatchmakingPlayer<PlayerId>[], gameLimit: number | null) {
  return players
    .filter((player) => player.removedAt === undefined
      && player.queued
      && (gameLimit === null || player.gamesPlayed < gameLimit || player.gameLimitOverride === true))
    .sort((left, right) => left.gamesPlayed - right.gamesPlayed
      || left.queuePosition - right.queuePosition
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

  if (eligible.every((player) => player.gamesPlayed === 0)) {
    const openingPlayers = eligible.slice(0, playersNeeded);
    if (args.format === "singles") {
      return { teamA: [openingPlayers[0]._id], teamB: [openingPlayers[1]._id] };
    }
    const arranged = arrangeDoubles(openingPlayers, args.matches);
    return {
      teamA: arranged.teamA.map((player) => player._id),
      teamB: arranged.teamB.map((player) => player._id),
    };
  }

  const thresholdGames = eligible[playersNeeded - 1].gamesPlayed;
  const forced = eligible.filter((player) => player.gamesPlayed < thresholdGames);
  const pool = eligible.filter((player) => player.gamesPlayed === thresholdGames);
  return args.format === "singles"
    ? selectSingles(forced, pool, args.matches)
    : selectDoubles(forced, pool, args.matches);
}
