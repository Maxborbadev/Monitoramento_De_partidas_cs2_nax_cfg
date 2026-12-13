function validateLoopbackBaseUrl(value) {
  const url = new URL(value || 'http://127.0.0.1:8765');
  const loopback = ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(url.hostname.toLowerCase());
  if (!loopback || !['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PHONEBOX_URL deve apontar para a API local do PhoneBox (loopback, sem caminho).');
  }
  return url.origin;
}

export function createPhoneBoxPublisher({
  baseUrl = process.env.PHONEBOX_URL || 'http://127.0.0.1:8765',
  key = process.env.PHONEBOX_PUSH_KEY || 'borbadev-cs2',
  fetchImpl = fetch,
  intervalMs = 50,
  retryMs = 5000,
  onError = () => {},
} = {}) {
  const origin = validateLoopbackBaseUrl(baseUrl);
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(key)) {
    throw new Error('PHONEBOX_PUSH_KEY deve conter apenas letras, números, hífen ou sublinhado.');
  }

  let latestState = null;
  let lastSent = null;
  let lastSuccessAt = null;
  let lastError = null;
  let lastSendAt = 0;
  let nextAttemptAt = 0;
  let sending = false;
  let timer = null;

  async function sendLatest() {
    if (sending || !latestState || Date.now() < nextAttemptAt) return;
    if (Date.now() - lastSendAt < intervalMs) return;
    const serializedState = JSON.stringify(latestState);
    if (serializedState === lastSent) return;

    lastSendAt = Date.now();
    sending = true;
    try {
      const response = await fetchImpl(`${origin}/api/push/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ value: serializedState, ttl: 90 }),
        signal: AbortSignal.timeout(1500),
      });
      if (!response.ok) throw new Error(`PhoneBox respondeu HTTP ${response.status}.`);
      lastSent = serializedState;
      lastSuccessAt = new Date().toISOString();
      lastError = null;
      nextAttemptAt = 0;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'PhoneBox indisponível.';
      nextAttemptAt = Date.now() + retryMs;
      onError(lastError);
    } finally {
      sending = false;
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => { void sendLatest(); }, intervalMs);
    timer.unref?.();
    void sendLatest();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return {
    start,
    stop,
    publish(state) {
      latestState = state;
      void sendLatest();
    },
    getStatus() {
      return { configured: true, connected: lastSuccessAt !== null, lastSuccessAt, lastError };
    },
  };
}
