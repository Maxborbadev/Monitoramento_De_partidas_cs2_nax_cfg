import { createServer } from 'node:http';
import { createGsiHandler } from './gsi.js';
import { mergeGsiPayload, normalizeGsiState } from './normalizer.js';
import { createPhoneBoxPublisher } from './phonebox.js';
import { createAdrTracker } from './adr.js';
import { createBombTimer } from './bomb-timer.js';
import { createHeadshotTracker } from './headshots.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number.parseInt(process.env.PORT || '3000', 10);
const token = process.env.NAX_GSI_TOKEN;
const phonebox = createPhoneBoxPublisher({
  onError(message) { console.error(`[PhoneBox] ${message}`); },
});
const adrTracker = createAdrTracker();
const bombTimer = createBombTimer();
const headshotTracker = createHeadshotTracker();

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT precisa ser um número entre 1 e 65535.');
}

let latestPacketAt = null;
let packetCount = 0;
let rawGameState = Object.create(null);
let normalizedState = null;
const handleGsi = createGsiHandler({
  token,
  onPacket(payload) {
    latestPacketAt = new Date().toISOString();
    packetCount += 1;
    rawGameState = mergeGsiPayload(rawGameState, payload);
    normalizedState = normalizeGsiState(rawGameState, latestPacketAt);
    const damage = adrTracker.update({
      map: normalizedState.match.map,
      roundIndex: normalizedState.match.roundIndex,
      incomingRoundDamage: typeof payload?.player?.state?.round_totaldmg === 'number'
        ? payload.player.state.round_totaldmg : null,
    });
    normalizedState.player.damageRound = damage.roundDamage;
    normalizedState.player.adr = damage.adr;
    const headshots = headshotTracker.update({
      map: normalizedState.match.map,
      roundIndex: normalizedState.match.roundIndex,
      playerId: rawGameState.player?.steamid,
      roundHeadshots: normalizedState.player.roundHeadshotKills,
      roundKills: normalizedState.player.roundKills,
    });
    normalizedState.player.stats.headshotKills = headshots.headshotKills;
    normalizedState.player.stats.headshotRate = headshots.headshotRate;
    normalizedState.player.headshotTrackingComplete = headshots.trackingComplete;
    normalizedState.player.headshotSampleStartRound = headshots.sampleStartRound;
    Object.assign(normalizedState.match, bombTimer.update(normalizedState.match));
    phonebox.publish(normalizedState);
    console.log(`[GSI] Pacote autenticado recebido (${packetCount}).`);
  },
});

const server = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({
      service: 'Centro de Comando CS2',
      status: 'ok',
      stage: 6,
      gsi: 'configured',
      phonebox: phonebox.getStatus(),
      latestPacketAt,
    }));
    return;
  }

  if (request.method === 'GET' && request.url === '/gsi/status') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ received: packetCount > 0, packetCount, latestPacketAt }));
    return;
  }

  if (request.method === 'GET' && request.url === '/gsi/state') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ received: packetCount > 0, state: normalizedState }));
    return;
  }

  if (request.method === 'GET' && request.url === '/phonebox/status') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(phonebox.getStatus()));
    return;
  }

  if (request.url === '/gsi') {
    void handleGsi(request, response);
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'not-found' }));
});

server.listen(port, host, () => {
  console.log(`[BORBADEV/CS2] Serviço local em http://${host}:${port}`);
  console.log(`[BORBADEV/CS2] Saúde: http://${host}:${port}/health`);
  console.log(`[BORBADEV/CS2] Estado GSI: http://${host}:${port}/gsi/status`);
  console.log(`[BORBADEV/CS2] Estado normalizado: http://${host}:${port}/gsi/state`);
  console.log(`[BORBADEV/CS2] PhoneBox: ${process.env.PHONEBOX_URL || 'http://127.0.0.1:8765'}/api/push/${process.env.PHONEBOX_PUSH_KEY || 'borbadev-cs2'}`);
  console.log(`[BORBADEV/CS2] Recebendo GSI em http://${host}:${port}/gsi`);
  phonebox.start();
});

server.on('close', () => phonebox.stop());

const bombClock = setInterval(() => {
  if (!normalizedState) return;
  const timer = bombTimer.snapshot();
  if (timer.bombCountdownSeconds === null) return;
  Object.assign(normalizedState.match, timer);
  phonebox.publish(normalizedState);
}, 250);
bombClock.unref?.();

server.on('error', (error) => {
  console.error(`[BORBADEV/CS2] Falha ao iniciar: ${error.message}`);
  process.exitCode = 1;
});
