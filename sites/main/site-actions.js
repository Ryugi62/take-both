import { App, MAX_WANT } from "./app.js";
import { CATALOGUE } from "./catalogue.js";

const ids = (description, max) => ({ type: "array", maxItems: max, items: { type: "string", enum: CATALOGUE.map((c) => c.id) }, description });

export function registerActions(actions) {
  actions.register({
    name: "set_choices",
    description: `Fill the page with the programmes in the visitor's question. Returns which agency desks to ask and the exact request for each. Ids: ${CATALOGUE.map((c) => `${c.id} = ${c.en} (${c.ko})`).join(", ")}.`,
    effect: "write",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        earlier: ids("Signed in an EARLIER year and now over or older. Leave empty unless the visitor says so (last year, before, used to, 작년, 예전에).", CATALOGUE.length),
        this_year: ids("Already selected for or running THIS year (got into, was selected, am doing, 이번에 선정, 올해).", MAX_WANT),
        want: ids("Wants to add or is asking about. When the visitor asks about two programmes together (both, together, same year, 동시에, 둘 다), put both here.", MAX_WANT),
      },
      required: ["earlier", "this_year", "want"],
      additionalProperties: false,
    },
    execute: (args) => App.setChoices(args),
  });
  actions.register({
    name: "get_answers",
    description: "Work out which wanted programmes clash, from the clauses the desks returned. Call it after the desks were asked. Unasked or declined desks come back as NOT CHECKED, which is not a yes.",
    effect: "read",
    availability: "local-only",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.getAnswers(),
  });
}
