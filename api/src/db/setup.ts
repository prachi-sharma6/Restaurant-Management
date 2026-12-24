/**
 * One-time setup for local development: creates a "dineflow" PostgreSQL user, its two
 * databases and api/.env, then adds the tables and sample data.
 *
 * PostgreSQL's admin password is only used to connect here. It is never saved.
 */
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import pg from 'pg';

const APP_USER = 'dineflow';
const DATABASES = ['dineflow', 'dineflow_test'];

const host = process.env.PGHOST ?? 'localhost';
const port = Number(process.env.PGPORT ?? 5432);
const adminUser = process.env.PGUSER ?? 'postgres';

function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const input = createInterface({
    input: process.stdin,
    output: silent,
    terminal: process.stdin.isTTY,
  });
  return new Promise((resolve, reject) => {
    let answered = false;
    input.once('line', (answer) => {
      answered = true;
      process.stdout.write('\n');
      input.close();
      resolve(answer);
    });
    input.once('close', () => {
      if (!answered) reject(new Error('Setup was cancelled. Nothing was changed.'));
    });
  });
}

function explain(error: unknown) {
  const code = (error as { code?: string }).code;
  if (code === '28P01') return `That password is not correct for "${adminUser}".`;
  if (code === 'ECONNREFUSED') return `PostgreSQL is not running at ${host}:${port}.`;
  return error instanceof Error ? error.message : String(error);
}

async function createUserAndDatabases() {
  const adminPassword = await askHidden(
    `PostgreSQL password for "${adminUser}" (it stays hidden while you type): `,
  );
  const admin = new pg.Client({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    database: 'postgres',
  });
  await admin.connect();

  try {
    const appPassword = randomBytes(24).toString('base64url');
    const user = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [
      APP_USER,
    ]);
    // CREATEDB lets Prisma make the temporary database it uses to check new migrations.
    await admin.query(
      `${user.rowCount ? 'ALTER' : 'CREATE'} ROLE ${APP_USER} ` +
        `WITH LOGIN CREATEDB PASSWORD ${admin.escapeLiteral(appPassword)}`,
    );

    for (const name of DATABASES) {
      const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [
        name,
      ]);
      if (!found.rowCount) await admin.query(`CREATE DATABASE ${name} OWNER ${APP_USER}`);
    }

    const address = `postgresql://${APP_USER}:${appPassword}@${host}:${port}`;
    const existing = existsSync('.env')
      ? `${readFileSync('.env', 'utf8').trimEnd()}\n`
      : '';
    writeFileSync(
      '.env',
      `${existing}DATABASE_URL=${address}/dineflow\n` +
        `TEST_DATABASE_URL=${address}/dineflow_test\n`,
      { mode: 0o600 },
    );
    console.log('Created the databases and saved their settings in api/.env.');
  } finally {
    await admin.end();
  }
}

try {
  const isConfigured =
    existsSync('.env') && /^DATABASE_URL=/m.test(readFileSync('.env', 'utf8'));
  if (isConfigured) {
    console.log('api/.env already has a database, so it will be used as it is.');
  } else {
    await createUserAndDatabases();
  }
  execSync('npx prisma generate', { stdio: 'inherit' });
  execSync('npm run db:migrate', { stdio: 'inherit' });
  execSync('npm run db:seed', { stdio: 'inherit' });
} catch (error) {
  console.error(`\nSetup did not finish. ${explain(error)}`);
  process.exitCode = 1;
}
