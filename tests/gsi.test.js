import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createGsiHandler } from '../bridge/gsi.js';

const token = '0123456789abcdef0123456789abcdef';

async function withGsiServer(run) {
  let accepted = 0;
  const server = createServer(createGsiHandler({
    token,
    onPacket() { accepted += 1; },
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();

  try {
    await run(`http://127.0.0.1:${address.port}/gsi`, () => accepted);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('accepts authenticated CS2 GSI JSON with appid 730', async () => {
  await withGsiServer(async (url, acceptedCount) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        auth: { token },
        provider: { name: 'Counter-Strike: Global Offensive', appid: 730 },
        map: { name: 'de_mirage', phase: 'live' },
        player: { state: { health: 100 } },
      }),
    });

    assert.equal(response.status, 200);
    assert.equal(acceptedCount(), 1);
  });
});

test('rejects a missing or incorrect token', async () => {
  await withGsiServer(async (url, acceptedCount) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        auth: { token: 'wrong-token' },
        provider: { appid: 730 },
      }),
    });

    assert.equal(response.status, 401);
    assert.equal(acceptedCount(), 0);
  });
});

test('rejects malformed JSON and non-CS2 providers', async () => {
  await withGsiServer(async (url, acceptedCount) => {
    const malformed = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    assert.equal(malformed.status, 400);

    const wrongProvider = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auth: { token }, provider: { appid: 440 } }),
    });
    assert.equal(wrongProvider.status, 400);
    assert.equal(acceptedCount(), 0);
  });
});
