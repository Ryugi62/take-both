// The English a visitor reads for each answer. Built from the answer objects in verdict.mjs, never by a model.

export const LABEL = {
  no: "No", depends: "Depends", yes: "Yes", ask: "Ask them", silent: "Not written", unchecked: "Not checked",
};

const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Why a programme still has no clauses. A desk nobody asked, a desk the visitor declined and a desk
 * that failed to answer are three different things, and none of them is a yes.
 */
export function notCheckedText(ids, book) {
  const said = [];
  for (const desk of [...new Set(ids.map((id) => book.desk(id)))]) {
    const state = book.state(ids.find((id) => book.desk(id) === desk));
    said.push(state === "declined" ? `You declined ${desk}.`
      : state === "unreachable" ? `${up(desk)} did not answer.`
        : `${up(desk)} has not been asked yet.`);
  }
  return `${said.join(" ")} That is not a yes.`;
}

/**
 * How far the other notice's own same-year exclusion reaches, when it never names this programme.
 * A general bar, a bar that covers only a closed list, and a permission for anything off that list
 * are three different things, and saying "it bars other funding in general" for the last two is wrong.
 */
function reach(other, me, book) {
  const rules = book.rules[other]?.rules || [];
  const found = rules.find((r) => ["year_all", "year_scope", "year_listed_only"].includes(r.kind));
  if (!found) return "";
  if (found.kind === "year_all") return "; there is only a general line about other startup funding";
  if (found.kind === "year_listed_only") return `, and its list of what it bars (${found.scope}) does not either`;
  return `, and its general exclusion reaches only ${found.scope}`;
}

/** One or two sentences for a same-year pair. `book` gives name(id), desk(id) and rules[id]. */
export function sameYearText(a, b, result, book) {
  const both = `${book.name(a)} and ${book.name(b)}`;
  if (result.answer === "no") {
    const says = result.receipts.map((r) => r.from);
    if (says.length === 2) return `Not in the same year. Each notice names the other.`;
    const [me] = says;
    const other = me === a ? b : a;
    if (result.missing.includes(other)) return `Not in the same year. The ${book.name(me)} notice names ${book.name(other)}. The other notice was not checked.`;
    return `Not in the same year. Only the ${book.name(me)} notice names the other one. The exclusions in the ${book.name(other)} notice never name ${book.name(me)}${reach(other, me, book)}.`;
  }
  if (result.answer === "yes") return "Both notices allow same-year funding.";
  if (result.answer === "ask") {
    const from = result.receipts.filter((r) => r.kind === "year_all").map((r) => book.name(r.from));
    // A notice that allows it outright is half the answer, so it is said here and not only in the receipts.
    const permit = result.receipts.filter((r) => r.kind === "year_yes" || r.kind === "year_listed_only").map((r) => book.name(r.from));
    return `Neither notice names the other, but the ${list(from)} notice${from.length > 1 ? "s bar" : " bars"} other startup funding in general.`
      + `${permit.length ? ` The ${list(permit)} notice allows it.` : ""} Only the agency can say.`;
  }
  if (result.answer === "silent") {
    const permit = result.receipts.filter((r) => r.kind === "year_yes" || r.kind === "year_listed_only").map((r) => book.name(r.from));
    if (permit.length) {
      const quiet = [a, b].map(book.name).filter((nm) => !permit.includes(nm));
      return `The ${list(permit)} notice allows it. The ${list(quiet)} notice writes neither ban nor permission. That is not a yes.`;
    }
    return `Neither ban nor permission is written for ${both}. That is not a yes.`;
  }
  return notCheckedText(result.missing, book);
}

/** The question to send the agency when the notices do not settle it. */
export function askLine(a, b, result, book) {
  if (result.answer !== "ask" && result.answer !== "silent") return "";
  return `Can one company sign ${book.name(a)} (${book.ko(a)}) and ${book.name(b)} (${book.ko(b)}) in the same programme year?`;
}

/** One or two sentences for `then` after an earlier `first`. */
export function inOrderText(first, then, result, book) {
  const before = book.name(first), now = book.name(then);
  if (result.answer === "no") return first === then
    ? `No. The ${now} notice does not take people it already funded.`
    : `No. The ${now} notice shuts out anyone who ever signed ${before}.`;
  if (result.answer === "depends") return `It depends. ${result.cond}`;
  if (result.answer === "yes") return `Yes. The ${now} notice allows it.${result.helps ? ` ${result.helps}` : ""}`;
  if (result.answer === "silent") return `The ${now} notice says nothing about an earlier ${before}. That is not a yes.`;
  return notCheckedText([then], book);
}

/** What the order search found, or "" when nothing can be said yet. */
export function planText(held, want, result, book) {
  if (!want.length || want.some((id) => !book.rules[id])) return "";
  const names = (ids) => ids.map(book.name).join(", then ");
  const orders = `${result.workable} of ${result.tried} orders ${result.workable === 1 ? "works" : "work"}`;
  if (!result.best) return held.length ? "None of these is open to you after what you already had." : "None of these works.";
  if (result.dropped.length) return `No order covers all of them. The most you can take, one a year: ${names(result.best.order)}. Left out: ${list(result.dropped.map(book.name))}.`;
  if (want.length === 1) return "";
  if (result.workable === result.tried) return `One a year, no notice blocks any order.`;
  return `One a year, ${orders}: ${names(result.best.order)}${result.workable > 1 ? " is the clearest" : ""}.`;
}
