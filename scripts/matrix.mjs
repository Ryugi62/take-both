// Prints every pair, so a person can read the encoded rules against the notices.
import { PROGRAMMES } from "../data/notices.mjs";
import { sameYear, inOrder, plan } from "../src/verdict.mjs";
const R = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p])), ids = Object.keys(R), c = { no: "NO ", yes: "yes", depends: "if ", ask: "ask", silent: " . " };
const pad = (s) => s.padEnd(8);
console.log("SAME YEAR\n" + pad("") + ids.map(pad).join("")); let one = 0, noPairs = 0, pairs = 0, cross = 0; const t = {};
ids.forEach((a, i) => console.log(pad(a) + ids.map((b, j) => { if (a === b) return pad("-"); const v = sameYear(a, b, R);
  if (j > i) { pairs += 1; t[v.answer] = (t[v.answer] || 0) + 1; if (v.answer === "no") { noPairs += 1; if (v.receipts.length === 1) { one += 1; if (R[a].site !== R[b].site) cross += 1; } } }
  return pad(c[v.answer] + (v.answer === "no" ? v.receipts.length : "")); }).join("")));
console.log({ pairs, ...t, bannedByOnlyOneNotice: one, ofThoseAcrossAgencies: cross });
console.log("\nROW FIRST, THEN COLUMN (different years)\n" + pad("") + ids.map(pad).join("")); let flip = 0; const flips = [], u = {};
ids.forEach((a, i) => console.log(pad(a) + ids.map((b, j) => { const v = inOrder(a, b, R).answer; if (a !== b) u[v] = (u[v] || 0) + 1; if (j > i) { const w = inOrder(b, a, R).answer; if ((v === "no") !== (w === "no")) { flip += 1; flips.push(v === "no" ? `${b}>${a}` : `${a}>${b}`); } } return pad(c[v]); }).join("")));
console.log(u, { pairsWhereOrderFlipsTheAnswer: flip, workingOrder: flips.join(" ") });
for (const w of [["youth", "pre", "early", "restart"], ["pre", "youth", "restart"], ["pre", "early", "scaleup", "local", "kexport"], ["pre", "early", "youth"]]) { const r = plan([], w, R); console.log(w.join(), "->", r.best.order.join(" > "), `${r.workable}/${r.tried}`, "dropped", r.dropped.join() || "none", "cost", r.best.cost); }
