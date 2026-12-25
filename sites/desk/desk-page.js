import { DESK, PROGRAMMES } from "./desk-data.js";

const el = (tag, text, attrs = {}) => { const n = Object.assign(document.createElement(tag), { textContent: text }); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const HEAD = {
  past_no: "Shut out if you ever had", past_if: "Depends if you had", past_yes: "Fine after", other_year: "Other programme years",
  year_no: "Never in the same year as", year_all: "Other funding in the same year", year_yes: "Allowed in the same year", cap: "Limit on earlier agreements",
};
document.querySelector("#programmes").append(...PROGRAMMES.map((p) => {
  const card = el("article", "", { id: p.id });
  const title = el("h3", `${p.en} `); title.append(el("span", p.ko, { lang: "ko" }));
  const link = el("a", p.notice.title, { href: p.notice.url, target: "_blank", rel: "noopener noreferrer", lang: "ko" });
  card.append(title, el("p", `${p.who}. ${p.pays}.`), link, el("p", `${p.notice.no ? `No. ${p.notice.no}, ` : ""}${p.notice.date}`));
  for (const r of p.rules) {
    const rule = el("section", "");
    rule.append(el("h4", HEAD[r.kind]), el("blockquote", r.ko, { lang: "ko" }), el("p", r.en));
    if (r.cond) rule.append(el("p", r.cond));
    if (r.on) { const list = el("ul", "", { lang: "ko" }); list.append(...[...new Set(Object.values(r.on))].map((line) => el("li", line))); rule.append(list); }
    rule.append(el("p", `Page ${r.page}${r.listPage ? `, list on page ${r.listPage}` : ""}`));
    card.append(rule);
  }
  return card;
}));
document.title = `${DESK.name}: what cannot be combined`;
