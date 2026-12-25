# Measurement

100 questions, three ways, two small open models (Granite 4.0 micro 3B and Qwen3.5 4B, both 8-bit, temperature 0) on a free GPU.

- `one`: the model reads the notice pages of one programme. `both`: the pages of both programmes. `site`: the published prompt and tools, and the page decides.
- The pages given to the model are only the ones that hold the exclusion clauses. That is easier than reading the whole notice.
- The right answers come from the same clauses the site uses. So `site` measures whether the model understood the question and asked the right desks. It does not prove that the clauses were read correctly. That is checked separately against the notice text.
- In `site` the desks' own agents are left out: a desk replies that its clauses are on the page, as when a small model skips the desk's tool.
- `dev` questions were used while writing the prompt. Round 1 is before the prompt was fixed, round 2 after. `dev-questions-as-asked.json` has the answers as they stood then: four bans were found later on a second reading.
- `final` questions use other wordings and other pairs and were asked once, after the prompt was fixed.
- `final-with-reminder` repeats the final questions after one more change (the page points out programme names the model dropped). They are no longer new questions, so the reported numbers stay those of `final`.
