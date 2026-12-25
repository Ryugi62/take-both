import { DESK, PROGRAMMES } from "./desk-data.js";

/** The clauses of the asked programmes, or of all of them when none is named. */
export function getRules({ programmes } = {}) {
  const asked = programmes?.length ? programmes : PROGRAMMES.map((p) => p.id);
  return {
    desk: DESK.name,
    source: "Copied from public 2026 notices. Unofficial demo, not run by the agency.",
    programmes: PROGRAMMES.filter((p) => asked.includes(p.id)).map(({ id, en, ko, notice, rules }) => ({ id, en, ko, notice, rules })),
  };
}
