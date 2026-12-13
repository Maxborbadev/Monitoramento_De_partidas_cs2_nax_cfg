export function createAdrTracker() {
  let mapName = null;
  let roundIndex = null;
  let firstRoundIndex = null;
  let completedDamage = 0;
  let currentRoundDamage = null;
  let continuousFromMapStart = false;

  function reset(nextMap, nextRound, initialDamage) {
    mapName = nextMap;
    roundIndex = nextRound;
    firstRoundIndex = nextRound;
    completedDamage = 0;
    currentRoundDamage = initialDamage;
    continuousFromMapStart = nextRound === 0;
  }

  return {
    update({ map: nextMap, roundIndex: nextRound, incomingRoundDamage }) {
      const validMap = typeof nextMap === 'string' && nextMap.length > 0;
      const validRound = Number.isInteger(nextRound) && nextRound >= 0;
      const validDamage = typeof incomingRoundDamage === 'number'
        && Number.isFinite(incomingRoundDamage) && incomingRoundDamage >= 0;

      if (!validMap || !validRound) return { roundDamage: currentRoundDamage, adr: null };

      if (mapName !== nextMap || (roundIndex !== null && nextRound < roundIndex)) {
        reset(nextMap, nextRound, validDamage ? incomingRoundDamage : null);
      } else if (roundIndex === null) {
        reset(nextMap, nextRound, validDamage ? incomingRoundDamage : null);
      } else if (nextRound > roundIndex) {
        if (currentRoundDamage === null || nextRound !== roundIndex + 1) continuousFromMapStart = false;
        if (currentRoundDamage !== null) completedDamage += currentRoundDamage;
        roundIndex = nextRound;
        currentRoundDamage = validDamage ? incomingRoundDamage : null;
      } else if (validDamage) {
        currentRoundDamage = incomingRoundDamage;
      }

      const roundDamage = currentRoundDamage;
      const observedRounds = firstRoundIndex === 0 ? nextRound + 1 : 0;
      const totalDamage = completedDamage + (currentRoundDamage ?? 0);
      const adr = continuousFromMapStart && observedRounds > 0 && currentRoundDamage !== null
        ? Math.round((totalDamage / observedRounds) * 10) / 10
        : null;
      return { roundDamage, adr };
    },
  };
}
