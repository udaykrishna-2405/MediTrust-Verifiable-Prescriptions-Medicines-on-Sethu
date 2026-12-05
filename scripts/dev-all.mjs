// Start the backend and all six apps together (npm's --workspaces runs them one after another and
// would stop at the first long-running server). Ctrl+C stops everything, including the servers each
// npm process starts (on Windows those survive a plain kill, which left ports 5101–5106 taken).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const targets = [
  ['@meditrust/backend', 4000], ['@meditrust/doctor', 5101], ['@meditrust/vault', 5102], ['@meditrust/pharmacy', 5103],
  ['@meditrust/regulator', 5104], ['@meditrust/verify-web', 5105], ['@meditrust/lab', 5106],
];
const win = process.platform === 'win32';

const free = (port) => new Promise((ok) => {
  const s = createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true)));
  s.listen(port, '0.0.0.0');
});

const busy = [];
for (const [, port] of targets) if (!(await free(port))) busy.push(port);
if (busy.length) {
  console.error(`\nPorts already in use: ${busy.join(', ')} — MediTrust (or something else) is still running.\n`);
  console.error(win
    ? `Stop it with (PowerShell):\n  Get-NetTCPConnection -LocalPort ${busy.join(',')} -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }\n`
    : `Stop it with:\n  kill $(lsof -t -i:${busy.join(' -i:')})\n`);
  console.error('Then run npm run dev:all again.\n');
  process.exit(1);
}

const kids = targets.map(([w]) => {
  // One command string (not args + shell) avoids Node's DEP0190 warning on Windows.
  const c = win
    ? spawn(`npm run dev -w ${w}`, { stdio: ['ignore', 'pipe', 'pipe'], shell: true })
    : spawn('npm', ['run', 'dev', '-w', w], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const tag = `[${w.replace('@meditrust/', '')}]`.padEnd(13);
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `${tag} `)));
  return c;
});

let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  for (const k of kids) {
    if (!k.pid) continue;
    try {
      // Kill the whole tree: npm → vite/tsx. Windows needs taskkill /T; elsewhere the process group.
      if (win) spawnSync('taskkill', ['/pid', String(k.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-k.pid, 'SIGTERM');
    } catch { /* already gone */ }
  }
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('SIGHUP', stop);
