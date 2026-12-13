import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const QUERY = 'name,utilization.gpu,temperature.gpu,memory.used,memory.total';

function parseNumber(value, { min = 0, max = Infinity } = {}) {
  const normalized = String(value ?? '').trim();
  if (!normalized || /^(n\/a|na|not supported|unknown|\[n\/a\])$/i.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

function parseCsvRow(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && line[index + 1] === '"' && quoted) {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === ',' && !quoted) {
      fields.push(field.trim());
      field = '';
    } else {
      field += character;
    }
  }
  fields.push(field.trim());
  return fields;
}

export function parseNvidiaSmiOutput(output) {
  const line = String(output).split(/\r?\n/).find((candidate) => candidate.trim().length > 0);
  if (!line) return null;

  const [name, usage, temperature, used, total] = parseCsvRow(line);
  const vramUsedMiB = parseNumber(used);
  const vramTotalMiB = parseNumber(total);
  return {
    name: name || null,
    usagePercent: parseNumber(usage, { max: 100 }),
    temperatureC: parseNumber(temperature, { max: 150 }),
    vramUsedMiB,
    vramTotalMiB,
    vramUsagePercent: vramUsedMiB !== null && vramTotalMiB > 0
      ? Number(((vramUsedMiB / vramTotalMiB) * 100).toFixed(1))
      : null,
  };
}

function executableCandidates() {
  return [
    process.env.NVIDIA_SMI_PATH,
    'nvidia-smi.exe',
    'C:\\Windows\\System32\\nvidia-smi.exe',
    'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe',
  ].filter(Boolean);
}

export async function collectNvidiaMetrics() {
  for (const executable of executableCandidates()) {
    try {
      const { stdout } = await execFileAsync(executable, [
        `--query-gpu=${QUERY}`,
        '--format=csv,noheader,nounits',
      ], { timeout: 2500, windowsHide: true, maxBuffer: 256 * 1024 });
      const metrics = parseNvidiaSmiOutput(stdout);
      if (metrics) return { available: true, source: 'nvidia-smi', ...metrics };
    } catch {
      // Try the next known nvidia-smi location; unavailable values stay null.
    }
  }

  return {
    available: false,
    source: null,
    name: null,
    usagePercent: null,
    temperatureC: null,
    vramUsedMiB: null,
    vramTotalMiB: null,
    vramUsagePercent: null,
  };
}
