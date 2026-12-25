// Writes the five sites to dist/<env>/<site>. Usage: node scripts/build.mjs local|live
// Each desk gets only its own notices. The main site gets names and addresses, no clauses.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROGRAMMES, SITES } from "../data/notices.mjs";
import { desk as deskNetwork, main as mainNetwork, manifest } from "./networks.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const env = process.argv[2] || "local";
const origins = JSON.parse(readFileSync(path.join(root, "sites/origins.json"), "utf8"))[env];
if (!origins) throw new Error(`No origins for "${env}" in sites/origins.json`);
const skill = path.join(root, "vendor/agentify-website");
const dist = path.join(root, "dist", env);
rmSync(dist, { recursive: true, force: true });

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const js = (names) => `// Written by scripts/build.mjs from data/notices.mjs.\n${Object.entries(names).map(([k, v]) => `export const ${k} = ${JSON.stringify(v, null, 2)};\n`).join("")}`;

function headers(network) {
  const open = ["agent-manifest.json", `${network}.network.json`, "links.json", "agent-mcp.json", ".well-known/(.*)"];
  return json({
    headers: [
      ...open.map((f) => ({ source: `/${f}`, headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] })),
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
      { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }] },
    ],
  });
}

function site(id, template, net, extra) {
  const out = path.join(dist, id);
  cpSync(path.join(root, "sites", template), out, { recursive: true });
  cpSync(path.join(skill, "runtime"), path.join(out, "runtime"), { recursive: true });
  cpSync(path.join(root, "sites/styles.css"), path.join(out, "styles.css"));
  cpSync(path.join(root, "sites/look.css"), path.join(out, "look.css"));
  cpSync(path.join(root, "sites/PublicSans.woff2"), path.join(out, "PublicSans.woff2"));
  cpSync(path.join(root, "src/mount.js"), path.join(out, "mount.js"));
  for (const [file, text] of Object.entries(extra)) { mkdirSync(path.dirname(path.join(out, file)), { recursive: true }); writeFileSync(path.join(out, file), text); }
  writeFileSync(path.join(out, `${net.name}.hocon`), json(net.hocon));
  writeFileSync(path.join(out, "agent-manifest.json"), json(manifest(net)));
  writeFileSync(path.join(out, "links.json"), json({ version: 1, networks: { [net.name]: {} } }));
  writeFileSync(path.join(out, "vercel.json"), headers(net.name));
  execFileSync(process.execPath, [path.join(skill, "scripts/build_network.mjs"), `${net.name}.hocon`, "--manifest", "agent-manifest.json"], { cwd: out, stdio: ["ignore", process.argv.includes("-v") ? "inherit" : "pipe", "inherit"] });
}

for (const [id, info] of Object.entries(SITES)) {
  const own = PROGRAMMES.filter((p) => p.site === id);
  const html = readFileSync(path.join(root, "sites/desk/index.html"), "utf8")
    .replaceAll("__NAME__", info.name).replaceAll("__AGENCY__", info.agency).replaceAll("__AGENCY_KO__", info.agencyKo).replaceAll("__MAIN__", origins.main);
  // Names only for the other agencies' programmes: a rule here can name one, and the clause lists
  // would otherwise be Korean only. No other agency's rules are shipped to a desk.
  const names = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p.en]));
  site(id, "desk", deskNetwork(info, own), { "desk-data.js": js({ DESK: info, NAMES: names, PROGRAMMES: own }), "index.html": html });
}

const desks = Object.fromEntries(Object.entries(SITES).map(([id, s]) => [id, { name: s.name, network: s.network, url: origins[id] }]));
const catalogue = PROGRAMMES.map(({ id, site: at, en, ko, who, pays }) => ({ id, site: at, en, ko, who, pays }));
site("main", "main", mainNetwork(desks, catalogue), {
  "catalogue.js": js({ DESKS: desks, CATALOGUE: catalogue }),
  ...Object.fromEntries(["answers.mjs", "verdict.mjs", "words.mjs"].map((f) => [f, readFileSync(path.join(root, "src", f), "utf8")])),
});
console.log(`Built 5 sites in dist/${env}`);
