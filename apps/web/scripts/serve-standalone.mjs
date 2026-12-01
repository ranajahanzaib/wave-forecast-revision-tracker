import { spawn } from "node:child_process";
import { cp, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standaloneDir = path.join(appDir, ".next/standalone/apps/web");
await mkdir(path.join(standaloneDir, ".next/static"), { recursive: true });
await cp(
  path.join(appDir, ".next/static"),
  path.join(standaloneDir, ".next/static"),
  { recursive: true, force: true },
);
await cp(path.join(appDir, "public"), path.join(standaloneDir, "public"), {
  recursive: true,
  force: true,
});

const server = spawn(process.execPath, ["server.js"], {
  cwd: standaloneDir,
  stdio: "inherit",
  env: process.env,
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.kill(signal));
server.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
