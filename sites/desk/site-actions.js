// The same read, for this desk's own assistant.
import { getRules } from "./desk-rules.js";
import { rulesAction } from "./rules-action.js";

export function registerActions(actions) {
  actions.register({ ...rulesAction, availability: "local-only", execute: getRules });
}
