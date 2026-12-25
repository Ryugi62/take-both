// Every Korean string must be in the notice it is credited to, on the page it is credited to.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PROGRAMMES } from "../data/notices.mjs";

const DIR = process.env.NOTICE_TEXT_DIR || "";
const squash = (s) => s.replace(/\s+/g, "").replace(/[‧·]/g, "·").replace(/[‘’']/g, "'");
const pages = (sn) => {
  const out = {};
  for (const part of readFileSync(`${DIR}/${sn}.txt`, "utf8").split("###p").slice(1)) {
    const nl = part.indexOf("\n");
    out[Number(part.slice(0, nl))] = squash(part.slice(nl));
  }
  return out;
};

for (const p of PROGRAMMES) {
  test(`quotes of ${p.id} are in notice ${p.notice.sn}`, { skip: !existsSync(`${DIR}/${p.notice.sn}.txt`) && "set NOTICE_TEXT_DIR" }, () => {
    const pg = pages(p.notice.sn);
    const on = (page, ko) => (pg[page] || "").includes(squash(ko));
    const where = (ko) => Object.keys(pg).filter((k) => pg[k].includes(squash(ko)));
    const bad = [];
    for (const r of p.rules) {
      if (!on(r.page, r.ko)) bad.push([r.kind, `p${r.page}`, r.ko.slice(0, 40), "found on", where(r.ko).join()]);
      for (const [id, line] of Object.entries(r.on || {})) {
        const at = r.listPage || r.page;
        if (!on(at, line)) bad.push([r.kind, id, `p${at}`, line.slice(0, 40), "found on", where(line).join()]);
      }
    }
    assert.deepEqual(bad, []);
  });
}
