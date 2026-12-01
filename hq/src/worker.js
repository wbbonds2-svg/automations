// Background worker entry point. Run with `npm run worker` (or `npm start` to run with the server).
// Keeps the company operating 24/7, whether or not the dashboard is open.
import { seed } from './seed.js';
import { getSettings, getState, setState } from './settings.js';
import { recoverOnStart, tick } from './engine/scheduler.js';
import { aiConfigured } from './config.js';
import { logEvent } from './events.js';

seed();
const hb = getState('worker_heartbeat');
if (hb && hb.pid !== process.pid && Date.now() - new Date(hb.at).getTime() < 45000) {
  console.error(`Another worker (pid ${hb.pid}) appears to be running. Exiting.`);
  process.exit(1);
}
recoverOnStart();
logEvent('system', `Background worker started${aiConfigured() ? '' : ' — AI engine not configured (set ANTHROPIC_API_KEY); agents will stay idle'}`);
console.log(`[worker] started pid=${process.pid} ai=${aiConfigured()}`);

let timer;
async function loop() {
  await tick();
  timer = setTimeout(loop, Math.max(5, getSettings().worker_tick_seconds) * 1000);
}
loop();

function shutdown() {
  clearTimeout(timer);
  setState('worker_heartbeat', { at: new Date(0).toISOString(), pid: null, stopped: true });
  console.log('[worker] stopped');
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
