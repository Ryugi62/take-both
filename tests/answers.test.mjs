import test from "node:test";
import assert from "node:assert/strict";
import { PROGRAMMES, SITES } from "../data/notices.mjs";
import { answers, answerLines, desksFor, namedIn, readReply, requestText } from "../src/answers.mjs";

const all = Object.fromEntries(PROGRAMMES.map((p) => [p.id, { rules: p.rules, notice: p.notice }]));
const only = (...ids) => Object.fromEntries(ids.map((id) => [id, all[id]]));
const go = (held, want, rules = all, status = {}) => answers({ held, want, status }, rules, PROGRAMMES, SITES);

test("a ban written on one side only says which notice, and that the other never mentions it", () => {
  const [p] = go([], ["pre", "local"]).pairs;
  assert.equal(p.answer, "no");
  assert.equal(p.oneSided, true);
  assert.match(p.text, /Only the Local Business Growth notice names/);
  assert.match(p.text, /exclusions in the Pre-Startup Package notice never name Local Business Growth/);
  assert.equal(p.receipts[0].notice.sn, "176939");
  assert.equal(p.receipts[0].listPage, 32);
});

test("asking only one desk never turns into a yes", () => {
  const [p] = go([], ["pre", "local"], only("pre")).pairs;
  assert.equal(p.answer, "unchecked");
  assert.match(p.text, /Small Business desk/);
  assert.equal(go([], ["pre", "local"], only("pre")).order.text, "");
});

test("one desk is enough for a no, and the unchecked side is still named", () => {
  const [p] = go([], ["pre", "local"], only("local")).pairs;
  assert.equal(p.answer, "no");
  assert.match(p.text, /was not checked/);
  assert.doesNotMatch(p.text, /never name/);
});

test("one side only is claimed after both desks answered, never before", () => {
  const [half] = go([], ["pre", "local"], only("local")).pairs;
  assert.equal(half.answer, "no");
  assert.equal(half.oneSided, false, "the Pre-Startup desk has not spoken yet");
  assert.equal(go([], ["pre", "local"]).pairs[0].oneSided, true);
});

test("a desk nobody asked, a desk you declined and a desk that failed are three different sentences", () => {
  const say = (status) => go([], ["pre", "local"], only("pre"), status).pairs[0].text;
  assert.match(say({}), /^The Small Business desk has not been asked yet\. That is not a yes\.$/);
  assert.match(say({ semas: "declined" }), /^You declined the Small Business desk\. That is not a yes\.$/);
  assert.match(say({ semas: "unreachable" }), /^The Small Business desk did not answer\. That is not a yes\.$/);
  assert.match(go(["pre"], ["local"], only("pre"), { semas: "declined" }).after[0].text, /^You declined the Small Business desk\./);
});

test("order search text", () => {
  assert.match(go([], ["youth", "restart", "pre"]).order.text, /1 of 6 orders works: Pre-Startup Package, then Youth Startup Academy, then Restart Package/);
  assert.match(go(["restart"], ["youth"]).after[0].text, /^No\./);
  assert.match(go(["restart"], ["youth"]).order.text, /None of these is open/);
});

test("every pair and every order has words and no undefined", () => {
  for (const a of PROGRAMMES) for (const b of PROGRAMMES) {
    const r = go([a.id], a.id === b.id ? [b.id] : [a.id, b.id]);
    const said = JSON.stringify(answerLines(r, PROGRAMMES));
    assert.doesNotMatch(said, /undefined|null|\bNaN\b/, `${a.id} ${b.id}`);
    for (const p of r.pairs) if (["ask", "silent"].includes(p.answer)) assert.match(p.ask, /same programme year\?$/);
  }
});

test("only desks that own a wanted programme are asked, and earlier funding is never in the text", () => {
  assert.deepEqual(desksFor(["youth", "local"], PROGRAMMES), { kosme: ["youth"], semas: ["local"] });
  assert.equal(requestText(["youth"], PROGRAMMES), "Exclusion rules for: Youth Startup Academy");
});

test("a request to any desk fits the 140 characters the consent card shows", () => {
  for (const site of Object.keys(SITES)) {
    const ids = PROGRAMMES.filter((p) => p.site === site).map((p) => p.id);
    assert.ok(requestText(ids, PROGRAMMES).length <= 140, `${site} ${requestText(ids, PROGRAMMES).length}`);
  }
});

test("a desk can speak only for its own programmes, with a source, and malformed clauses are refused", () => {
  const reply = { programmes: [all.local, all.pre].map((x, i) => ({ id: ["local", "pre"][i], ...x })) };
  assert.deepEqual(Object.keys(readReply(reply, "semas", ["local", "pre"], PROGRAMMES)), ["local"]);
  const bad = structuredClone(reply); bad.programmes[0].rules[0].page = "4";
  assert.throws(() => readReply(bad, "semas", ["local"], PROGRAMMES), /Malformed/);
  const noSource = structuredClone(reply); noSource.programmes[0].notice.url = "https://example.com";
  assert.throws(() => readReply(noSource, "semas", ["local"], PROGRAMMES), /source/);
  assert.throws(() => readReply({}, "semas", ["local"], PROGRAMMES));
});

test("programmes named in the visitor's words are found in English and Korean", () => {
  assert.deepEqual(namedIn("I'm an alumnus of the startup university. Can I go for the Scale-Up Package?", PROGRAMMES), ["scaleup", "univ"]);
  assert.deepEqual(namedIn("예비창업패키지 로컬기업 육성 동시에 가능?", PROGRAMMES), ["pre", "local"]);
  assert.deepEqual(namedIn(undefined, PROGRAMMES), []);
});
