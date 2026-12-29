# Take Both? SPEC (v0.1, 2026-12-25)

kind: service

## 0. Purpose
For founders in Korea (and the people who advise them) who are about to sign a second support programme. Not a chatbot about grants, but a check that asks every agency's own site and shows the sentence that cancels a pair.

## 1. Success, deadline, out of scope
- Every answer shows the Korean sentence, page and notice it came from.
- An answer that was not asked for, or was declined, is never shown as a yes.
- The organiser's check passes on all five public addresses.
- 100 plain-language questions measured with a small open model: one notice only, both notices, and this site.
- Deadline: 2027-01-11 11:00 US Eastern (2027-01-12 01:00 KST). Public address and measurement by 2027-01-02.
- Out of scope: eligibility checks, applications, programmes outside the 12, years other than 2026.

## 2. Limits
- Static files only. No server, no paid service, no publisher key.
- Desks publish public notice text only. No agency logos. Every desk says it is unofficial.
- The vendored runtime is not edited.

## 3. Words
| Word | Meaning | In code |
|---|---|---|
| programme | one support programme in one 2026 notice | `PROGRAMMES[]` |
| clause | one exclusion sentence turned into a rule | `rules[]` |
| desk | an agency's site with its own agent and clauses | `SITES`, `DESKS` |
| held / want | signed in an earlier year / wanted now or later | `held`, `want` |
| receipt | the sentence, page and notice behind an answer | `receipts[]` |
| one-sided | only one of the two notices names the other | `oneSided` |

## 4. Who decides what
- The model reads the visitor's words, fills in the choices and calls the desks.
- `src/verdict.mjs` decides. It has no model, page or network in it.
- `sites/main/collector.js` keeps the desk's own data, not the model's retelling of it.

## 5. Acceptance
- AC-1 Given two programmes and no key, when the visitor allows both desks, then the answer and its receipt appear. (`tests/e2e.py`)
- AC-2 Given a card is open, when nothing was pressed, then no request has left for a desk. (`tests/e2e.py`)
- AC-3 Given a desk was declined or is down, then the pair says Not checked. (`tests/e2e.py`, `tests/answers.test.mjs`)
- AC-4 Given a sentence, when the assistant runs, then earlier funding is not sent to a desk, also when the model asks before filling the choices or the desk was always allowed. The needed desk can still be asked after that. (`tests/e2e.py`)
- AC-5 Given a desk agent that skips its tool, when it was allowed, then the page reads the clauses itself. (`tests/e2e.py`)
- AC-6 Every Korean sentence is found on the page it cites. (`tests/quotes.test.mjs`)
- AC-7 A desk's reply counts only for its own programmes and only with a source. (`tests/answers.test.mjs`)
- AC-8 Given a button at the edge of the screen, when its turn fails or answers just past that edge, then the page moves only until the line is in view, and stays put when it already is. (`tests/e2e.py`)

## 6. Layout
data/ (clauses) → src/ (decisions and words) → sites/ (pages) → scripts/build.mjs → dist/
