// Serves the five local sites on their own ports. Usage: node scripts/build.mjs local && node scripts/serve.mjs
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const origins = JSON.parse(readFileSync(at("../sites/origins.json"), "utf8")).local;
const running = Object.entries(origins).map(([id, url]) => spawn(process.execPath, [at("../vendor/agentify-website/scripts/serve_site.mjs"), at(`../dist/local/${id}`), "--port", new URL(url).port, "--open-as", "localhost"], { stdio: "inherit" }));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { running.forEach((p) => p.kill()); process.exit(); });
