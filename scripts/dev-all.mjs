// Start the backend and all six apps together (npm's --workspaces runs them one after another and
// would stop at the first long-running server). Ctrl+C stops everything.
import { spawn } from 'node:child_process';

const targets = ['@meditrust/backend', '@meditrust/doctor', '@meditrust/vault', '@meditrust/pharmacy',
  '@meditrust/regulator', '@meditrust/verify-web', '@meditrust/lab'];
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const kids = targets.map((w) => {
  const c = spawn(npm, ['run', 'dev', '-w', w], { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const tag = `[${w.replace('@meditrust/', '')}]`.padEnd(13);
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `${tag} `)));
  return c;
});
const stop = () => { for (const k of kids) k.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
