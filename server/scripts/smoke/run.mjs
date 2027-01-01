// Runs the API smoke checks against a throwaway database:
//   1. creates an empty `derby_smoke` database on the PostgreSQL server in dev.env
//   2. applies migrations, builds the server, and starts it on SMOKE_PORT (default 3005)
//   3. runs checks.mjs
//   4. stops the server and drops the database, even if a check fails
// It never connects to the database named in dev.env.
// Usage (from server/): npm run smoke
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { runChecks } from './checks.mjs';

const SMOKE_DB = 'derby_smoke';
const PORT = process.env.SMOKE_PORT ?? '3005';
const BASE = `http://localhost:${PORT}`;

// dev.env uses ${VAR} references, e.g. DATABASE_URL built from DATABASE_USER.
function readEnvFile(path) {
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
    env[m[1]] = value.replace(
      /\$\{(\w+)\}/g,
      (_, name) => env[name] ?? process.env[name] ?? '',
    );
  }
  return env;
}

function withDatabase(url, name) {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
}

// npx is a .cmd script on Windows, which needs a shell. Commands are fixed
// strings; secrets go through the environment, never the command line.
function npx(command, env, input) {
  const r = spawnSync(`npx ${command}`, {
    env,
    input,
    stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    shell: true,
  });
  if (r.status !== 0) {
    throw new Error(`npx ${command} failed:\n${r.stdout}\n${r.stderr}`);
  }
}

if (!existsSync('dev.env')) {
  console.error(
    'dev.env not found. Run from server/ after following the setup in CLAUDE.md.',
  );
  process.exit(1);
}
const devEnv = readEnvFile('dev.env');
if (
  !devEnv.DATABASE_URL ||
  !devEnv.API_BEARER_TOKEN ||
  !devEnv.ORGANIZER_TOKEN
) {
  console.error(
    'dev.env needs DATABASE_URL, API_BEARER_TOKEN and ORGANIZER_TOKEN.',
  );
  process.exit(1);
}
if (new URL(devEnv.DATABASE_URL).pathname === `/${SMOKE_DB}`) {
  console.error(
    `dev.env points at ${SMOKE_DB}, which this script drops. Use a different database for development.`,
  );
  process.exit(1);
}

const smokeUrl = withDatabase(devEnv.DATABASE_URL, SMOKE_DB);
const adminUrl = withDatabase(devEnv.DATABASE_URL, 'postgres');
const baseEnv = { ...process.env, ...devEnv };
// Never let the smoke test reach a real photo store.
delete baseEnv.BLOB_STORE_ID;
delete baseEnv.BLOB_READ_WRITE_TOKEN;

function dropDatabase() {
  npx(
    'prisma db execute --stdin --schema prisma/schema.prisma',
    { ...baseEnv, DATABASE_URL: adminUrl },
    `DROP DATABASE IF EXISTS "${SMOKE_DB}" WITH (FORCE);`,
  );
}

let server;
let serverLog = '';
async function cleanUp() {
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise((resolve) => server.once('exit', resolve));
  }
  try {
    dropDatabase();
  } catch (error) {
    console.error(
      `Could not drop ${SMOKE_DB}; drop it by hand.\n${error.message}`,
    );
  }
}
process.on('SIGINT', () => {
  void cleanUp().then(() => process.exit(130));
});

async function waitForServer() {
  for (let i = 0; i < 90; i++) {
    if (server.exitCode !== null)
      throw new Error(`Server exited during startup:\n${serverLog}`);
    try {
      await fetch(`${BASE}/api`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error(`Server did not start within 90 seconds:\n${serverLog}`);
}

let failed = 0;
try {
  console.log(`Creating ${SMOKE_DB} and applying migrations...`);
  dropDatabase();
  npx('prisma migrate deploy', { ...baseEnv, DATABASE_URL: smokeUrl });

  console.log('Building the server...');
  npx('nest build', baseEnv);

  console.log(`Starting the server on port ${PORT}...`);
  server = spawn(process.execPath, ['dist/src/main.js'], {
    env: { ...baseEnv, DATABASE_URL: smokeUrl, PORT, NODE_ENV: 'dev' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Keep the last part of the log to show if startup fails.
  const keep = (chunk) => (serverLog = (serverLog + chunk).slice(-4000));
  server.stdout.on('data', keep);
  server.stderr.on('data', keep);
  await waitForServer();

  console.log('Running checks...\n');
  // Lets a check change the smoke database directly, e.g. to force a failure
  // the API can't produce on its own. Only ever runs against derby_smoke.
  const sql = (statement) =>
    npx(
      'prisma db execute --stdin --schema prisma/schema.prisma',
      { ...baseEnv, DATABASE_URL: smokeUrl },
      statement,
    );
  // Runs one of the server's ts-node scripts (e.g. load-db.ts) against the
  // smoke database. Resolves to false instead of throwing, so a failing script
  // is reported as a failed check. Arguments are fixed strings from checks.mjs.
  // Async on purpose: ts-node takes several seconds to start, and blocking
  // that long lets the server close fetch's idle keep-alive connection
  // unnoticed, so the next API call fails with "fetch failed".
  const script = (name, ...args) =>
    new Promise((resolve) => {
      const child = spawn(`npx ts-node scripts/${name} ${args.join(' ')}`, {
        env: { ...baseEnv, DATABASE_URL: smokeUrl },
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: true,
      });
      let output = '';
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
      child.on('close', (code) => {
        if (code !== 0)
          console.log(`      ${name} failed:
${output}`);
        resolve(code === 0);
      });
    });
  const results = await runChecks(
    BASE,
    {
      participant: devEnv.API_BEARER_TOKEN,
      organizer: devEnv.ORGANIZER_TOKEN,
    },
    { sql, script },
  );
  failed = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  failed = 1;
} finally {
  await cleanUp();
}
process.exit(failed ? 1 : 0);
