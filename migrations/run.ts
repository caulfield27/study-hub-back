/**
 * Applies every migrations/*.sql file in name order.
 * The files are idempotent (IF NOT EXISTS), so re-running is safe.
 * Usage: npm run migrate
 */
import fs from "fs";
import path from "path";
import "../app/utils/getEnv";
import pool from "../app/db/database";

async function run() {
  const dir = __dirname;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await pool.query(sql);
    console.log(`applied ${file}`);
  }
}

run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
