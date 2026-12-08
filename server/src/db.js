import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.env") });

const { Pool, types } = pg;

// OID 1082 = DATE. Return dates as plain 'YYYY-MM-DD' strings instead of
// local-midnight JS Date objects, so they never shift a day when serialised
// to UTC in JSON responses.
types.setTypeParser(1082, (v) => v);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle Postgres client", err);
});

export const query = (text, params) => pool.query(text, params);
