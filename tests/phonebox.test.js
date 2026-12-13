import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhoneBoxPublisher } from '../bridge/phonebox.js';

test('publishes only to the local PhoneBox push API and reports success', async () => {
  const requests = [];
  const state = { schemaVersion: 1, match: { map: 'de_mirage' }, player: { health: 100 } };
  const publisher = createPhoneBoxPublisher({
    baseUrl: 'http://127.0.0.1:8765',
    key: 'borbadev-cs2',
    intervalMs: 5,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, status: 200 };
    },
  });

  publisher.publish(state);
  publisher.start();
  await new Promise((resolve) => setTimeout(resolve, 20));
  publisher.stop();

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'http://127.0.0.1:8765/api/push/borbadev-cs2');
  assert.equal(requests[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(requests[0].options.body), { value: JSON.stringify(state), ttl: 90 });
  assert.equal(publisher.getStatus().connected, true);
});

test('refuses non-loopback PhoneBox destinations and unsafe push keys', () => {
  assert.throws(() => createPhoneBoxPublisher({ baseUrl: 'http://192.168.1.10:8765' }), /loopback/);
  assert.throws(() => createPhoneBoxPublisher({ key: '../settings' }), /PHONEBOX_PUSH_KEY/);
});
