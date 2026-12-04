// Runs a command with .env.local loaded (Prisma's CLI reads only .env).
import { config } from 'dotenv';
import { spawnSync } from 'node:child_process';
config({ path: '.env.local', quiet: true });
config({ quiet: true });
const [cmd, ...args] = process.argv.slice(2);
const r = spawnSync(`npx ${cmd}`, args, { stdio: 'inherit', shell: true, env: process.env });
process.exit(r.status ?? 1);
