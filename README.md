# Take Both?

Two Korean startup grants can each look fine and still cancel each other. The sentence that cancels them is often written in only one of the two notices. Take Both? asks each agency's own desk and shows which pairs clash, in what order you can take them, and the sentence that says so.

Five static sites, five addresses: one main site and four unofficial agency desks. Each desk holds only its own notices. The main site holds names and no rules, so it has to ask.

## Run it

Needs Node 22+.

    node scripts/build.mjs local
    node scripts/serve.mjs        # http://localhost:8090

Picking works without an AI key. Saying it in your own words needs a key from a provider you choose.

## Check it

    node --test tests/verdict.test.mjs tests/answers.test.mjs
    node scripts/matrix.mjs       # all 66 pairs and every order
    python3 tests/e2e.py <path to Chrome>   # needs Playwright and the local sites running
    python3 tests/contrast.py     # text contrast, both themes, Chromium and WebKit

`tests/quotes.test.mjs` looks up every Korean sentence on the page it cites. It needs the notices as text (`NOTICE_TEXT_DIR`), which are not in this repository.

## Measured

100 new questions, asked once. On the 72 that the notices settle, a 3B model reading both notices got 25 right. The same model asking the desks got 60. A 4B model went from 53 to 72. How it was measured, and what it does not prove: `measure/README.md`.

A notice can say four things about same-year funding it never names by name: nothing at all, a
general bar, a bar that reaches only its own closed list, or a permission for anything off that
list. `data/notices.mjs` keeps them apart, because reading the last two as a general bar puts a
sentence on the page that the notice does not have.

## Limits

These are 2026 rules from 11 public notices, turned into data by hand. Next year's notices can change. The agency decides. The desks are demos and are not run by the agencies.

`vendor/agentify-website` is copied unchanged from the Open Agentic Web repository under Apache-2.0.
