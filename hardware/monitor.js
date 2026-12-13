import { createSystemCollector } from './collectors/system.js';
import { collectNvidiaMetrics } from './collectors/nvidia-smi.js';
import { collectCpuTemperature } from './collectors/libre-hardware-monitor.js';
import { unavailableFrameMetrics } from './collectors/frame-metrics.js';

export function createHardwareMonitor({ intervalMs = 3000, onUpdate = () => {} } = {}) {
  const collectSystem = createSystemCollector();
  let snapshot = {
    updatedAt: null,
    cpu: { usagePercent: null, temperatureC: null, temperatureSource: null },
    ram: { usedBytes: null, totalBytes: null, usagePercent: null },
    gpu: {
      available: false, source: null, name: null, usagePercent: null,
      temperatureC: null, vramUsedMiB: null, vramTotalMiB: null, vramUsagePercent: null,
    },
    frame: unavailableFrameMetrics(),
  };
  let timer = null;
  let inFlight = false;
  let lastTemperatureCheck = 0;
  let cachedTemperature = { temperatureC: null, source: null };

  async function refresh() {
    if (inFlight) return snapshot;
    inFlight = true;
    try {
      const now = Date.now();
      const system = collectSystem();
      const [gpu] = await Promise.all([collectNvidiaMetrics()]);
      if (now - lastTemperatureCheck >= 10_000) {
        cachedTemperature = await collectCpuTemperature();
        lastTemperatureCheck = now;
      }

      snapshot = {
        updatedAt: new Date().toISOString(),
        cpu: {
          ...system.cpu,
          temperatureC: cachedTemperature.temperatureC,
          temperatureSource: cachedTemperature.source,
        },
        ram: system.ram,
        gpu,
        frame: unavailableFrameMetrics(),
      };
      onUpdate(snapshot);
      return snapshot;
    } finally {
      inFlight = false;
    }
  }

  function start() {
    if (timer) return;
    void refresh();
    timer = setInterval(() => { void refresh(); }, intervalMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return {
    start,
    stop,
    refresh,
    getSnapshot: () => snapshot,
  };
}
