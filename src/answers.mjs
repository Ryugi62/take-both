// Everything the page and the agent show for one set of choices. Pure: choices and collected clauses in, answers out.
import { inOrder, plan, sameYear } from "./verdict.mjs";
import { LABEL, askLine, inOrderText, notCheckedText, planText, sameYearText } from "./words.mjs";

const KINDS = ["past_no", "past_if", "past_yes", "other_year", "year_no", "year_all", "year_scope", "year_listed_only", "year_yes", "cap"];
const SOURCE = "https://www.k-startup.go.kr/";
const text = (v, max = 1200) => typeof v === "string" && v.length > 0 && v.length <= max;
const optional = (v) => v === undefined || text(v);
const pageNo = (v) => Number.isInteger(v) && v > 0 && v < 1000;

/**
 * A desk is another site, so its reply is checked before it counts as a clause.
 * Returns {id: {rules, notice}} for the programmes that desk owns and was asked about; throws on anything malformed.
 */
export function readReply(reply, deskId, asked, catalogue) {
  const out = {};
  if (!Array.isArray(reply?.programmes)) throw new Error("The desk's reply has no programmes.");
  for (const p of reply.programmes) {
    const known = catalogue.find((c) => c.id === p?.id);
    if (!known || known.site !== deskId || !asked.includes(p.id)) continue;
    if (!text(p.notice?.title) || !text(p.notice?.date, 10) || !String(p.notice?.url).startsWith(SOURCE)) throw new Error(`No source notice for ${p.id}.`);
    if (!Array.isArray(p.rules) || !p.rules.length || p.rules.length > 40) throw new Error(`No clauses for ${p.id}.`);
    for (const r of p.rules) {
      const on = r.on === undefined ? {} : r.on;
      const fine = KINDS.includes(r.kind) && text(r.ko) && text(r.en) && pageNo(r.page) && (r.listPage === undefined || pageNo(r.listPage))
        && (r.paper === undefined || pageNo(r.paper)) && (r.paperList === undefined || pageNo(r.paperList))
        && optional(r.cond) && optional(r.helps) && optional(r.scope)
        && (!["year_scope", "year_listed_only"].includes(r.kind) || text(r.scope)) && on && typeof on === "object" && Object.values(on).every((v) => text(v))
        && (r.kind !== "cap" || Number.isInteger(r.max));
      if (!fine) throw new Error(`Malformed clause for ${p.id}.`);
    }
    out[p.id] = { rules: p.rules, notice: p.notice };
  }
  return out;
}

/** Which desks must be asked: only those that own a programme the visitor wants. */
export function desksFor(want, catalogue) {
  const ids = {};
  for (const id of want) (ids[catalogue.find((c) => c.id === id).site] ||= []).push(id);
  return ids;
}

/** Programmes named in full in the visitor's own words. A small model sometimes drops one ("I'm an alumnus of ..."). */
export function namedIn(words, catalogue) {
  const said = String(words || "").toLowerCase();
  return catalogue.filter((c) => said.includes(c.en.toLowerCase()) || said.includes(c.ko)).map((c) => c.id);
}

/** The exact text sent to a desk. It carries programme names only, never what the visitor already had. */
export function requestText(ids, catalogue) {
  return `Exclusion rules for: ${ids.map((id) => catalogue.find((c) => c.id === id).en).join("; ")}`;
}

export function answers({ held, want, status = {} }, rules, catalogue, desks) {
  const row = (id) => catalogue.find((c) => c.id === id);
  const book = { rules, name: (id) => row(id).en, ko: (id) => row(id).ko, desk: (id) => `the ${desks[row(id).site].name}`,
    state: (id) => status[row(id).site] || "idle" };
  const withNotice = (receipts) => receipts.map((r) => ({ ...r, notice: rules[r.from].notice }));
  const pairs = [];
  want.forEach((a, i) => want.slice(i + 1).forEach((b) => {
    const r = sameYear(a, b, rules);
    pairs.push({ a, b, answer: r.answer, label: LABEL[r.answer], text: sameYearText(a, b, r, book), ask: askLine(a, b, r, book),
      // One side only is a finding about two notices, so it waits until both desks have answered.
      oneSided: r.answer === "no" && r.receipts.length === 1 && Boolean(rules[a] && rules[b]), receipts: withNotice(r.receipts) });
  }));
  const after = [];
  for (const first of held) for (const then of want) {
    const r = inOrder(first, then, rules);
    after.push({ first, then, answer: r.answer, label: LABEL[r.answer], text: inOrderText(first, then, r, book), receipts: withNotice(r.receipts) });
  }
  const found = want.length ? plan(held, want, rules) : null;
  const steps = (found?.best?.steps || []).map((s) => ({ id: s.id, checks: s.checks.map((c) => ({ first: c.first, answer: c.answer, text: inOrderText(c.first, s.id, c, book), receipts: withNotice(c.receipts) })) }));
  return {
    pairs, after,
    order: { text: found ? planText(held, want, found, book) : "", workable: found?.workable ?? 0, tried: found?.tried ?? 0, steps, dropped: found?.dropped ?? [] },
    notChecked: [...new Set(want.filter((id) => !rules[id]).map((id) => row(id).site))],
  };
}

/** The same answers as short lines, for the agent to pass on. */
export function answerLines(result, catalogue) {
  const en = (id) => catalogue.find((c) => c.id === id).en;
  return {
    sameYear: result.pairs.map((p) => `${en(p.a)} + ${en(p.b)}: ${p.label.toUpperCase()}. ${p.text}${p.ask ? ` Question for the agency: ${p.ask}` : ""}`),
    afterEarlier: result.after.map((p) => `${en(p.first)} earlier, then ${en(p.then)}: ${p.label.toUpperCase()}. ${p.text}`),
    order: result.order.text,
  };
}

/**
 * The assistant's reply, written here and not by the model: small models read a No and still say "you can take both".
 * It starts with what was understood, so a misread choice is easy to spot.
 */
export function replyText({ held, want, status = {} }, result, catalogue, desks) {
  const names = (ids) => ids.map((id) => catalogue.find((c) => c.id === id).en).join(", ");
  const lines = answerLines(result, catalogue);
  const book = { desk: (site) => `the ${desks[site].name}`, state: (site) => status[site] || "idle" };
  return [
    `I read this as: ${held.length ? `you signed ${names(held)} in an earlier year; ` : ""}${want.length > 1 ? "this year or next, you want" : "now you want"} ${names(want)}.`,
    ...lines.sameYear, ...lines.afterEarlier, lines.order,
    result.notChecked.length ? notCheckedText(result.notChecked, book) : "",
    "This answer is worked out from the notices, not written by the AI. The receipts are on the page. The agency decides.",
  ].filter(Boolean).join("\n\n");
}
