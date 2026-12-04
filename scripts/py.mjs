// Runs a Python script with whichever launcher exists: python3 (Linux/macOS), python or py (Windows).
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
for (const cmd of ['python3', 'python', 'py']) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.error || (process.platform === 'win32' && r.status === 9009)) continue; // not installed / Store alias
  process.exit(r.status ?? 1);
}
console.error('Python 3 not found. Install it from python.org (tick "Add to PATH"). You only need it to change the API contract.');
process.exit(1);
