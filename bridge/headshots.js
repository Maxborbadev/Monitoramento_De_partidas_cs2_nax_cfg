function validCount(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

export function createHeadshotTracker() {
  let mapName = null;
  let roundIndex = null;
  let trackedPlayerId = null;
  let sampleStartRound = null;
  let completedHeadshots = 0;
  let completedKills = 0;
  let currentRoundHeadshots = null;
  let currentRoundKills = null;
  let continuousFromMapStart = false;
  let lastResult = null;

  function reset(nextMap, nextRound, nextPlayerId, nextHeadshots, nextKills) {
    mapName = nextMap;
    roundIndex = nextRound;
    trackedPlayerId = nextPlayerId;
    sampleStartRound = nextRound;
    completedHeadshots = 0;
    completedKills = 0;
    currentRoundHeadshots = nextHeadshots;
    currentRoundKills = nextKills;
    continuousFromMapStart = nextRound === 0;
  }

  return {
    update({ map: nextMap, roundIndex: nextRound, playerId, roundHeadshots, roundKills }) {
      const headshots = validCount(roundHeadshots);
      const kills = validCount(roundKills);
      const validPlayerId = typeof playerId === 'string' && playerId.length > 0;
      const validMap = typeof nextMap === 'string' && nextMap.length > 0;
      const validRound = Number.isInteger(nextRound) && nextRound >= 0;

      if (!validMap || !validRound || !validPlayerId) {
        if (validMap && nextMap === mapName && lastResult) return { ...lastResult };
        return {
          headshotKills: null,
          headshotRate: null,
          roundHeadshotKills: null,
          trackingComplete: false,
          sampleStartRound: null,
        };
      }

      if (mapName !== nextMap || trackedPlayerId !== playerId || roundIndex === null || nextRound < roundIndex) {
        reset(nextMap, nextRound, playerId, headshots, kills);
      } else if (nextRound > roundIndex) {
        if (nextRound !== roundIndex + 1 || currentRoundHeadshots === null || currentRoundKills === null) {
          continuousFromMapStart = false;
          sampleStartRound = nextRound;
          completedHeadshots = 0;
          completedKills = 0;
        } else {
          completedHeadshots += currentRoundHeadshots;
          completedKills += currentRoundKills;
        }
        roundIndex = nextRound;
        currentRoundHeadshots = headshots;
        currentRoundKills = kills;
      } else {
        // GSI can briefly reset round-only counters after the local player dies.
        // Keep the highest observed values until the next round is confirmed.
        if (headshots !== null) currentRoundHeadshots = Math.max(currentRoundHeadshots ?? 0, headshots);
        if (kills !== null) currentRoundKills = Math.max(currentRoundKills ?? 0, kills);
      }

      const hasRoundData = currentRoundHeadshots !== null && currentRoundKills !== null;
      const totalHeadshots = hasRoundData ? completedHeadshots + currentRoundHeadshots : null;
      const totalKills = hasRoundData ? completedKills + currentRoundKills : null;
      const rate = totalHeadshots !== null && totalKills > 0 && totalHeadshots <= totalKills
        ? Math.round((totalHeadshots / totalKills) * 1000) / 10
        : null;
      const complete = continuousFromMapStart && sampleStartRound === 0 && hasRoundData;

      lastResult = {
        headshotKills: totalHeadshots,
        headshotRate: rate,
        roundHeadshotKills: currentRoundHeadshots,
        trackingComplete: complete,
        sampleStartRound,
      };
      return { ...lastResult };
    },
  };
}
