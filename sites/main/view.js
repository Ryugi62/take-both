// Draws the page from the App's state. Bare markup: the looks live in styles.css.
import { CATALOGUE, DESKS } from "./catalogue.js";
import { requestText } from "./answers.mjs";

const $ = (id) => document.getElementById(id);
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== ""));
  return el;
}
const name = (id) => CATALOGUE.find((c) => c.id === id).en;

const STATUS = {
  idle: "Not asked", waiting: "Waiting for your OK", asking: "Asking…", answered: "Answered",
  declined: "You declined. Not checked.", unreachable: "Did not answer. Not checked.",
};

function buildPicker(app) {
  const toggle = (list, id) => (event) => {
    const next = { held: [...app.held], want: [...app.want] };
    next[list] = event.target.checked ? [...next[list], id] : next[list].filter((x) => x !== id);
    const set = app.choose(next);
    $("pick-note").textContent = set.ok ? "" : set.reason;
    if (!set.ok) app.draw();
  };
  const box = (list, label, p) => h("label", {}, h("input", { type: "checkbox", "data-list": list, "data-id": p.id, onchange: toggle(list, p.id) }), ` ${label}`);
  $("picker").append(...CATALOGUE.map((p) => h("li", { class: "programme", "data-desk": p.site },
    h("div", { class: "programme-name" }, h("strong", {}, p.en), " ", h("span", { lang: "ko" }, p.ko)),
    h("p", { class: "programme-facts" }, `${p.who}. ${p.pays}. ${DESKS[p.site].name}.`),
    h("div", { class: "programme-picks" }, box("held", "Had it in an earlier year", p), box("want", "Want it, or got it this year", p)))));
}

function receipt(r) {
  return h("details", { class: "receipt" },
    h("summary", {}, `${name(r.from)} notice, page ${r.page}${r.listPage ? ` and list on page ${r.listPage}` : ""}`),
    h("blockquote", { lang: "ko" }, r.ko),
    r.line ? h("p", { class: "receipt-line", lang: "ko" }, r.line) : null,
    h("p", {}, r.en),
    h("p", { class: "receipt-source" }, h("a", { href: r.notice.url, target: "_blank", rel: "noopener noreferrer" }, h("span", { lang: "ko" }, r.notice.title)),
      ` ${r.notice.no ? `No. ${r.notice.no}, ` : ""}${r.notice.date}`));
}
const verdict = (cls, title, a) => h("li", { class: cls, "data-answer": a.answer, "data-one-sided": a.oneSided },
  h("h4", {}, title), h("strong", { class: "answer" }, a.label), h("p", {}, a.text),
  a.ask ? h("p", { class: "ask-line" }, `Ask the agency: ${a.ask}`) : null, a.receipts.map(receipt));

function drawAnswers(app) {
  const out = $("answers");
  if (!app.want.length) { out.replaceChildren(h("p", { class: "empty" }, "Pick at least one programme you want.")); return; }
  const r = app.result();
  out.replaceChildren(...[
    r.pairs.length ? h("section", { class: "same-year" }, h("h3", {}, "In the same year"), h("ul", {}, r.pairs.map((p) => verdict("pair", `${name(p.a)} + ${name(p.b)}`, p)))) : null,
    r.after.length ? h("section", { class: "after" }, h("h3", {}, "After what you already had"), h("ul", {}, r.after.map((p) => verdict("then", `${name(p.first)}, then ${name(p.then)}`, p)))) : null,
    r.order.text ? h("section", { class: "order" }, h("h3", {}, "In what order"), h("p", {}, r.order.text), h("ol", {}, r.order.steps.map((s) => h("li", {}, name(s.id))))) : null,
  ].filter(Boolean));
}

function drawDesks(app) {
  const needed = app.needed();
  $("desks").replaceChildren(...Object.entries(DESKS).map(([id, d]) => {
    const status = app.collector.status[id];
    return h("li", { class: "desk", "data-status": status, "data-needed": Boolean(needed[id]) },
      h("strong", {}, d.name), " ", h("a", { href: `${d.url}/`, target: "_blank", rel: "noopener" }, new URL(d.url).host),
      h("span", { class: "desk-status" }, ` ${STATUS[status]}`),
      needed[id] ? h("span", { class: "desk-request" }, ` “${requestText(needed[id], CATALOGUE)}”`) : null);
  }));
  const count = Object.keys(needed).length;
  const button = $("ask-desks");
  button.disabled = !count || app.asking || !app.collector.engine;
  button.textContent = app.asking ? "Asking…" : count ? `Ask ${count} desk${count > 1 ? "s" : ""}` : "Nothing left to ask";
}

/** The card shown before any contact with a desk. Resolves allow, always or decline. */
export function consentCard(info) {
  return new Promise((resolve) => {
    const finish = (decision) => { card.remove(); resolve(decision); };
    const card = h("div", { class: "consent ns-consent", role: "group", "aria-label": `Contact ${info.peerLabel}?` },
      h("p", { class: "ns-consent-title", tabindex: "-1" }, "Contact ", h("b", {}, info.peerLabel), "?"),
      h("p", { class: "ns-consent-sub" }, info.peerOrigin),
      h("p", {}, "This exact text goes there:"), h("p", { class: "ns-consent-req" }, info.requestText),
      h("div", { class: "ns-consent-actions" },
        h("button", { type: "button", "data-d": "allow", onclick: () => finish("allow") }, "Allow"),
        h("button", { type: "button", "data-d": "always", onclick: () => finish("always") }, "Always allow"),
        h("button", { type: "button", "data-d": "decline", onclick: () => finish("decline") }, "Decline")));
    $("consents").append(card);
    card.querySelector(".ns-consent-title").focus();
  });
}

let built = false;
export function render(app) {
  if (!built) { buildPicker(app); $("ask-desks").addEventListener("click", () => app.askDesks()); built = true; }
  for (const input of $("picker").querySelectorAll("input")) input.checked = app[input.dataset.list].includes(input.dataset.id);
  drawDesks(app);
  drawAnswers(app);
}
