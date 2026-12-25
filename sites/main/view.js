// Draws the page from the App's state, in the look set in 정한모양/정한모양.md.
// Colour is used for answers only. Yellow marks words copied from a notice.
import { CATALOGUE, DESKS } from "./catalogue.js";
import { requestText } from "./answers.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const by = Object.fromEntries(CATALOGUE.map((p) => [p.id, p]));
const name = (id) => by[id].en;
const deskName = (id) => DESKS[id].name;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

const PATH = {
  no: '<path d="M4 4l10 10M14 4L4 14"/>', yes: '<path d="M3.5 9.5l3.7 3.7L14.5 5"/>', depends: '<path d="M9 3.5v7M9 14.2v.3"/>',
  ask: '<path d="M5.5 6.4C5.5 4.3 7 3.4 9 3.4s3.5 1 3.5 2.9c0 2.4-3.4 2.3-3.4 4.7M9.1 14.4v.2"/>', silent: '<path d="M5 9h8"/>', unchecked: "", wait: "",
};
const glyph = (a) => `<span class="glyph" data-a="${a}" aria-hidden="true"><svg viewBox="0 0 18 18">${PATH[a]}</svg></span>`;
const BRAND = '<svg viewBox="0 0 30 24" aria-hidden="true"><rect x="1" y="1" width="16" height="22" rx="2" fill="var(--bg)" stroke="var(--ink)" stroke-width="2" stroke-dasharray="3.4 2.4"/><rect x="12" y="1" width="17" height="22" rx="2" fill="var(--ink)"/><rect x="16" y="8" width="9" height="4" fill="var(--mark)"/></svg>';
const THEME = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 2.5a7.5 7.5 0 010 15z" fill="currentColor"/></svg>';

const EXAMPLE = "I finished the Pre-Startup Package last year. Can I do the Youth Startup Academy and Local Business Growth together this year?";
// A desk the visitor declined, and a desk that failed, are kept apart everywhere.
const STATE = {
  idle: "Not asked", need: "To ask", waiting: "Waiting for your OK", asking: "Asking…", answered: "Answered",
  declined: "You declined. Not checked.", unreachable: "Did not answer. Not checked.",
};
// The look has one hatched state for both; the words above stay different.
const look = (status) => (status === "unreachable" ? "down" : status);

let app = null;
let engine = null;
// Saving an AI key reloads the page, so what the visitor typed is kept for that one hop.
const KEPT = "take-both-words";
// `trouble` is what went wrong in the visitor's own words, and `said` is a reply that came
// back without filling the choices. Both belong on the page: the transcript is folded away.
const LIMIT_HINT = "Untick one of the 6 you picked, then tick this one.";
// The open tab and the letters already written are kept for the same hop, so saving a key does
// not send the visitor back to the list or throw away a letter.
const TAB = "take-both-tab";
const LETTERS = "take-both-letters";
const stored = (k, fallback) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const store = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window can refuse */ } };
const view = { tab: stored(TAB, sessionStorage.getItem(KEPT) ? "say" : "pick"), words: sessionStorage.getItem(KEPT) || "", busy: false, letters: stored(LETTERS, {}), writing: "", letterTrouble: null, note: "", limit: "", trouble: "", said: "" };

/** The assistant's own chat is folded away, so this page's text box pushes the same engine. */
function sendToChat(text) {
  const input = $("#ns-input");
  const send = $("#ns-send");
  if (!input || !send || send.disabled) return false;
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  send.click();
  return true;
}
const keyState = () => {
  if (!engine) return "loading";
  if (engine.mockLLM || engine.publisherFundedLLM) return "ok";
  return !engine.byokKey || engine.byokKey === "demo" ? "none" : "ok";
};
const openSettings = () => {
  const box = $(".transcript");
  if (box) box.open = true;
  const panel = $('[data-ns-slot="settings"] details, [data-ns-slot="settings"] button');
  if (panel) { if (panel.tagName === "DETAILS") panel.open = true; panel.scrollIntoView({ block: "center", behavior: "smooth" }); panel.focus?.(); }
  else $("#assistant")?.scrollIntoView({ block: "start", behavior: "smooth" });
};

function drawPicker() {
  $("#picker").innerHTML = `<div class="row head" aria-hidden="true"><span>Programme</span><span>Had it in an earlier year</span><span>Want it, or got it this year</span></div>`
    + Object.entries(DESKS).map(([site, d]) => `<h3 class="group">${esc(d.name)}</h3>`
      + CATALOGUE.filter((p) => p.site === site).map((p) => `<div class="row"><div class="prog"><b>${esc(p.en)}</b> <span lang="ko">${esc(p.ko)}</span><p>${esc(p.who)}. <span class="pay">${esc(p.pays[0].toUpperCase() + p.pays.slice(1))}.</span></p></div>`
        + [["held", "had it in an earlier year"], ["want", "want it, or got it this year"]]
          .map(([list, label]) => `<label class="tick"><input type="checkbox" data-list="${list}" data-id="${p.id}" aria-label="${esc(p.en)}: ${label}"></label>`).join("")
        + `</div>`).join("")).join("");
}

function drawLeft() {
  for (const input of document.querySelectorAll("#picker [data-list]")) input.checked = app[input.dataset.list].includes(input.dataset.id);
  // Both tabs show a failed turn: the Korean letter is asked for from the answers, which the
  // visitor can be reading with the list tab open.
  // The seventh wish is refused where the finger is: the top of the list is off screen by then.
  for (const line of document.querySelectorAll(".row-note")) line.remove();
  const pressed = view.limit && document.querySelector(`#picker [data-list="want"][data-id="${view.limit}"]`)?.closest(".row");
  if (pressed) {
    pressed.insertAdjacentHTML("afterend", `<p class="note row-note" aria-hidden="true"><b>You can want up to 6.</b> ${esc(LIMIT_HINT)}</p>`);
    const line = pressed.nextElementSibling;
    if (line.getBoundingClientRect().bottom > innerHeight - 88) line.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  $("#limit").textContent = view.limit ? `You can want up to 6. ${LIMIT_HINT}` : "";
  $("#note").innerHTML = (view.note ? `<p class="note">${esc(view.note)}</p>` : "")
    + (view.trouble ? `<p class="note"><b>That did not go through.</b> ${esc(view.trouble)}</p>` : "");
  for (const tab of document.querySelectorAll("[role=tab]")) {
    const on = tab.dataset.tab === view.tab;
    tab.setAttribute("aria-selected", on);
    tab.tabIndex = on ? 0 : -1;
  }
  store(TAB, view.tab);
  $("#pick").hidden = view.tab !== "pick";
  $("#say").hidden = view.tab !== "say";
  if (view.tab === "say") drawSay();
}

function drawSay() {
  const key = keyState();
  const chips = (list) => app[list].map((id) => `<span class="chip">${esc(name(id))}<button type="button" data-drop="${list}:${id}" aria-label="Remove ${esc(name(id))}">✕</button></span>`).join("");
  const keep = document.activeElement?.id;
  $("#say").innerHTML = `<label for="words">What did you have, and what do you want?</label>
    <textarea id="words" placeholder="${esc(EXAMPLE)}">${esc(view.words)}</textarea>
    <div class="acts" style="margin:0"><button class="btn main" type="button" id="send" ${key !== "ok" || view.busy ? "disabled" : ""}>${view.busy ? "Reading…" : "Read it and ask the desks"}</button><button class="btn" type="button" id="useex">Use the example</button></div>
    ${view.said ? `<div class="readas" role="status"><b>The assistant answered without filling the choices</b><span class="small">${esc(view.said)}</span><span class="small soft">Answer it in the box above, or pick from the list.</span></div>` : ""}
    ${app.read ? `<div class="readas" role="status"><b>I read this as</b>${app.held.length ? `<span class="small soft">Had it in an earlier year</span><div class="chips">${chips("held")}</div>` : ""}<span class="small soft">Want it, or got it this year</span><div class="chips">${chips("want")}</div><span class="small">This answer is worked out from the notices, not written by the AI.</span></div>` : ""}
    ${key === "ok"
    ? `<p class="small soft">Your words go to the AI provider you chose. The desks get programme names only. <button class="link small" type="button" id="chkey" style="padding:0">Change the model or key</button></p>`
    : `<div class="key"><b>${key === "loading" ? "The assistant is still loading" : "This needs your own AI key"}</b>
      <p class="small">Your words go to the AI provider you choose. The desks get programme names only. Picking from the list needs no key.</p>
      <div class="acts" style="margin:0"><button class="btn" type="button" id="savekey" ${key === "loading" ? "disabled" : ""}>Open AI model settings</button></div>
      <p class="small soft">The settings panel is the assistant's own. The key is kept by this browser and goes straight to the provider you choose; this page never sends it anywhere else.</p></div>`}`;
  if (keep && document.getElementById(keep)) document.getElementById(keep).focus();
}

function needed() { return app.needed(); }

function drawDesks() {
  const need = needed();
  const count = Object.keys(need).length;
  $("#desks").innerHTML = Object.entries(DESKS).map(([id, d]) => {
    let state = app.collector.status[id];
    if (need[id] && (state === "idle" || state === "answered")) state = "need";
    return `<li class="desk" data-s="${look(state)}"><b>${esc(d.name)}</b><span class="state">${STATE[state]}</span><a href="${esc(d.url)}/" target="_blank" rel="noopener">Open its site</a></li>`;
  }).join("");
  const again = count && Object.keys(need).every((id) => ["declined", "unreachable"].includes(app.collector.status[id]));
  const label = app.asking ? "Asking…" : count ? (again ? "Ask again" : `Ask ${plural(count, "desk")}`) : app.want.length ? "Nothing left to ask" : "Ask";
  $("#askbar").innerHTML = app.want.length && !pending && (count || app.asking)
    ? `<button class="btn main" type="button" data-ask ${app.asking || !count ? "disabled" : ""}>${label}</button><span class="small soft">You see the exact text before anything is sent.</span>` : "";
  drawBar(count, label);
}

const onScreen = (s) => { const box = $(s)?.getBoundingClientRect(); return Boolean(box && box.height && box.top < innerHeight - 70 && box.bottom > 0); };
function drawBar(count, label) {
  drawBar.again = () => drawBar(count, label);
  const bar = $("#bar");
  const result = app.want.length ? app.result() : null;
  bar.hidden = !app.want.length || Boolean(pending) || app.asking
    || onScreen(count ? "#askbar" : "#ah") || (!count && onScreen("#answers .pair"))
    || (view.tab === "say" && !app.read);
  const nos = result ? [...result.pairs, ...result.after].filter((x) => x.answer === "no").length : 0;
  bar.innerHTML = count
    ? `<span>${app.want.length} wanted${app.held.length ? `, ${app.held.length} had` : ""}</span><button class="btn main" type="button" data-ask ${app.asking ? "disabled" : ""}>${label}</button>`
    : `<span>${nos ? `${nos} No` : "Answers are ready"}</span><button class="btn main" type="button" data-see>See answers</button>`;
}

const source = (notice) => `<a href="${esc(notice.url)}" target="_blank" rel="noopener noreferrer" lang="ko">${esc(notice.title)}</a><br>${notice.no ? `No. ${notice.no}, ` : ""}${esc(notice.date)}`;
function sheet(id, other, receipts) {
  const known = app.collector.rules[id];
  const r = receipts.find((x) => x.from === id);
  const head = `<header><b>${esc(name(id))} notice</b>${esc(deskName(by[id].site))}</header>`;
  if (!known) return `<article class="sheet blank">${head}<div class="body"><p>Not checked</p></div></article>`;
  if (!r) return `<article class="sheet blank">${head}<div class="body"><p>Its exclusions never name ${esc(name(other))}</p></div><footer>${source(known.notice)}</footer></article>`;
  return `<article class="sheet">${head}<div class="body"><blockquote lang="ko">${r.line ? esc(r.ko) : `<mark>${esc(r.ko)}</mark>`}</blockquote>${r.line && r.line !== r.ko ? `<blockquote lang="ko"><mark>${esc(r.line)}</mark></blockquote>` : ""}<p class="en">${r.line ? `<b>Names ${esc(name(other))}.</b> ` : ""}${esc(r.en)}</p></div><footer><strong>Page ${r.paper || r.page}${r.listPage ? `, list on page ${r.paperList || r.listPage}` : ""}</strong><br>${source(r.notice)}</footer></article>`;
}

// The big word already says No, Yes or It depends, so the sentence drops its opening word on screen only.
const strip = (t) => String(t).replace(/^(No|Yes|It depends)\. /, "");

function card(x, big, open) {
  const pair = x.a !== undefined;
  const title = pair ? `${name(x.a)} + ${name(x.b)}` : `${name(x.first)}, then ${name(x.then)}`;
  const key = pair ? `${x.a}-${x.b}` : `${x.first}>${x.then}`;
  const waiting = x.answer === "unchecked" && (pair ? [x.a, x.b] : [x.then])
    .some((id) => !app.collector.rules[id] && !["declined", "unreachable"].includes(app.collector.status[by[id].site]));
  const a = waiting ? "wait" : x.answer;
  const word = waiting ? "Not asked yet" : x.label;
  const sheets = pair
    ? `<div class="sheets">${sheet(x.a, x.b, x.receipts)}${sheet(x.b, x.a, x.receipts)}</div>`
    : `<div class="sheets solo">${sheet(x.then, x.first, x.receipts)}</div>`;
  const show = x.receipts.length ? (open ? sheets : `<details><summary>${pair ? "Show both notices" : "Show the notice"}</summary>${sheets}</details>`) : "";
  const one = x.oneSided
    ? `<p class="one"><span class="half" aria-hidden="true"><i class="${x.receipts[0].from === x.a ? "on" : "off"}"></i><i class="${x.receipts[0].from === x.b ? "on" : "off"}"></i></span>Only the ${esc(deskName(by[x.receipts[0].from].site))} says this.</p>` : "";
  const letter = view.letters[key];
  const ask = x.ask ? `<div class="askline"><p><b>Ask the agency:</b> ${esc(x.ask)}</p><div class="acts"><button class="btn slim" type="button" data-copy="${esc(x.ask)}" data-for="${key}">Copy the question</button>${letter ? "" : `<button class="btn slim" type="button" data-letter="${key}" ${view.writing === key ? "disabled" : ""}>${view.writing === key ? "Writing…" : "Write it in Korean"}</button>`}</div>${view.letterTrouble?.key === key ? `<p class="note" role="alert"><b>The letter was not written.</b> ${esc(view.letterTrouble.text)}</p>` : ""}${letter ? `<p class="letter" lang="ko">${esc(letter)}</p><div class="acts"><button class="btn slim" type="button" data-copy="${esc(letter)}">Copy the Korean</button></div>` : ""}</div>` : "";
  return `<li class="pair ${big ? "big" : ""}" data-a="${a}">${glyph(a)}<div><strong class="word">${word}</strong><h4>${esc(title)}</h4><p class="why">${esc(strip(x.text))}</p>${one}</div><div class="full">${show}${ask}</div></li>`;
}

const RANK = ["no", "depends", "ask", "silent", "unchecked", "yes"];
const worst = (list) => [...list].sort((p, q) => RANK.indexOf(p.answer) - RANK.indexOf(q.answer) || (q.oneSided ? 1 : 0) - (p.oneSided ? 1 : 0));

function orderHtml(result) {
  const o = result.order;
  if (app.want.some((id) => !app.collector.rules[id])) {
    return `<p class="ordertext">The order needs every desk's answer.</p><p class="soft">Not checked: ${result.notChecked.map(deskName).join(", ")}.</p>`;
  }
  if (!o.text) return "";
  const slots = app.want.length > 1 && o.tried <= 24
    ? `<div class="slots" aria-hidden="true">${Array.from({ length: o.tried }, (_, i) => `<i class="${i < o.workable ? "on" : ""}">${i < o.workable ? `<svg viewBox="0 0 18 18">${PATH.yes}</svg>` : ""}</i>`).join("")}</div>` : "";
  if (o.workable === o.tried && app.want.length > 1) return `${slots}<p class="ordertext">${esc(o.text)}</p>`;
  const past = app.held.map((id) => `<li class="past"><span class="n" aria-hidden="true">✓</span><div><small>Earlier year</small><b>${esc(name(id))}</b></div></li>`).join("");
  const steps = o.steps.map((s, i) => `<li class="${i === o.steps.length - 1 ? "last-in" : ""}"><span class="n">${i + 1}</span><div><small>Year ${i + 1}</small><b>${esc(name(s.id))}</b>${s.checks.filter((c) => c.answer !== "yes").map((c) => `<p class="cond">${glyph(c.answer)}<span>After ${esc(name(c.first))}: ${esc(strip(c.text))}</span></p>`).join("")}</div></li>`).join("");
  const out = o.dropped.map((id) => `<li class="out"><span class="n" aria-hidden="true">✕</span><div><small>Left out</small><b>${esc(name(id))}</b></div></li>`).join("");
  return `${slots}<p class="ordertext">${esc(o.text)}</p><ol class="steps">${past}${steps}${out}</ol>`;
}

function drawAnswers() {
  const out = $("#answers");
  if (!app.want.length) {
    out.innerHTML = `<div class="start"><h2>Start with one of these</h2><div class="tries"><button class="try" type="button" data-try="|pre,local"><b>Pre-Startup Package + Local Business Growth</b><span>Two notices, two agencies</span></button><button class="try" type="button" data-try="|pre,youth,restart"><b>Pre-Startup, Youth Academy, Restart</b><span>Three programmes, six orders</span></button></div></div>
      <div class="count"><h2>What the 2026 notices say</h2><div class="dots" role="img" aria-label="66 pairs. 45 can't be taken in the same year, and 20 of those are written on one side only.">${Array.from({ length: 66 }, (_, i) => `<i class="${i < 25 ? "" : i < 45 ? "lone" : "free"}"></i>`).join("")}</div><div class="nums"><p><b>66</b>pairs of 12 programmes</p><p><b>45</b>can't be taken in the same year</p><p><b>20</b>of those 45 are written on one side only</p></div></div>`;
    return;
  }
  const result = app.result();
  const all = [...result.pairs, ...result.after];
  const asked = Object.values(app.collector.status).some((s) => ["answered", "declined", "unreachable"].includes(s));
  const tally = {};
  for (const x of all) tally[x.answer] = (tally[x.answer] || 0) + 1;
  const LABEL = { no: "No", depends: "Depends", ask: "Ask them", silent: "Not written", unchecked: "Not checked", yes: "Yes" };
  const single = all.length === 1;
  let opened = false;
  const cards = (list) => worst(list).map((x) => { const open = !opened && x.answer === "no"; if (open) opened = true; return card(x, single, open); }).join("");
  const heading = app.want.length > 2 ? "Can you take them together?" : app.want.length === 1 ? "Can you take it?" : "Can you take both?";
  const key = `${app.held.join()}|${app.want.join()}|${Object.values(app.collector.status).join()}`;
  const arrived = asked && all.length && view.landed !== key;
  view.landed = asked && all.length ? key : view.landed;
  // Replacing the answers drops the focus, and a later render would otherwise never put it back.
  const hadFocus = document.activeElement?.id === "ah";
  out.innerHTML = `<div class="answers"><h2 id="ah" tabindex="-1">${heading}</h2>`
    + (asked && !single && all.length ? `<p class="tally">${RANK.filter((a) => tally[a]).map((a) => `<span>${glyph(a)}${tally[a]} ${LABEL[a]}</span>`).join("")}</p>` : "")
    + (all.length ? "" : `<p style="margin-top:12px">Pick one more you want, or tick what you already had.</p>`)
    + (result.pairs.length ? `<section class="sec"><h3>In the same year</h3><ul>${cards(result.pairs)}</ul></section>` : "")
    + (result.after.length ? `<section class="sec"><h3>After what you already had</h3><ul>${cards(result.after)}</ul></section>` : "")
    + (asked && (app.want.length > 1 || app.held.length) && orderHtml(result) ? `<section class="sec"><h3>One a year, in what order</h3>${orderHtml(result)}</section>` : "")
    + `</div>`;
  // The answers are the point of the page, so the keyboard and the screen reader land on them
  // instead of starting again from the top.
  if (arrived || hadFocus) {
    const head = $("#ah");
    head?.focus({ preventScroll: true });
    if (head) bringIntoView(head);
  }
}

/** Puts an element just below the top of the window, which scrollIntoView does not do on a sticky column. */
function bringIntoView(el, pad = 16) {
  const top = el.getBoundingClientRect().top + scrollY - pad;
  scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

/**
 * What a turn came back with can land just past the edge of the screen its button was pressed on,
 * and then the press looks like it did nothing. Moves the page only as far as it takes, and only
 * for a visitor who is still at that button. The gap below clears the fixed bar.
 */
function reveal(line, button) {
  const at = button?.getBoundingClientRect();
  if (!line || !at || at.bottom <= 0 || at.top >= innerHeight) return;
  const box = line.getBoundingClientRect();
  const bar = $("#bar");
  const floor = innerHeight - (bar.hidden ? 0 : bar.offsetHeight);
  if (box.top >= 0 && box.bottom <= floor) return;
  const by = box.top < 0 ? box.top - 16 : Math.min(box.bottom - (innerHeight - 88), box.top - 16);
  scrollBy({ top: by, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

/** The card shown before any contact with a desk. Resolves allow, always or decline. */
let pending = null;
export function consentCard(info) {
  return new Promise((resolve) => {
    pending = {
      info,
      answer: (decision) => { pending = null; resolve(decision); render(app); },
    };
    render(app);
    $("#ct")?.focus({ preventScroll: true });
    $("#consents")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
}

function drawConsent() {
  const box = $("#consents");
  if (!pending) { box.innerHTML = ""; return; }
  const { info } = pending;
  box.innerHTML = `<div class="consent" role="group" aria-labelledby="ct"><h3 id="ct" tabindex="-1">Contact the ${esc(info.peerLabel)}?</h3><p class="host">${esc(info.peerOrigin)}</p><p class="small" style="margin-top:12px">This exact text goes there:</p><p class="sent">${esc(info.requestText)}</p>${app.held.length ? `<p class="small soft">What you had before stays on this page.</p>` : ""}<div class="acts"><button class="btn main" type="button" data-decision="allow">Allow</button><button class="btn" type="button" data-decision="always">Always allow</button><button class="btn" type="button" data-decision="decline">Decline</button></div></div>`;
}

function choose(list, id, on) {
  const next = { held: [...app.held], want: [...app.want] };
  next[list] = on ? [...next[list], id] : next[list].filter((x) => x !== id);
  const set = app.choose(next);
  const tooMany = !set.ok && list === "want" && on && next.want.length > 6;
  view.limit = tooMany ? id : "";
  view.note = set.ok || tooMany ? "" : set.reason;
  // The card asks about a desk the visitor wanted. Once nothing on the page needs that desk,
  // the question is stale, and allowing it would contact a site for choices that are gone.
  if (pending) {
    const desk = app.collector.deskAt(pending.info.peerOrigin);
    if (desk && !app.needed()[desk]) pending.answer("cancel");
  }
  render(app);
}

let wired = false;
function wire() {
  for (const b of document.querySelectorAll(".theme")) b.innerHTML = THEME;
  const logo = $("#logo");
  if (logo) logo.innerHTML = BRAND;
  const saved = localStorage.getItem("take-both-theme");
  setTheme(saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

  document.addEventListener("change", (e) => { const d = e.target.dataset; if (d.list) choose(d.list, d.id, e.target.checked); });
  document.addEventListener("input", (e) => { if (e.target.id === "words") { view.words = e.target.value; sessionStorage.setItem(KEPT, view.words); } });
  document.addEventListener("keydown", (e) => {
    const tab = e.target.closest("[role=tab]");
    if (tab && /Arrow(Left|Right)/.test(e.key)) { view.tab = view.tab === "pick" ? "say" : "pick"; drawLeft(); $(`[data-tab=${view.tab}]`).focus(); }
  });
  addEventListener("scroll", () => drawBar.again?.(), { passive: true });
  addEventListener("resize", stick);
  const observer = new ResizeObserver(stick);
  for (const c of document.querySelectorAll(".choose,.result")) observer.observe(c);
  document.addEventListener("click", onClick);
  wired = true;
}

const setTheme = (t) => { document.documentElement.dataset.theme = t; localStorage.setItem("take-both-theme", t); };
const stick = () => {
  for (const c of document.querySelectorAll(".choose,.result")) c.style.setProperty("--stick", `${Math.min(0, innerHeight - c.offsetHeight)}px`);
  drawBar.again?.();
};

async function onClick(e) {
  if (e.target.closest(".theme")) { setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); return; }
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.tab) { view.tab = d.tab; render(app); }
  else if ("ask" in d) app.askDesks();
  else if (d.decision) pending?.answer(d.decision);
  else if ("see" in d) { const head = $("#ah"); if (head) bringIntoView(head); }
  else if (d.try) {
    const [held, want] = d.try.split("|");
    app.choose({ held: held ? held.split(",") : [], want: want.split(",") });
    render(app);
    $("[data-ask]")?.focus({ preventScroll: true });
  } else if (d.drop) { const [list, id] = d.drop.split(":"); choose(list, id, false); }
  else if (d.copy) {
    navigator.clipboard?.writeText(d.copy).catch(() => {});
    const was = b.textContent;
    b.textContent = "Copied";
    setTimeout(() => { b.textContent = was; }, 1400);
  } else if (d.letter) {
    if (keyState() !== "ok") { view.tab = "say"; render(app); openSettings(); return; }
    const [x, y] = d.letter.split(/[->]/).filter(Boolean);
    view.writing = d.letter;
    view.letterTrouble = null;
    render(app);
    const sent = sendToChat(`Write a short, polite Korean letter to the agency asking whether one company may sign ${name(x)} (${by[x].ko}) and ${name(y)} (${by[y].ko}) in the same programme year. Reply with the Korean letter only.`);
    if (!sent) {
      view.writing = "";
      view.letterTrouble = { key: d.letter, text: "The assistant is not ready yet. Open the AI model settings below and save a key." };
      render(app);
      openSettings();
    }
  } else if (b.id === "useex") { view.words = EXAMPLE; sessionStorage.setItem(KEPT, view.words); drawSay(); $("#words")?.focus(); }
  else if (b.id === "savekey" || b.id === "chkey") openSettings();
  else if (b.id === "send") {
    const text = view.words.trim();
    if (!text) { $("#words")?.focus(); return; }
    if (!sendToChat(text)) {
      view.trouble = "The assistant is not ready yet. Open the AI model settings below and save a key, or pick from the list instead.";
      render(app);
      openSettings();
    }
  }
}

/**
 * One readable line for a failed turn. The runtime's own errors already say what happened
 * and what to do (a refused key, a provider that is down, a limit), so they are shown as they
 * are; anything else gets a line that does not pretend to know more.
 */
function troubleText(error) {
  const said = String(error?.message || "").trim();
  if (!said) return "The assistant stopped without saying why. The full transcript is at the bottom of this page.";
  const key = /\b(401|403|api key|unauthorized|invalid[_ ]api)/i.test(said);
  // The runtime's line for a lost connection names URLs and CORS, which is for developers.
  if (!key && /failed to fetch|network ?error|load failed|cors|https?:\/\//i.test(said)) return "The AI provider could not be reached. Check the connection and try again.";
  if (key && /settings/i.test(said)) return said;
  return `${said}${key ? " Open the AI model settings below and put the key in again." : ""}`;
}

/** Watches the assistant: busy while a turn runs, and the Korean letter it wrote. */
export function watch(live) {
  engine = live;
  const run = live.runTurn.bind(live);
  live.runTurn = async (...args) => {
    view.busy = true;
    view.trouble = "";
    view.said = "";
    const letter = view.writing;
    render(app);
    try {
      const result = await run(...args);
      if (letter) {
        // A turn that refilled the choices answers with the page's own words, which is not a letter.
        const written = app?.chosenThisTurn ? "" : String(result?.text || "").trim();
        if (written) { view.letters[letter] = written; store(LETTERS, view.letters); }
        else view.letterTrouble = { key: letter, text: "The assistant answered without a letter. Try again." };
        view.writing = "";
      } else if (!app?.chosenThisTurn) {
        // The model stopped, asked something back, or never called the tool. The page would
        // otherwise go quiet, because its only sign of life is the choices being filled.
        view.said = String(result?.text || "").trim() || "It replied with nothing.";
      }
      return result;
    } catch (error) {
      view.writing = "";
      // A letter is asked for from an answer card far down the page; say it there, by the button.
      if (letter) view.letterTrouble = { key: letter, text: troubleText(error) };
      else view.trouble = troubleText(error);
      throw error;
    } finally {
      view.busy = false;
      render(app);
      // A letter that was written takes its button's place, so the row of buttons stands for it.
      const card = letter && $(`[data-copy][data-for="${letter}"]`)?.closest(".askline");
      if (card) reveal(card.querySelector(".note, .letter"), card.querySelector(".acts"));
      else if (view.trouble) reveal($("#note .note"), $("#send"));
      else if (view.said) reveal($("#say .readas"), $("#send"));
    }
  };
}

export function render(live) {
  app = live;
  if (!wired) { wire(); drawPicker(); }
  drawLeft();
  drawAnswers();
  drawDesks();
  drawConsent();
  stick();
}
