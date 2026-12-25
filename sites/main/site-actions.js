import { App, MAX_WANT } from "./app.js";
import { CATALOGUE } from "./catalogue.js";

const ids = (description, max) => ({ type: "array", maxItems: max, items: { type: "string", enum: CATALOGUE.map((c) => c.id) }, description });

export function registerActions(actions) {
  actions.register({
    name: "set_choices",
    description: `Fill the page with what the visitor already had and what they want now. Returns which agency desks to ask and the exact request for each. Ids: ${CATALOGUE.map((c) => `${c.id} = ${c.en} (${c.ko})`).join(", ")}.`,
    effect: "write",
    availability: "local-only",
    inputSchema: {
      type: "object",
      properties: {
        held: ids("Programmes the visitor signed in an earlier year. Empty when they had none.", CATALOGUE.length),
        want: ids("Programmes the visitor wants to take now or later.", MAX_WANT),
      },
      required: ["held", "want"],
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
