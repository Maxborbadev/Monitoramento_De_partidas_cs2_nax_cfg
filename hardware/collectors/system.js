import os from 'node:os';

function cpuTimes() {
  return os.cpus().map(({ times }) => ({ ...times }));
}

export function calculateCpuUsage(previous, current) {
  if (!Array.isArray(previous) || previous.length !== current.length || current.length === 0) return null;

  let idle = 0;
  let total = 0;
  for (let index = 0; index < current.length; index += 1) {
    const oldTimes = previous[index];
    const newTimes = current[index];
    const elapsed = Object.keys(newTimes).reduce((sum, key) => sum + (newTimes[key] - oldTimes[key]), 0);
    if (!Number.isFinite(elapsed) || elapsed <= 0) return null;
    idle += newTimes.idle - oldTimes.idle;
    total += elapsed;
  }

  if (total <= 0) return null;
  return Math.max(0, Math.min(100, Number(((1 - idle / total) * 100).toFixed(1))));
}

export function createSystemCollector() {
  let previousCpuTimes = null;

  return function collectSystemMetrics() {
    const currentCpuTimes = cpuTimes();
    const cpuUsagePercent = calculateCpuUsage(previousCpuTimes, currentCpuTimes);
    previousCpuTimes = currentCpuTimes;

    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = Math.max(0, totalBytes - freeBytes);

    return {
      cpu: { usagePercent: cpuUsagePercent, temperatureC: null, temperatureSource: null },
      ram: {
        usedBytes,
        totalBytes,
        usagePercent: totalBytes > 0 ? Number(((usedBytes / totalBytes) * 100).toFixed(1)) : null,
      },
    };
  };
}
