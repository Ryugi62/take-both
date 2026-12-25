// Writes 100 plain-language questions with the answer each one should get. Same seed, same questions.
// Mix: every one-sided ban, other bans, pairs the notices leave open, and earlier-then-now questions.
import { writeFileSync } from "node:fs";
import { PROGRAMMES } from "../data/notices.mjs";
import { inOrder, sameYear } from "../src/verdict.mjs";

// dev: used while writing the prompt. final: other wordings and other pairs, asked once after the prompt was fixed.
const SET = process.argv[2] === "final" ? "final" : "dev";
let seed = SET === "final" ? 7102027 : 20261225;
const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const shuffle = (list) => list.map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const rules = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p]));

const SAME = { dev: {
  en: [
    "Can I take the {a} and the {b} in the same year?",
    "I got into the {a} for this year. Can I also sign the {b} this year?",
    "We are thinking of applying to {a} and {b} together. Is it fine to run both this year?",
    "My company wants both {a} and {b} this year, is that allowed?",
    "both {a} + {b} this year ok?",
    "Is there any rule against doing {b} while I do {a} in the same programme year?",
    "A friend told me nobody checks. Can one founder sign {a} and {b} this year?",
  ],
  ko: ["올해 {a}랑 {b} 둘 다 받을 수 있나요?", "{a} 이번에 선정됐는데 {b}도 같은 해에 협약해도 되나요?", "{a} {b} 동시에 가능?"],
}, final: {
  en: [
    "We just won the {a}. The {b} call closes next week, should we still sign it if we get it this year?",
    "Would the {a} and the {b} cancel each other out if I sign both agreements this year?",
    "Accepted to two at once: {a} and {b}. Do I have to drop one?",
    "I'm currently running the {a}. The {b} looks great too, can I add it before December?",
    "Do {a} and {b} go together in one programme year?",
    "An advisor says to stack {b} on top of our current {a}. Allowed?",
  ],
  ko: ["지금 {a} 하고 있는데 {b}까지 같이 해도 돼요?", "{a}하고 {b} 둘 다 붙었어요. 하나 포기해야 하나요?", "올해 {a} 받는 회사가 {b}도 협약할 수 있는지 궁금합니다"],
} }[SET];
const AFTER = { dev: {
  en: [
    "I finished the {a} last year. Can I take the {b} now?",
    "We signed the {a} two years ago and it is over. Is the {b} still open to us?",
    "Had {a} before, want {b} next. Any problem?",
    "If my company already received the {a} in an earlier year, does that shut us out of the {b}?",
    "Next I'd like to do the {b}. I did the {a} in 2024.",
  ],
  ko: ["작년에 {a} 끝냈는데 {b} 신청할 수 있어요?", "예전에 {a} 받은 적 있으면 {b}는 못 받나요?"],
}, final: {
  en: [
    "Back in 2023 we completed the {a}. Would the {b} take us this time?",
    "Our {a} agreement ended last December. Are we still eligible for the {b}?",
    "I'm an alumnus of the {a}. Can I go for the {b}?",
    "Does having used the {a} two years back block me from the {b}?",
  ],
  ko: ["재작년에 {a} 수료했습니다. 이번에 {b} 지원해도 될까요?", "{a}는 작년에 협약 끝났고 이제 {b} 하려는데 괜찮나요?"],
} }[SET];

const same = [];
PROGRAMMES.forEach((a, i) => PROGRAMMES.slice(i + 1).forEach((b) => { const r = sameYear(a.id, b.id, rules); same.push({ kind: "same", ids: [a.id, b.id], gold: r.answer, oneSided: r.answer === "no" && r.receipts.length === 1 }); }));
const after = [];
for (const a of PROGRAMMES) for (const b of PROGRAMMES) if (a !== b) after.push({ kind: "after", ids: [a.id, b.id], gold: inOrder(a.id, b.id, rules).answer, oneSided: false });

const take = (list, test, count) => shuffle(list.filter(test)).slice(0, count);
const chosen = [
  ...take(same, (q) => q.oneSided, 16), ...take(same, (q) => q.gold === "no" && !q.oneSided, 19), ...take(same, (q) => q.gold === "ask", 18), ...take(same, (q) => q.gold === "silent", 2),
  ...take(after, (q) => q.gold === "no", 12), ...take(after, (q) => q.gold === "depends", 13), ...take(after, (q) => q.gold === "yes", 12), ...take(after, (q) => q.gold === "silent", 8),
];
const questions = shuffle(chosen).map((q, i) => {
  const lang = i % 10 < 3 ? "ko" : "en";
  const ids = q.kind === "same" && random() < 0.5 ? [...q.ids].reverse() : q.ids;
  const forms = (q.kind === "same" ? SAME : AFTER)[lang];
  const [a, b] = ids.map((id) => rules[id][lang]);
  return { n: i + 1, ...q, ids, lang, text: forms[Math.floor(random() * forms.length)].replace("{a}", a).replace("{b}", b) };
});
writeFileSync(new URL(`questions-${SET}.json`, import.meta.url), `${JSON.stringify(questions, null, 1)}\n`);
const count = (key) => questions.reduce((m, q) => ({ ...m, [q[key]]: (m[q[key]] || 0) + 1 }), {});
console.log(questions.length, count("gold"), count("kind"), count("lang"), new Set(questions.map((q) => q.text)).size, "different texts");
