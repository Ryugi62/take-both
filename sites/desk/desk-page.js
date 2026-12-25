// This desk's own notices, in the look set in 정한모양/정한모양.md.
// NAMES carries the English name of every programme, including other agencies', because a rule
// here can name theirs, and a Korean-only list cannot be read by a visitor who has no Korean.
import { DESK, NAMES, PROGRAMMES } from "./desk-data.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const PATH = {
  no: '<path d="M4 4l10 10M14 4L4 14"/>', yes: '<path d="M3.5 9.5l3.7 3.7L14.5 5"/>', depends: '<path d="M9 3.5v7M9 14.2v.3"/>',
  ask: '<path d="M5.5 6.4C5.5 4.3 7 3.4 9 3.4s3.5 1 3.5 2.9c0 2.4-3.4 2.3-3.4 4.7M9.1 14.4v.2"/>',
};
const glyph = (a) => `<span class="glyph" data-a="${a}" aria-hidden="true"><svg viewBox="0 0 18 18">${PATH[a]}</svg></span>`;
const THEME = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 2.5a7.5 7.5 0 010 15z" fill="currentColor"/></svg>';

const HEAD = {
  past_no: ["no", "Shut out if you ever had"], past_if: ["depends", "Depends if you had"], past_yes: ["yes", "Fine after"],
  other_year: ["yes", "Other programme years"], year_no: ["no", "Never in the same year as"],
  year_all: ["ask", "Other funding in the same year"],
  year_scope: ["no", "Never in the same year as the programmes on its own list"],
  year_listed_only: ["yes", "Anything not on its list may run at the same time"], year_yes: ["yes", "Allowed in the same year"], cap: ["depends", "Limit on earlier agreements"],
};
const WORD = { no: "No", depends: "Depends", yes: "Yes", ask: "Ask them" };

const rule = (r) => {
  const [answer, head] = HEAD[r.kind];
  const named = Object.entries(r.on || {});
  return `<li class="rule" data-a="${answer}">${glyph(answer)}<div><h4><span class="sr">${WORD[answer]}. </span>${head}</h4>`
    + (named.length ? `<ul class="names">${named.map(([id, line]) => `<li><b>${esc(NAMES[id] || id)}</b> <span lang="ko">${esc(line)}</span></li>`).join("")}</ul>` : "")
    + (r.scope ? `<p class="cond">Reaches ${esc(r.scope)}.</p>` : "")
    + (r.cond ? `<p class="cond">${esc(r.cond)}</p>` : "")
    + `</div><div><blockquote lang="ko"><mark>${esc(r.ko)}</mark></blockquote><p class="en">${esc(r.en)}</p><p class="pg">Page ${r.paper || r.page}${r.listPage ? `, list on page ${r.paperList || r.listPage}` : ""}</p></div></li>`;
};
const block = (title, rules) => (rules.length ? `<h3>${title}</h3><ul>${rules.map(rule).join("")}</ul>` : "");

document.title = `${DESK.name}: what cannot be combined`;
document.querySelector("#index").innerHTML = PROGRAMMES.map((p) => `<a href="#${p.id}">${esc(p.en)}<span lang="ko">${esc(p.ko)}</span></a>`).join("")
  + `<a href="#assistant">Ask this desk<span>In your own words</span></a>`;
document.querySelector("#programmes").innerHTML = PROGRAMMES.map((p) => `<article class="dprog" id="${p.id}"><h2>${esc(p.en)} <span lang="ko">${esc(p.ko)}</span></h2>`
  + `<p style="margin-top:6px">${esc(p.who)}. ${esc(p.pays[0].toUpperCase() + p.pays.slice(1))}.</p>`
  + `<p class="src"><a href="${esc(p.notice.url)}" target="_blank" rel="noopener noreferrer" lang="ko">${esc(p.notice.title)}</a><br>${p.notice.no ? `No. ${p.notice.no}, ` : ""}${esc(p.notice.date)}</p>`
  + block("In the same year", p.rules.filter((r) => r.kind.startsWith("year")))
  + block("From earlier years", p.rules.filter((r) => !r.kind.startsWith("year")))
  + `</article>`).join("");

const setTheme = (t) => { document.documentElement.dataset.theme = t; localStorage.setItem("take-both-theme", t); };
setTheme(localStorage.getItem("take-both-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
for (const b of document.querySelectorAll(".theme")) b.innerHTML = THEME;
document.addEventListener("click", (e) => {
  if (e.target.closest(".theme")) setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
