import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = neon(url);
const ddl = readFileSync("prisma/init.sql", "utf8");
const statements = ddl
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

async function main(): Promise<void> {
  let done = 0;
  for (const stmt of statements) {
    await sql(stmt + ";");
    done++;
    console.log(`OK (${done}/${statements.length}): ${stmt.split("\n")[0].slice(0, 60)}`);
  }
  console.log("DDL applied successfully");
}

main().catch((err) => {
  console.error("DDL failed:", err);
  process.exit(1);
});
