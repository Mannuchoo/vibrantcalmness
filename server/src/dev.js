import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import dotenv from "dotenv";
import pg from "pg";
import { spawn } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
dotenv.config({ path: path.join(root, "server", ".env") });

const { Client, Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const database = process.env.PGDATABASE ||
  (databaseUrl ? decodeURIComponent(new URL(databaseUrl).pathname.slice(1)) : "vibrantcalmness");

async function initializeDatabase() {
  if (!databaseUrl && !process.env.PGHOST) {
    throw new Error("Set DATABASE_URL or PGHOST/PGUSER/PGPASSWORD to connect to PostgreSQL.");
  }

  if (databaseUrl) {
    const maintenanceUrl = new URL(databaseUrl);
    maintenanceUrl.pathname = "/postgres";
    const client = new Client({ connectionString: maintenanceUrl.toString() });
    await client.connect();
    try {
      await client.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
      console.log(`Created PostgreSQL database "${database}".`);
    } catch (error) {
      if (error.code !== "42P04") throw error;
    } finally {
      await client.end();
    }
  } else {
    const client = new Client({ database: "postgres" });
    await client.connect();
    try {
      await client.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
      console.log(`Created PostgreSQL database "${database}".`);
    } catch (error) {
      if (error.code !== "42P04") throw error;
    } finally {
      await client.end();
    }
  }

  const pool = new Pool(databaseUrl
    ? { connectionString: databaseUrl }
    : { database });
  try {
    const sql = await readFile(path.join(root, "server", "db", "database.sql"), "utf8");
    await pool.query(sql);
  } finally {
    await pool.end();
  }
  console.log("Applied server/db/database.sql.");
}

await initializeDatabase();
if (process.argv.includes("--db-only")) process.exit(0);

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Run this launcher with `npm run dev` so npm can start the frontend.");
const clientProcess = spawn(process.execPath, [npmCli, "run", "dev", "--prefix", "client"], {
  cwd: root,
  env: { ...process.env, PORT: process.env.CLIENT_PORT || "3000" },
  stdio: "inherit",
});
const serverProcess = spawn(process.execPath, ["src/index.js"], {
  cwd: path.join(root, "server"),
  stdio: "inherit",
});

function stop(code = 0) {
  clientProcess.kill();
  serverProcess.kill();
  process.exit(code);
}
clientProcess.on("exit", (code) => stop(code || 0));
serverProcess.on("exit", (code) => stop(code || 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
