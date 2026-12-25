// Turns the clauses that agency sites returned into answers. No model, no page, no network here.
// Answers: no | depends | yes | ask | silent | unchecked. Only an explicit sentence gives "yes".

const receipt = (from, about, rule) => ({
  from, about, kind: rule.kind, ko: rule.ko, en: rule.en, page: rule.page,
  line: rule.on?.[about], listPage: rule.listPage, paper: rule.paper, paperList: rule.paperList, cond: rule.cond, helps: rule.helps, scope: rule.scope,
});
const named = (programme, kind, other) => (programme?.rules || []).find((r) => r.kind === kind && r.on?.[other]);
const general = (programme, kind) => (programme?.rules || []).find((r) => r.kind === kind);

/** Can `a` and `b` be signed in the same programme year? Either notice can block it. */
export function sameYear(a, b, rules) {
  const sides = [[a, b], [b, a]];
  const missing = sides.filter(([me]) => !rules[me]).map(([me]) => me);
  const bans = sides.map(([me, other]) => [me, other, named(rules[me], "year_no", other)]).filter((x) => x[2]);
  if (bans.length) {
    const banned = bans.map(([me]) => me);
    return {
      answer: "no", missing, receipts: bans.map(([me, other, r]) => receipt(me, other, r)),
      silent: sides.map(([me]) => me).filter((me) => rules[me] && !banned.includes(me)),
    };
  }
  if (missing.length) return { answer: "unchecked", missing, receipts: [], silent: [] };
  // A notice can say four things about same-year funding it never names: nothing, a general bar,
  // a bar that reaches only its own closed list, or a permission for anything off that list.
  const said = sides.map(([me, other]) => {
    const r = general(rules[me], "year_yes") || general(rules[me], "year_listed_only")
      || general(rules[me], "year_all") || general(rules[me], "year_scope");
    return r ? receipt(me, other, r) : null;
  });
  const receipts = said.filter(Boolean);
  const allows = (r) => r.kind === "year_yes" || r.kind === "year_listed_only";
  let answer = "silent";
  if (receipts.some((r) => r.kind === "year_all")) answer = "ask";
  else if (receipts.length === 2 && receipts.every(allows)) answer = "yes";
  // A notice whose exclusion reaches only its own list, and a notice that permits everything off its
  // list, have both said something: neither is a side that stayed silent.
  return { answer, missing, receipts, silent: sides.map(([me]) => me).filter((_, i) => !said[i]) };
}

/** `first` was signed in an earlier programme year. Can `then` be taken? Only `then`'s notice decides. */
export function inOrder(first, then, rules) {
  const programme = rules[then];
  if (!programme) return { answer: "unchecked", missing: [then], receipts: [], silent: [] };
  const found = named(programme, "past_no", first) || named(programme, "past_if", first)
    || named(programme, "past_yes", first) || general(programme, "other_year");
  if (!found) return { answer: "silent", missing: [], receipts: [], silent: [then] };
  let answer = "yes";
  if (found.kind === "past_no") answer = "no";
  else if (found.kind === "past_if" || found.cond) answer = "depends";
  return { answer, cond: found.cond, helps: found.helps, missing: [], silent: [], receipts: [receipt(then, first, found)] };
}

/** Too many earlier agreements for `then`? Returns the receipt of the cap that is hit, or null. */
export function capHit(held, then, rules) {
  const cap = general(rules[then], "cap");
  if (!cap) return null;
  const counted = held.filter((id) => cap.on[id]);
  return counted.length > cap.max ? { ...receipt(then, counted[0], cap), counted } : null;
}

const COST = { yes: 0, depends: 1, silent: 2, ask: 2, unchecked: 3 };

function walk(held, order, rules) {
  const past = [...held], steps = [];
  let cost = 0;
  for (const id of order) {
    const checks = past.map((p) => ({ first: p, ...inOrder(p, id, rules) }));
    const cap = capHit(past, id, rules);
    if (cap || checks.some((c) => c.answer === "no")) return { ok: false, at: id, checks, cap };
    cost += checks.reduce((sum, c) => sum + COST[c.answer], 0);
    steps.push({ id, checks });
    past.push(id);
  }
  return { ok: true, order, steps, cost };
}

function* permutations(list) {
  if (list.length < 2) { yield list; return; }
  for (let i = 0; i < list.length; i += 1) {
    for (const rest of permutations([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest];
  }
}
function* subsets(list, size, from = 0) {
  if (!size) { yield []; return; }
  for (let i = from; i <= list.length - size; i += 1) for (const rest of subsets(list, size - 1, i + 1)) yield [list[i], ...rest];
}

/** One programme a year: which orders of `want` work after `held`? Falls back to the largest set that works. */
export function plan(held, want, rules) {
  if (want.length > 6) throw new RangeError("Pick six programmes or fewer.");
  let tried = 0, workable = 0;
  for (let size = want.length; size >= 1; size -= 1) {
    let best = null;
    for (const set of subsets(want, size)) {
      for (const order of permutations(set)) {
        const w = walk(held, order, rules);
        if (size === want.length) { tried += 1; if (w.ok) workable += 1; }
        if (w.ok && (!best || w.cost < best.cost)) best = w;
      }
    }
    if (best) return { best, tried, workable, dropped: want.filter((id) => !best.order.includes(id)) };
  }
  return { best: null, tried, workable, dropped: [...want] };
}
