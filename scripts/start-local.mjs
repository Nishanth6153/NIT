import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = process.cwd();
const databaseUrl = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/postgres?schema=public";
const appPort = process.env.PORT || "3001";
const database = await PGlite.create(".local-db");
await database.waitReady;
const server = new PGLiteSocketServer({ db: database, host: "127.0.0.1", port: 5432, maxConnections: 8 });

function run(script, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: root, env, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`${script} exited with code ${code ?? "unknown"}`)));
  });
}

let next;
let stopping = false;
async function stop(signal = "SIGINT") {
  if (stopping) return;
  stopping = true;
  if (next && next.exitCode === null) next.kill(signal);
  await server.stop().catch(() => undefined);
  await database.close().catch(() => undefined);
}
process.once("SIGINT", () => void stop("SIGINT"));
process.once("SIGTERM", () => void stop("SIGTERM"));

try {
  await server.start();
  const env = { ...process.env, DATABASE_URL: databaseUrl, SESSION_SECRET: process.env.SESSION_SECRET ?? randomBytes(32).toString("hex") };
  console.info("Applying database migrations and loading the demo data...");
  await run("node_modules/prisma/build/index.js", ["migrate", "deploy"], env);
  await run("node_modules/tsx/dist/cli.mjs", ["scripts/seed.ts"], env);
  console.info(`Starting the NIT app at http://localhost:${appPort}`);
  next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", appPort], { cwd: root, env, stdio: "inherit" });
  await new Promise((resolve, reject) => {
    next.once("error", reject);
    next.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Next.js exited with code ${code ?? "unknown"}`)));
  });
} catch (error) {
  console.error("Local app startup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await stop();
}
