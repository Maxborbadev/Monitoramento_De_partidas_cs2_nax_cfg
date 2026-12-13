function parseTemperature(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(-?\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const number = Number(match[1].replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

export function findCpuTemperature(tree) {
  const matches = [];

  function visit(node, parents = []) {
    if (!node || typeof node !== 'object') return;
    const label = typeof node.Text === 'string' ? node.Text : '';
    const path = [...parents, label].filter(Boolean).join(' / ');

    if (node.Type === 'Temperature' || node.SensorId && /temperature/i.test(node.SensorId)) {
      const value = parseTemperature(node.RawValue ?? node.Value);
      const lowerPath = path.toLowerCase();
      if (value !== null && value >= -20 && value <= 150
        && /cpu|processor|intel.*core|core\s*#/.test(lowerPath)
        && !/gpu|nvidia|geforce|graphics/.test(lowerPath)) {
        matches.push({ name: label.toLowerCase(), value });
      }
    }

    if (Array.isArray(node.Children)) {
      for (const child of node.Children) visit(child, [...parents, label]);
    }
  }

  visit(tree);
  if (matches.length === 0) return null;

  const packageSensor = matches.find(({ name }) => /package|tctl|tdie/.test(name));
  const temperatureC = packageSensor?.value ?? Math.max(...matches.map(({ value }) => value));
  return { temperatureC, source: 'LibreHardwareMonitor' };
}

export async function collectCpuTemperature(url = process.env.LHM_URL || 'http://127.0.0.1:8085/data.json') {
  try {
    const headers = {};
    const username = process.env.LHM_USERNAME;
    const password = process.env.LHM_PASSWORD;
    if (username && password) {
      headers.authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    }

    const response = await fetch(url, { headers, signal: AbortSignal.timeout(1500) });
    if (!response.ok) return { temperatureC: null, source: null };
    const temperature = findCpuTemperature(await response.json());
    return temperature || { temperatureC: null, source: null };
  } catch {
    return { temperatureC: null, source: null };
  }
}
