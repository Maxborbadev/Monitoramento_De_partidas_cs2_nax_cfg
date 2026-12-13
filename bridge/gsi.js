const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('payload-too-large');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('invalid-json');
    error.statusCode = 400;
    throw error;
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function createGsiHandler({ token, onPacket }) {
  if (typeof token !== 'string' || token.length < 32) {
    throw new Error('NAX_GSI_TOKEN deve ter pelo menos 32 caracteres.');
  }

  return async function handleGsi(request, response) {
    if (request.method !== 'POST' || request.url !== '/gsi') {
      sendJson(response, 404, { error: 'not-found' });
      return;
    }

    if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
      sendJson(response, 415, { error: 'content-type-must-be-application-json' });
      request.resume();
      return;
    }

    let payload;
    try {
      payload = await readJsonBody(request);
    } catch (error) {
      sendJson(response, error.statusCode || 400, { error: error.message });
      return;
    }

    if (!isObject(payload)) {
      sendJson(response, 400, { error: 'payload-must-be-an-object' });
      return;
    }

    const receivedToken = payload.auth?.token;
    const expectedBytes = Buffer.from(token);
    const receivedBytes = typeof receivedToken === 'string' ? Buffer.from(receivedToken) : Buffer.alloc(0);
    if (receivedBytes.length !== expectedBytes.length || !timingSafeEqual(receivedBytes, expectedBytes)) {
      sendJson(response, 401, { error: 'invalid-gsi-token' });
      return;
    }

    if (!isObject(payload.provider) || payload.provider.appid !== 730) {
      sendJson(response, 400, { error: 'invalid-gsi-provider' });
      return;
    }

    onPacket(payload);
    sendJson(response, 200, { status: 'accepted' });
  };
}
import { timingSafeEqual } from 'node:crypto';

