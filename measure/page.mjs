// The page without a browser: one JSON request a line in, one JSON answer a line out.
import { createInterface } from "node:readline";
import { PROGRAMMES, SITES } from "./data/notices.mjs";
import { answerLines, answers, desksFor, namedIn, requestText } from "./src/answers.mjs";

const rules = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p]));
const known = (ids) => [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => rules[id]);
const names = (ids) => ids.map((id) => rules[id].en);
for await (const line of createInterface({ input: process.stdin })) {
  const { earlier = [], this_year: now = [], want: added = [], asked, words, reminded } = JSON.parse(line);
  const held = known(earlier).filter((id) => !known(now).includes(id)), want = known([...known(now), ...known(added)]);
  const desks = desksFor(want, PROGRAMMES);
  const askNow = Object.entries(desks).map(([d, ids]) => ({ tool: SITES[d].network, request: requestText(ids, PROGRAMMES) }));
  const heard = Object.fromEntries(want.filter((id) => (asked || []).includes(SITES[rules[id].site].network)).map((id) => [id, rules[id]]));
  const result = want.length && want.length <= 6 ? answers({ held, want }, heard, PROGRAMMES, SITES) : null;
  const dropped = namedIn(words, PROGRAMMES).filter((id) => ![...earlier, ...now, ...added].includes(id));
  console.log(JSON.stringify({
    reminded: Boolean(reminded || dropped.length),
    set: dropped.length && !reminded ? { ok: false, reason: `The visitor also named ${names(dropped).join(" and ")}. Call website_set_choices again with every programme they named, each in the list that fits.` }
      : !result ? { ok: false, reason: "No wanted programme was recognised. Ask the visitor which programmes they want." }
      : { ok: true, signedInAnEarlierYear: names(held), thisYearOrNext: names(want), askNow, then: "Call every tool in askNow with exactly that request, then call website_get_answers." },
    get: result ? { ok: true, ...answerLines(result, PROGRAMMES), notChecked: result.notChecked.map((d) => SITES[d].name), reminder: "These are 2026 rules. The agency decides. Receipts with the Korean sentences are on the page." }
      : { ok: false, reason: "Nothing is chosen yet. Call website_set_choices first." },
    page: result ? { held, want, pairs: result.pairs.map(({ a, b, answer }) => ({ a, b, answer })), after: result.after.map(({ first, then, answer }) => ({ first, then, answer })) } : null,
  }));
}
