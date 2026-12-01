// Runs the web server and the background worker as two child processes.
// You can also run them separately: `npm run server` and `npm run worker`
// (e.g. under systemd/pm2 so the worker keeps running 24/7).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const nodeArgs = ['--disable-warning=ExperimentalWarning', '--env-file-if-exists=.env'];
const procs = ['server.js', 'worker.js'].map((f) => {
  const p = spawn(process.execPath, [...nodeArgs, path.join(here, f)], { stdio: 'inherit', cwd: path.resolve(here, '..') });
  p.on('exit', (code) => { console.log(`[start] ${f} exited (${code})`); shutdown(code ?? 1); });
  return p;
});
let stopping = false;
function shutdown(code = 0) {
  if (stopping) return; stopping = true;
  for (const p of procs) if (p.exitCode == null) p.kill('SIGTERM');
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
