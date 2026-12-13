import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCpuUsage } from '../hardware/collectors/system.js';
import { parseNvidiaSmiOutput } from '../hardware/collectors/nvidia-smi.js';
import { findCpuTemperature } from '../hardware/collectors/libre-hardware-monitor.js';
import { unavailableFrameMetrics } from '../hardware/collectors/frame-metrics.js';

test('calculates system CPU usage from elapsed CPU counters', () => {
  const previous = [
    { user: 100, system: 100, idle: 800, nice: 0, irq: 0 },
    { user: 200, system: 100, idle: 700, nice: 0, irq: 0 },
  ];
  const current = [
    { user: 150, system: 150, idle: 900, nice: 0, irq: 0 },
    { user: 250, system: 150, idle: 800, nice: 0, irq: 0 },
  ];

  assert.equal(calculateCpuUsage(previous, current), 50);
  assert.equal(calculateCpuUsage(null, current), null);
});

test('parses NVIDIA utilization, temperature and VRAM while preserving unavailable values', () => {
  const metrics = parseNvidiaSmiOutput('"NVIDIA GeForce RTX 3060 Ti", 83, 71, 3907, 8192\r\n');
  assert.deepEqual(metrics, {
    name: 'NVIDIA GeForce RTX 3060 Ti',
    usagePercent: 83,
    temperatureC: 71,
    vramUsedMiB: 3907,
    vramTotalMiB: 8192,
    vramUsagePercent: 47.7,
  });

  const unavailable = parseNvidiaSmiOutput('NVIDIA GeForce RTX 3060 Ti, N/A, N/A, 0, 8192');
  assert.equal(unavailable.usagePercent, null);
  assert.equal(unavailable.temperatureC, null);
  assert.equal(unavailable.vramUsagePercent, 0);
});

test('selects the CPU package temperature from an LHM sensor tree and ignores GPU sensors', () => {
  const tree = {
    Text: 'Sensor',
    Children: [{ Text: 'Intel Core i7-10700F', Children: [
      { Text: 'Temperatures', Children: [
        { Text: 'CPU Package', Type: 'Temperature', RawValue: 72.5, Children: [] },
        { Text: 'Core #1', Type: 'Temperature', RawValue: 68.0, Children: [] },
      ] },
    ] }, { Text: 'NVIDIA GeForce RTX 3060 Ti', Children: [
      { Text: 'GPU Core', Type: 'Temperature', RawValue: 70, Children: [] },
    ] }],
  };

  assert.deepEqual(findCpuTemperature(tree), { temperatureC: 72.5, source: 'LibreHardwareMonitor' });
  assert.equal(findCpuTemperature({ Text: 'Sensor', Children: [] }), null);
});

test('does not invent FPS or frametime without an active capture source', () => {
  assert.deepEqual(unavailableFrameMetrics(), {
    fps: null,
    frametimeMs: null,
    source: null,
    status: 'unavailable',
  });
});
