// Puts dist/live on Vercel, one project per site. Usage: node scripts/build.mjs live && node scripts/deploy.mjs [site ...]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const live = JSON.parse(readFileSync(at("../sites/origins.json"), "utf8")).live;
const chosen = process.argv.slice(2);
for (const [id, url] of Object.entries(live)) {
  if (chosen.length && !chosen.includes(id)) continue;
  const cwd = at(`../dist/live/${id}`);
  const project = new URL(url).hostname.replace(".vercel.app", "");
  const run = (...args) => execFileSync("vercel", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  run("link", "--yes", "--project", project);
  console.log(id, run("deploy", "--prod", "--yes").trim().split("\n").at(-1));
}
