// The one read this desk shares with any other site: the exclusion clauses of its own programmes.
// Public notice text only, so any origin may call it.
import { getRules } from "../desk-rules.js";
import { rulesAction } from "../rules-action.js";

export function registerActions(actions) {
  actions.register({ ...rulesAction, availability: "bridge", callerOrigins: ["*"], execute: getRules });
}
