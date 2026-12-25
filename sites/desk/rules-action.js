import { PROGRAMMES } from "./desk-data.js";

export const rulesAction = {
  name: "get_exclusion_rules",
  description: `Read what this desk's 2026 notices say about combining programmes: who is shut out, in the same year or after earlier funding, with the Korean sentence, its page and the notice link. Programme ids: ${PROGRAMMES.map((p) => `${p.id} = ${p.en}`).join(", ")}.`,
  effect: "read",
  inputSchema: {
    type: "object",
    properties: {
      programmes: { type: "array", minItems: 1, maxItems: PROGRAMMES.length, items: { type: "string", enum: PROGRAMMES.map((p) => p.id) }, description: "Ids of the programmes asked about." },
    },
    required: ["programmes"],
    additionalProperties: false,
  },
};
