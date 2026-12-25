// The page: two lists of choices, the desks to ask, and the answers. Works without an AI key.
import { answers, answerLines, desksFor, requestText } from "./answers.mjs";
import { CATALOGUE, DESKS } from "./catalogue.js";
import { Collector } from "./collector.js";
import { render } from "./view.js";

export const MAX_WANT = 6;

export class App {
  static held = [];
  static want = [];
  static collector = new Collector({ desks: DESKS, catalogue: CATALOGUE, onChange: () => App.draw() });
  static asking = false;

  static needed() {
    const ids = App.want.filter((id) => !App.collector.rules[id]);
    return desksFor(ids, CATALOGUE);
  }

  static result() { return answers({ held: App.held, want: App.want }, App.collector.rules, CATALOGUE, DESKS); }

  static draw() { if (typeof document !== "undefined") render(App); }

  /** Replace the choices. Used by the page and by the assistant. */
  static choose({ held = [], want = [] }) {
    const known = (ids) => [...new Set(ids)].filter((id) => CATALOGUE.some((c) => c.id === id));
    const wanted = known(want);
    if (wanted.length > MAX_WANT) return { ok: false, reason: `Pick at most ${MAX_WANT} programmes you want.` };
    App.held = known(held);
    App.want = wanted;
    App.draw();
    return { ok: true };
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
  static setChoices(args) {
    const set = App.choose(args);
    if (!set.ok) return set;
    if (!App.want.length) return { ok: false, reason: "No wanted programme was recognised. Ask the visitor which programmes they want." };
    const names = (ids) => ids.map((id) => CATALOGUE.find((c) => c.id === id).en);
    return {
      ok: true, alreadyHad: names(App.held), wants: names(App.want),
      askNow: Object.entries(App.needed()).map(([desk, ids]) => ({ tool: DESKS[desk].network, request: requestText(ids, CATALOGUE) })),
      then: "Call every tool in askNow with exactly that request, then call website_get_answers.",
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

if (typeof document !== "undefined") App.draw();
