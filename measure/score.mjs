// Scores a results file. Usage: node measure/score.mjs dev|final measure/results/<file>.json ...
import { readFileSync } from "node:fs";
const questions = JSON.parse(readFileSync(new URL(`questions-${process.argv[2]}.json`, import.meta.url)));
const group = (a) => (["ask", "silent"].includes(a) ? "open" : a);
for (const file of process.argv.slice(3)) {
  const { model, seconds, rows } = JSON.parse(readFileSync(file));
  const of = (n) => questions.find((q) => q.n === n);
  const table = {};
  for (const way of ["one", "both", "site"]) {
    const share = (list, test) => `${list.filter(test).length}/${list.length}`;
    const right = (r) => r[way].answer === group(of(r.n).gold);
    const no = rows.filter((r) => of(r.n).gold === "no");
    table[way] = {
      right: share(rows, right), "bans found": share(no, right), "one-sided bans found": share(rows.filter((r) => of(r.n).oneSided), right),
      "said yes to a ban": share(no, (r) => r[way].answer === "yes"), "false ban": share(rows.filter((r) => of(r.n).gold !== "no"), (r) => r[way].answer === "no"),
      "no answer": share(rows, (r) => r[way].answer === null), errors: share(rows, (r) => r[way].error),
    };
  }
  console.log(`${model}, ${rows.length} questions, ${seconds} s`); console.table(table);
  // The worst kind of miss: a same-year ban read as earlier funding, so the page answers a different question, and kindly.
  const kind = rows.filter((r) => { const q = of(r.n); return q.kind === "same" && q.gold === "no" && r.site.answer === null && r.site.shown?.after?.some((p) => q.ids.includes(p.first) && q.ids.includes(p.then) && ["yes", "depends"].includes(p.answer)); });
  const settled = rows.filter((r) => group(of(r.n).gold) !== "open");
  console.log("only questions the notices settle:", ["one", "both", "site"].map((w) => `${w} ${settled.filter((r) => r[w].answer === of(r.n).gold).length}/${settled.length}`).join(", "));
  console.log("site: same-year ban shown as fine after earlier funding", kind.length);
  console.log("site: choices filled right", rows.filter((r) => r.site.choices_right).length, "| final reply carries the page's label", rows.filter((r) => r.site.said_label).length);
}
