// The page: two lists of choices, the desks to ask, and the answers. Works without an AI key.
import { answers, answerLines, desksFor, namedIn, replyText, requestText } from "./answers.mjs";
import { CATALOGUE, DESKS } from "./catalogue.js";
import { Collector } from "./collector.js";
import { render } from "./view.js";

export const MAX_WANT = 6;
// Saving an AI key reloads the page, and so does a plain refresh. What was ticked is kept for
// the session, or the visitor comes back to an empty page and has to answer everything again.
const KEPT = "take-both-picks";
const keep = (held, want) => {
  try { sessionStorage.setItem(KEPT, JSON.stringify({ held, want })); } catch { /* a private window can refuse */ }
};
const kept = () => {
  try { return JSON.parse(sessionStorage.getItem(KEPT) || "{}"); } catch { return {}; }
};

export class App {
  static held = [];
  static want = [];
  static collector = new Collector({ desks: DESKS, catalogue: CATALOGUE, onChange: () => App.draw() });
  static asking = false;
  /** True once the assistant filled the choices from the visitor's own words. */
  static read = false;

  static needed() {
    const ids = App.want.filter((id) => !App.collector.rules[id]);
    return desksFor(ids, CATALOGUE);
  }

  static result() { return answers({ held: App.held, want: App.want, status: App.collector.status }, App.collector.rules, CATALOGUE, DESKS); }

  static draw() { if (typeof document !== "undefined") render(App); }

  /** Replace the choices. Used by the page and by the assistant. */
  static choose({ held = [], want = [] }) {
    const known = (ids) => [...new Set(ids)].filter((id) => CATALOGUE.some((c) => c.id === id));
    const wanted = known(want);
    if (wanted.length > MAX_WANT) return { ok: false, reason: `Pick at most ${MAX_WANT} programmes you want.` };
    App.held = known(held);
    App.want = wanted;
    keep(App.held, App.want);
    App.draw();
    return { ok: true };
  }

  /** Names the visitor wrote that are in none of the given choices. */
  static unused(ids) { return namedIn(App.words, CATALOGUE).filter((id) => !ids.includes(id)).map((id) => CATALOGUE.find((c) => c.id === id).en); }

  /**
   * The page promises that earlier funding stays on it and that only wanted programmes are asked about.
   * A model does not always keep to that, so the page holds it to the choices. Before this turn's
   * words have filled them nobody knows what is needed, so the assistant may not ask any desk yet.
   */
  static mayAsk(desk, text, byAssistant) {
    if (byAssistant && !App.chosenThisTurn) return false;
    return desk in App.needed() && !namedIn(text, CATALOGUE).some((id) => App.held.includes(id) && !App.want.includes(id));
  }

  /** Ask every desk that is still needed, one after another. */
  static async askDesks() {
    if (App.asking) return;
    App.asking = true;
    App.draw();
    try {
      for (const [desk, ids] of Object.entries(App.needed())) await App.collector.ask(desk, ids);
    } finally { App.asking = false; App.draw(); }
  }

  /** For the assistant: set the choices and say whom to ask. */
  static setChoices({ earlier = [], this_year = [], want = [] }) {
    const dropped = App.unused([...earlier, ...this_year, ...want]);
    if (dropped.length && !App.reminded) {
      App.reminded = true;
      return { ok: false, reason: `The visitor also named ${dropped.join(" and ")}. Call website_set_choices again with every programme they named, each in the list that fits.` };
    }
    // Anything from this year is judged against the rest as a same-year pair, never as earlier funding.
    const now = [...this_year, ...want];
    const set = App.choose({ held: earlier.filter((id) => !this_year.includes(id)), want: now });
    if (!set.ok) return set;
    App.chosenThisTurn = true;
    if (!App.want.length) return { ok: false, reason: "No wanted programme was recognised. Ask the visitor which programmes they want." };
    const names = (ids) => ids.map((id) => CATALOGUE.find((c) => c.id === id).en);
    return {
      ok: true, signedInAnEarlierYear: names(App.held), thisYearOrNext: names(App.want),
      askNow: Object.entries(App.needed()).map(([desk, ids]) => ({ tool: DESKS[desk].network, request: requestText(ids, CATALOGUE) })),
      then: "Call every tool in askNow with exactly that request, then call website_get_answers.",
    };
  }

  /**
   * Run one message, then put the page's own answer in place of the model's wording whenever the choices were filled in.
   * A model that stops early, or retells a No as a yes, cannot change what the visitor reads.
   */
  static answerFirst(engine) {
    const run = engine.runTurn.bind(engine);
    let letter = false;
    engine.trace.addEventListener("event", ({ detail }) => { if (detail.kind === "agent" && detail.agent === "agency_letter_writer") letter = true; });
    engine.runTurn = async (...args) => {
      App.chosenThisTurn = App.reminded = letter = false;
      App.words = args[0];
      let result;
      try { result = await run(...args); } catch (error) {
        // Once every desk has answered or been declined, the page works the answer out itself, so a
        // model that ran out of time retelling it has cost the visitor nothing.
        const settled = App.chosenThisTurn && App.want.length
          && Object.keys(App.needed()).every((desk) => ["asking", "declined", "unreachable"].includes(App.collector.status[desk]));
        if (!settled || error?.name === "AbortError") throw error;
        result = { text: "" };
      }
      if (!App.chosenThisTurn || !App.want.length) return result;
      await App.collector.finishAllowed(App.needed());
      const unused = App.unused([...App.held, ...App.want]);
      App.read = true;
      const said = (unused.length ? `You also named ${unused.join(" and ")}, but I did not use it. Tick it on the page if it matters.\n\n` : "")
        + replyText({ held: App.held, want: App.want, status: App.collector.status }, App.result(), CATALOGUE, DESKS);
      result.text = letter ? `${said}\n\n${result.text}` : said;
      const last = engine.history.at(-1);
      if (last?.role === "assistant") last.content = result.text;
      return result;
    };
  }

  /** For the assistant: the answers computed from the clauses the desks returned. */
  static async getAnswers() {
    if (!App.want.length) return { ok: false, reason: "Nothing is chosen yet. Call website_set_choices first." };
    await App.collector.finishAllowed(App.needed());
    const result = App.result();
    return { ok: true, ...answerLines(result, CATALOGUE), notChecked: result.notChecked.map((id) => DESKS[id].name),
      reminder: "These are 2026 rules. The agency decides. Receipts with the Korean sentences are on the page." };
  }
}

if (typeof document !== "undefined") {
  const back = kept();
  if (back.held?.length || back.want?.length) App.choose({ held: back.held || [], want: back.want || [] });
  App.draw();
}
