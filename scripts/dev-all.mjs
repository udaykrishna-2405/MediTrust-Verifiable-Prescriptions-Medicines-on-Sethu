// Start the backend and all six apps together (npm's --workspaces runs them one after another and
// would stop at the first long-running server). Ctrl+C stops everything, including the servers each
// npm process starts (on Windows those survive a plain kill, which left ports 5101–5106 taken).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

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

// ---- LAN address, so QR codes open on a phone on the same Wi-Fi (localhost only works on this laptop).
const VIRTUAL = /virtualbox|vmware|vethernet|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier|vpn/i;
function lanIp() {
  if (process.env.MEDITRUST_HOST) return process.env.MEDITRUST_HOST;
  const cands = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.') || a.address.startsWith('192.168.56.')) continue;
      const rank = /^(wi-?fi|wlan|wl|en0)/i.test(name) ? 0 : /^192\.168\./.test(a.address) ? 1 : /^10\./.test(a.address) ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 3 : 4;
      cands.push([rank, a.address]);
    }
  }
  cands.sort((x, y) => x[0] - y[0]);
  return cands[0]?.[1] ?? null;
}
// What the backend .env already says (only replaced when it is unset or localhost).
const dotenv = {};
for (const f of ['.env', 'services/backend/.env']) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*([^#\s]*)/.exec(line);
    if (m) dotenv[m[1]] = m[2];
  }
}
const isLocal = (u) => !u || /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(u);
const ip = lanIp();
const extraEnv = {};
if (ip) {
  if (isLocal(process.env.VERIFY_WEB_URL ?? dotenv.VERIFY_WEB_URL)) extraEnv.VERIFY_WEB_URL = `http://${ip}:5105`;
  if (isLocal(process.env.PUBLIC_API_URL ?? dotenv.PUBLIC_API_URL)) extraEnv.PUBLIC_API_URL = `http://${ip}:4000`;
  if (isLocal(process.env.VITE_VERIFY_WEB_URL)) extraEnv.VITE_VERIFY_WEB_URL = extraEnv.VERIFY_WEB_URL ?? dotenv.VERIFY_WEB_URL;
}

const kids = targets.map(([w]) => {
  // One command string (not args + shell) avoids Node's DEP0190 warning on Windows.
  const c = win
    ? spawn(`npm run dev -w ${w}`, { stdio: ['ignore', 'pipe', 'pipe'], shell: true, env: { ...process.env, ...extraEnv } })
    : spawn('npm', ['run', 'dev', '-w', w], { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, ...extraEnv } });
  const tag = `[${w.replace('@meditrust/', '')}]`.padEnd(13);
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `${tag} `)));
  return c;
});

const line = '─'.repeat(64);
console.log(`\n${line}\n  MediTrust is starting. Open the landing page:\n`);
console.log(`    On this laptop:        http://localhost:5105`);
if (ip) {
  console.log(`    From a phone (same Wi-Fi): http://${ip}:5105`);
  console.log(`\n  QR codes point to ${ip}, so a phone on the same Wi-Fi can scan them.`);
  console.log(`  Windows: if a firewall prompt appears for Node.js, allow it on Private networks.`);
} else {
  console.log(`\n  No Wi-Fi/LAN address found: QR codes will only open on this laptop.`);
}
console.log(`  Wrong address? Set MEDITRUST_HOST=<your IP> before npm run dev:all.\n${line}\n`);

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
