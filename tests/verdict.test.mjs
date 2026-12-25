import test from "node:test";
import assert from "node:assert/strict";
import { sameYear, inOrder, plan } from "../src/verdict.mjs";

const P = (id, rules) => ({ id, rules });
const no = (kind, on) => ({ kind, on, ko: "k", en: "e", page: 1 });

test("same year: a ban written on one side only still blocks, and says which side", () => {
  const a = P("a", []), b = P("b", [no("year_no", { a: "A" })]);
  const v = sameYear("a", "b", { a, b });
  assert.equal(v.answer, "no");
  assert.deepEqual(v.receipts.map((r) => r.from), ["b"]);
  assert.deepEqual(v.silent, ["a"]);
});
test("same year: general ban against explicit permission is a question for the agency, not a yes", () => {
  const a = P("a", [no("year_all")]), b = P("b", [no("year_yes")]);
  assert.equal(sameYear("a", "b", { a, b }).answer, "ask");
});
test("same year: both allow is a yes; nothing written is not a yes", () => {
  assert.equal(sameYear("a", "b", { a: P("a", [no("year_yes")]), b: P("b", [no("year_yes")]) }).answer, "yes");
  assert.equal(sameYear("a", "b", { a: P("a", []), b: P("b", []) }).answer, "silent");
});
test("a site that was not asked never turns into a yes", () => {
  const a = P("a", [no("year_yes")]);
  assert.equal(sameYear("a", "b", { a }).answer, "unchecked");
  assert.deepEqual(sameYear("a", "b", { a }).missing, ["b"]);
  assert.equal(inOrder("a", "b", { a }).answer, "unchecked");
  assert.equal(sameYear("a", "b", { a: P("a", [no("year_no", { b: "B" })]) }).answer, "no");
});
test("in order: only the later programme's notice decides, so order can flip the answer", () => {
  const a = P("a", [no("past_no", { b: "B" })]), b = P("b", [{ ...no("other_year") }]);
  assert.equal(inOrder("a", "b", { a, b }).answer, "yes");
  assert.equal(inOrder("b", "a", { a, b }).answer, "no");
});
test("in order: a named rule beats the notice's general other-year rule, and a condition is kept", () => {
  const b = P("b", [no("other_year"), { ...no("past_if", { a: "A" }), cond: "c" }]);
  const v = inOrder("a", "b", { a: P("a", []), b });
  assert.equal(v.answer, "depends"); assert.equal(v.cond, "c");
  const y = P("b", [{ ...no("past_yes", { a: "A" }), cond: "ended" }]);
  assert.equal(inOrder("a", "b", { a: P("a", []), b: y }).answer, "depends");
});
test("plan finds the one order that works", () => {
  const a = P("a", [no("past_no", { b: "B", c: "C" })]), b = P("b", [no("other_year"), no("past_no", { c: "C" })]), c = P("c", [no("other_year")]);
  const r = plan([], ["c", "a", "b"], { a, b, c });
  assert.deepEqual(r.best.order, ["a", "b", "c"]); assert.equal(r.workable, 1); assert.equal(r.tried, 6);
});
test("plan counts what you already hold, and applies the three-agreement cap", () => {
  const x = P("x", [no("other_year"), { ...no("cap", { a: "A", b: "B", c: "C" }), max: 2 }]);
  const rules = { x, a: P("a", [no("other_year")]), b: P("b", [no("other_year")]), c: P("c", [no("other_year")]) };
  assert.equal(plan(["a", "b"], ["x"], rules).workable, 1);
  const r = plan(["a", "b", "c"], ["x"], rules);
  assert.equal(r.workable, 0); assert.deepEqual(r.dropped, ["x"]);
});
test("plan with no full order keeps the largest set that works and names what it dropped", () => {
  const a = P("a", [no("past_no", { b: "B" })]), b = P("b", [no("past_no", { a: "A" })]);
  const r = plan([], ["a", "b"], { a, b });
  assert.equal(r.workable, 0); assert.equal(r.best.order.length, 1); assert.equal(r.dropped.length, 1);
});

test("same year: an exclusion that reaches only its own list is neither a ban nor a yes", () => {
  const a = { id: "a", rules: [{ kind: "year_scope", ko: "k", en: "e", page: 1, scope: "global programmes only" }] };
  const b = { id: "b", rules: [] };
  const v = sameYear("a", "b", { a, b });
  assert.equal(v.answer, "silent");
  assert.deepEqual(v.receipts.map((r) => r.kind), ["year_scope"]);
});
test("same year: a notice that permits anything off its list is a permission, and needs the other side too", () => {
  const off = { kind: "year_listed_only", ko: "k", en: "e", page: 1, scope: "the list on page 16" };
  const a = { id: "a", rules: [off] };
  assert.equal(sameYear("a", "b", { a, b: { id: "b", rules: [] } }).answer, "silent");
  assert.equal(sameYear("a", "b", { a, b: { id: "b", rules: [off] } }).answer, "yes");
  assert.equal(sameYear("a", "b", { a, b: { id: "b", rules: [{ kind: "year_all", ko: "k", en: "e", page: 1 }] } }).answer, "ask");
  assert.equal(sameYear("a", "b", { a, b: { id: "b", rules: [{ kind: "year_no", on: { a: "A" }, ko: "k", en: "e", page: 1 }] } }).answer, "no");
});
