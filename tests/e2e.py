"""Clicks through the running local sites (scripts/serve.mjs) in headless Chrome.

The model is a script answered at api.otari.ai, so no key and no money are used. Usage: python3 tests/e2e.py [chrome path]
"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

MAIN = os.environ.get("MAIN_URL", "http://localhost:8090/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CHROME")
checks = []


def check(name, ok, detail=""):
    checks.append(ok)
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  <- {detail}"))


def open_main(browser, contacted=None, block=None):
    context = browser.new_context(viewport={"width": 1280, "height": 900})
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if contacted is not None:
        page.on("request", lambda r: contacted.append(r.url) if not r.url.startswith(MAIN) else None)
    if block:
        page.route(block, lambda route: route.abort())
    page.goto(MAIN)
    page.wait_for_function("window.__nsweb")
    page.wait_for_function("!document.querySelector('#assistant-status').textContent.startsWith('Connecting')")
    return page


def pick(page, held=(), want=()):
    for kind, ids in (("held", held), ("want", want)):
        for i in ids:
            page.check(f'input[data-list="{kind}"][data-id="{i}"]')


def answer(page, decisions):
    page.click("#askbar [data-ask]")
    for d in decisions:
        page.click(f'#consents [data-decision="{d}"]')
    page.wait_for_function("!document.querySelector('#askbar').textContent.includes('Asking')", timeout=30000)


def scripted(page, steps, seen):
    """Each step is a tool call (name, args) or a final text. Agents are told apart by their first tool."""
    def reply(route):
        if route.request.method == "OPTIONS":
            return route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        if not route.request.url.endswith("/chat/completions"):
            return route.fulfill(status=404, headers={"access-control-allow-origin": "*"}, body="{}")
        body = json.loads(route.request.post_data)
        seen.append(body)
        step = steps(body, len(seen))
        if step is None:
            return route.fulfill(status=400, headers={"access-control-allow-origin": "*", "content-type": "application/json"}, body=json.dumps({"error": {"message": "lost"}}))
        message = {"role": "assistant", "content": step if isinstance(step, str) else None}
        if not isinstance(step, str):
            message["tool_calls"] = [{"index": i, "id": f"c{len(seen)}_{i}", "type": "function", "function": {"name": n, "arguments": json.dumps(a)}} for i, (n, a) in enumerate(step)]
        chunk = {"id": "x", "object": "chat.completion.chunk", "model": body["model"], "choices": [{"index": 0, "delta": message, "finish_reason": "stop" if isinstance(step, str) else "tool_calls"}]}
        route.fulfill(status=200, headers={"access-control-allow-origin": "*", "content-type": "text/event-stream"}, body=f"data: {json.dumps(chunk)}\n\ndata: [DONE]\n\n")
    page.route("https://api.otari.ai/**", reply)


def unfold(page):
    """The assistant's own chat is folded away on the page; open it to type straight into it."""
    page.evaluate("document.querySelectorAll('.transcript').forEach((d) => { d.open = true; })")


def say(page, text):
    unfold(page)
    if page.locator("#ns-key").is_visible():
        page.fill("#ns-key", "test-key-not-real")
        page.click("#ns-apply")
        # Saving a key reloads the page, so the chat is folded away again.
        page.wait_for_function("window.__nsweb && document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
        unfold(page)
    page.fill("#ns-input", text)
    page.press("#ns-input", "Enter")


def tool_results(body):
    return [m for m in body["messages"] if m["role"] == "tool"]


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True)

    seen = []
    page = open_main(browser, contacted=seen)
    pick(page, want=["pre", "local"])
    check("nothing is contacted before Allow", seen == [], seen[:3])
    page.click("#askbar [data-ask]")
    card = page.inner_text("#consents")
    check("the card shows who and the exact text", page.evaluate("new URL(document.querySelector('#desks .desk[data-s=\\'waiting\\'] a, #desks .desk a').href).host") in card and "Exclusion rules for: Pre-Startup Package" in card, card)
    check("still nothing contacted while the card waits", seen == [], seen[:3])
    page.click('#consents [data-decision="allow"]')
    page.click('#consents [data-decision="allow"]')
    page.wait_for_selector('#answers li[data-a="no"]')
    text = page.inner_text("#answers")
    check("picking gives the one-sided No with its source", "Only the Local Business Growth notice names" in text, text)
    check("the notice sheet points at page 32", "list on page 32" in page.inner_text("#answers"), page.inner_text("#answers"))
    check("no model was called", not any("otari" in u for u in seen), seen)
    check("no page errors", page.errors == [], page.errors)
    page.uncheck('input[data-list="want"][data-id="local"]')
    pick(page, held=["restart"], want=["youth"])
    check("a new programme needs its own desk", "Ask 1 desk" in page.inner_text("#askbar"), page.inner_text("#askbar"))
    page.context.close()

    page = open_main(browser)
    pick(page, want=["pre", "local"])
    answer(page, ["decline", "decline"])
    text = page.inner_text("#answers")
    check("declining both never becomes a yes", page.locator('#answers li[data-a="unchecked"]').count() == 1 and "That is not a yes" in text, text)
    page.context.close()

    page = open_main(browser, block="http://localhost:8093/**" if "localhost" in MAIN else "https://take-both-small-business.vercel.app/**")
    pick(page, want=["pre", "local"])
    answer(page, ["allow", "allow"])
    check("a desk that is down is shown as not checked", "Did not answer" in page.inner_text("#desks") and page.locator('#answers li[data-a="unchecked"]').count() == 1, page.inner_text("#desks"))
    page.context.close()

    page = open_main(browser)
    pick(page, want=["pre", "youth", "restart"])
    answer(page, ["allow", "allow"])
    check("the only working order is found", "1 of 6 orders works" in page.inner_text("#answers"), page.inner_text("#answers"))
    pick(page, want=["early", "scaleup", "univ"])
    page.click('input[data-list="want"][data-id="local"]')
    check("a seventh wish is refused with a reason", "up to 6" in page.inner_text("#limit") and not page.is_checked('input[data-list="want"][data-id="local"]'))
    line = page.locator(".row-note")
    pressed = page.locator('input[data-list="want"][data-id="local"]')
    check("the refusal sits right under the pressed row", line.count() == 1 and "up to 6" in line.inner_text()
          and page.evaluate("(i) => i.closest('.row').nextElementSibling.classList.contains('row-note')", pressed.element_handle()))
    page.wait_for_timeout(500)
    box = line.bounding_box(); vh = page.viewport_size["height"]
    check("the refusal is on screen where the finger is", box and box["y"] >= 0 and box["y"] + box["height"] <= vh, box)
    page.click('input[data-list="want"][data-id="univ"]')
    check("the refusal goes once another box is pressed", page.locator(".row-note").count() == 0 and page.inner_text("#limit") == "")
    page.context.close()

    for lazy in (False, True):
        page = open_main(browser)
        bodies = []

        def steps(body, _n):
            tools = [t["function"]["name"] for t in body.get("tools", [])]
            done = len(tool_results(body))
            if "website_get_exclusion_rules" in tools:
                ids = ["youth"] if "Youth" in json.dumps(body["messages"][-1]) else ["local"]
                return "Sure, ask me anything." if lazy or done else [("website_get_exclusion_rules", {"programmes": ids})]
            if done == 0:
                return [("website_set_choices", {"earlier": ["pre"], "this_year": ["youth"], "want": ["local"]})]
            if done == 1:
                todo = json.loads(tool_results(body)[0]["content"])
                todo = todo.get("result", todo) if "askNow" not in json.dumps(todo.get("askNow", "")) else todo
                ask = json.loads(json.dumps(todo)).get("askNow") or todo["receipts"][0]["result"]["askNow"]
                return [(a["tool"], {"request": a["request"]}) for a in ask]
            if done == 3:
                return [("website_get_answers", {})]
            return "Good news, you can take both in the same year."

        scripted(page, steps, bodies)
        say(page, "I finished the Pre-Startup Package last year. Can I do the Youth Startup Academy and Local Business Growth together this year?")
        for _ in range(2):
            page.click('#consents [data-decision="allow"]', timeout=20000)
        page.wait_for_function("document.querySelector('#ns-msgs').textContent.includes('I read this as')", timeout=30000)
        text = page.inner_text("#answers")
        which = "a desk agent that skips its tool" if lazy else "the assistant"
        check(f"{which}: the page fills and answers", "Youth Startup Academy + Local Business Growth" in text and "Not in the same year" in text and "DEPENDS" in page.inner_text("#ns-msgs"), text + page.inner_text("#ns-msgs")[-600:])
        chat = page.inner_text("#ns-msgs")
        check(f"{which}: a model that turns the No into a yes is not repeated", "you can take both" not in chat and "NO. Not in the same year" in chat, chat[-700:])
        check(f"{which}: earlier funding never reaches a desk", not any("Pre-Startup" in b["messages"][-1].get("content", "") for b in bodies if "website_get_exclusion_rules" in json.dumps(b.get("tools", [])) and b["messages"][-1]["role"] == "user"))
        check(f"{which}: no page errors", page.errors == [], page.errors)
        page.context.close()

    page = open_main(browser)

    def steps(body, _n):
        tools = [t["function"]["name"] for t in body.get("tools", [])]
        done = len(tool_results(body))
        if done == 1:
            check("a dropped programme is pointed out to the model once", "also named Startup University" in tool_results(body)[0]["content"], tool_results(body)[0]["content"])
        return [("website_set_choices", {"earlier": [], "this_year": [], "want": ["scaleup"]})] if done < 2 else "They do not conflict."

    scripted(page, steps, [])
    say(page, "I'm an alumnus of the Startup University. Can I go for the Scale-Up Package?")
    page.wait_for_function("document.querySelector('#ns-msgs').textContent.includes('I read this as')", timeout=30000)
    chat = page.inner_text("#ns-msgs")
    check("a model that keeps dropping it cannot hide that from the visitor", "You also named Startup University" in chat and "do not conflict" not in chat, chat[-500:])
    page.context.close()

    page = open_main(browser)
    letter = "[이름]입니다. 두 사업을 같은 해에 협약해도 되는지 여쭙니다."

    def steps(body, _n):
        tools = [t["function"]["name"] for t in body.get("tools", [])]
        done = len(tool_results(body))
        if "website_get_exclusion_rules" in tools or "website_set_choices" not in tools:
            return letter
        return [[("website_set_choices", {"earlier": [], "this_year": [], "want": ["global", "region"]})], [("agency_letter_writer", {"request": "write it"})], "done"][min(done, 2)]

    scripted(page, steps, [])
    say(page, "Write the agency a message about Global Startup Academy and the Regional Startup Package")
    page.wait_for_function("document.querySelector('#ns-msgs').textContent.includes('I read this as')", timeout=30000)
    chat = page.inner_text("#ns-msgs")
    check("a letter request keeps the page's answer and the model's text", "has not been asked yet" in chat and "done" in chat, chat[-500:])
    page.context.close()

    # The page's own text box and its two buttons on an answer card, all driving the same engine.
    page = open_main(browser)
    def steps2(body, _n):
        asked = json.dumps(body["messages"])
        if "Korean letter" in asked or len(tool_results(body)):
            return letter
        return [("website_set_choices", {"earlier": [], "this_year": [], "want": ["global", "region"]})]

    scripted(page, steps2, [])
    unfold(page)
    page.fill("#ns-key", "test-key-not-real")
    page.click("#ns-apply")
    page.wait_for_function("document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
    page.click('[data-tab="say"]')
    page.click("#useex")
    page.fill("#words", "Can I take Global Startup Academy and the Regional Startup Package together?")
    page.click("#send")
    page.wait_for_function("document.querySelector('#say').textContent.includes('I read this as')", timeout=30000)
    check("the page's own text box fills the choices", "Global Startup Academy" in page.inner_text(".readas"), page.inner_text("#say"))
    answer(page, ["allow", "allow"])
    page.click("[data-letter]")
    page.wait_for_selector(".letter", timeout=30000)
    check("the Korean letter lands on the card it was asked from", letter in page.inner_text("#answers .letter") and "Copy the Korean" in page.inner_text("#answers"), page.inner_text("#answers .askline"))
    check("no page errors in the page's own box and letter", page.errors == [], page.errors)
    page.context.close()

    # A notice whose same-year exclusion reaches only its own list must not be retold as a
    # general bar, and the panel a visitor switched away from must leave the page.
    page = open_main(browser)
    pick(page, want=["pre", "global"])
    answer(page, ["allow", "allow"])
    text = page.inner_text("#answers")
    check("a narrow exclusion is not retold as a general bar",
          "reaches only global-related programmes" in text and "general line about other startup funding" not in text, text)
    page.uncheck('input[data-list="want"][data-id="pre"]')
    pick(page, want=["region"])
    answer(page, ["allow"])
    text = page.inner_text("#answers")
    check("a notice that permits anything off its list is not turned into a yes",
          "Regional Startup Package notice allows it" in text and "That is not a yes" in text
          and page.locator('#answers li[data-a="yes"]').count() == 0, text)
    page.click('[data-tab="say"]')
    page.click('[data-tab="pick"]')
    check("the box for saying it in your own words leaves the page",
          page.locator("#words").count() == 1 and not page.locator("#words").is_visible()
          and page.evaluate("getComputedStyle(document.querySelector('#say')).display") == "none")
    page.context.close()

    # What was ticked survives a refresh, a stale consent card is taken back, and the answers
    # take the keyboard when they arrive.
    page = open_main(browser)
    pick(page, want=["pre", "local"])
    answer(page, ["allow", "allow"])
    check("the answers take the keyboard when they arrive",
          page.evaluate("document.activeElement.id") == "ah", page.evaluate("document.activeElement.id"))
    page.reload()
    page.wait_for_function("window.__nsweb")
    check("a refresh keeps what was ticked",
          page.is_checked('input[data-list="want"][data-id="pre"]') and page.is_checked('input[data-list="want"][data-id="local"]'),
          page.inner_text("#picker")[:200])
    check("a refresh keeps what the desks already said",
          page.locator('#answers li.pair').count() >= 1 and page.locator("#askbar [data-ask]").count() == 0
          and page.locator('#answers li[data-a="wait"]').count() == 0, page.inner_text("#answers")[:300])
    page.uncheck('input[data-list="want"][data-id="pre"]')
    page.uncheck('input[data-list="want"][data-id="local"]')
    pick(page, want=["early", "strong"])
    page.click("#askbar [data-ask]")
    page.wait_for_selector("#consents .consent")
    page.uncheck('input[data-list="want"][data-id="early"]')
    page.uncheck('input[data-list="want"][data-id="strong"]')
    check("a card for choices that are gone is taken back",
          page.locator("#consents .consent").count() == 0 and "You declined" not in page.inner_text("#desks"), page.inner_text("#desks"))
    page.context.close()

    # Everything the dark theme shows in the assistant's own settings has to be readable.
    page = open_main(browser)
    page.evaluate("document.documentElement.dataset.theme = 'dark'")
    unfold(page)
    page.wait_for_selector("#ns-key")
    dim = page.evaluate("""() => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => {
        const x = Number(v) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const bad = [];
      for (const el of document.querySelectorAll('.ns-settings-body input, .ns-settings-body select, .ns-settings-body a, #agent-app .ns-key-help a')) {
        if (!el.offsetParent) continue;
        const s = getComputedStyle(el);
        let bg = s.backgroundColor, node = el;
        while (/rgba\(0, 0, 0, 0\)|transparent/.test(bg) && node.parentElement) { node = node.parentElement; bg = getComputedStyle(node).backgroundColor; }
        const [a, b] = [lum(s.color), lum(bg)].sort((x, y) => y - x);
        const ratio = (a + 0.05) / (b + 0.05);
        if (ratio < 4.5) bad.push([el.tagName + (el.name || el.className || ''), s.color, bg, Math.round(ratio * 100) / 100]);
      }
      return bad;
    }""")
    check("the dark theme keeps the AI settings readable", dim == [], dim)
    page.context.close()

    # A turn that fails has to say so on the page, because the transcript is folded away.
    for case, status, want in (("a refused key", 401, "key"), ("a provider that is down", 503, "503")):
        page = open_main(browser)
        page.route("https://api.otari.ai/**", lambda route: route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
                   if route.request.method == "OPTIONS" else
                   route.fulfill(status=status, headers={"access-control-allow-origin": "*", "content-type": "application/json"},
                                 body=json.dumps({"error": {"message": "no good"}})))
        unfold(page)
        page.fill("#ns-key", "test-key-not-real")
        page.click("#ns-apply")
        page.wait_for_function("document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
        page.click('[data-tab="say"]')
        page.click("#useex")
        page.click("#send")
        page.wait_for_selector("#note .note", timeout=30000)
        note = page.inner_text("#note")
        check(f"{case} is said on the page", "did not go through" in note and want in note.lower(), note)
        page.context.close()

    # A letter asked for from an answer card far down the page fails where it was pressed, and a
    # lost connection is told without URLs. The open tab survives the reload a saved key causes.
    for case, fail, want in (("a refused key", "key", "key"), ("a lost connection", "drop", "could not be reached")):
        page = open_main(browser)
        page.set_viewport_size({"width": 390, "height": 800})
        pick(page, want=["global", "kexport"])
        answer(page, ["allow", "allow"])
        unfold(page)
        page.fill("#ns-key", "test-key-not-real")
        page.click("#ns-apply")
        page.wait_for_function("window.__nsweb && document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
        if fail == "key":
            page.route("https://api.otari.ai/**", lambda route: route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
                       if route.request.method == "OPTIONS" else
                       route.fulfill(status=401, headers={"access-control-allow-origin": "*", "content-type": "application/json"}, body=json.dumps({"error": {"message": "no good"}})))
        else:
            page.route("https://api.otari.ai/**", lambda route: route.abort())
        button = page.locator("[data-letter]").first
        button.scroll_into_view_if_needed()
        button.click()
        page.wait_for_selector(".askline .note", timeout=30000)
        line = page.locator(".askline .note").first
        text = line.inner_text()
        box = line.bounding_box()
        check(f"a failed letter ({case}) is said by the button, inside the screen",
              want in text.lower() and box and 0 <= box["y"] and box["y"] + box["height"] <= 800 and page.inner_text("#note").strip() == "", (text, box, page.inner_text("#note")))
        check(f"the failed letter line ({case}) has no developer words and names the settings once",
              not any(w in text for w in ("http", "CORS", "fetch")) and text.lower().count("settings") <= 1, text)
        # The same press with the button on the bottom edge: the line would land below the screen.
        # A press higher up already shows the line, and then the page must stay where it is.
        for w, h in ((320, 640), (390, 844), (1280, 800)):
            page.set_viewport_size({"width": w, "height": h})
            for place, edge in (("bottom edge", True), ("middle", False)):
                button.evaluate("(b, edge) => { const r = b.getBoundingClientRect(); scrollBy({ top: edge ? r.bottom - innerHeight + 8 : r.top - innerHeight / 2, behavior: 'instant' }); }", edge)
                page.wait_for_timeout(200)
                before = page.evaluate("scrollY")
                button.click()
                page.wait_for_function("document.querySelector('.askline .note') && !document.querySelector('[data-letter][disabled]')", timeout=30000)
                page.wait_for_timeout(900)
                box, after = page.locator(".askline .note").first.bounding_box(), page.evaluate("scrollY")
                seen = 0 <= box["y"] and box["y"] + box["height"] <= h
                check(f"a letter that failed ({case}) from the {place} at {w} is in view" + ("" if edge else " and the page stays put"),
                      seen and (edge or after == before), (box, h, before, after))
        page.context.close()

    # A model can ask a desk nobody needs, about funding the visitor already had. The page says that
    # stays here, so it refuses by itself: no card, no contact.
    seen = []
    page = open_main(browser, contacted=seen)

    def steps(body, _n):
        tools = [t["function"]["name"] for t in body.get("tools", [])]
        done = len(tool_results(body))
        if "website_get_exclusion_rules" in tools:
            return "Noted." if done else [("website_get_exclusion_rules", {"programmes": ["youth"]})]
        if done == 0:
            return [("website_set_choices", {"earlier": ["pre"], "this_year": [], "want": ["youth"]})]
        if done == 1:
            peers = {("sme" if "sme" in n else "pre"): n for n in tools if not n.startswith("website_") and ("sme" in n or "startup_agency" in n)}
            return [(peers["pre"], {"request": "Exclusion rules for: Pre-Startup Package"}), (peers["sme"], {"request": "Exclusion rules for: Youth Startup Academy"})]
        return "Done."

    scripted(page, steps, [])
    say(page, "I finished the Pre-Startup Package last year. Can I do the Youth Startup Academy?")
    page.click('[data-tab="say"]')
    page.wait_for_selector("#consents .sent", timeout=20000)
    asked = [page.inner_text("#consents .sent")]
    page.click('#consents [data-decision="allow"]')
    for _ in range(100):
        page.wait_for_timeout(100)
        if page.locator("#consents .sent").count():
            asked.append(page.inner_text("#consents .sent"))
            page.click('#consents [data-decision="allow"]')
        if page.locator("#say .readas, #note .note").count():
            break
    check("a desk nobody needs is never asked about earlier funding", asked == ["Exclusion rules for: Youth Startup Academy"]
          and not any(page.evaluate("[...document.querySelectorAll('#desks .desk')].find((d) => d.textContent.includes('Startup Agency')).querySelector('a').href") in u for u in seen)
          and "You declined" not in page.inner_text("#desks") and "I read this as" in page.inner_text("#say"), (asked, page.inner_text("#desks"), page.inner_text("#say")))
    page.context.close()

    # The same model can ask before it has filled the choices at all, so the page cannot yet tell what is
    # needed. It refuses then too, also a desk the visitor once always allowed, and the needed desk still follows.
    for case in ("nothing ticked", "choices ticked", "desk always allowed"):
        seen, bodies_early = [], []
        page = open_main(browser, contacted=seen)
        if case != "nothing ticked":
            page.click('[data-tab="pick"]')
        if case == "choices ticked":
            pick(page, held=["pre"], want=["youth"])
        unfold(page)
        page.fill("#ns-key", "test-key-not-real")
        page.click("#ns-apply")
        page.wait_for_function("window.__nsweb && document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
        if case == "desk always allowed":
            pick(page, want=["pre"])
            answer(page, ["always"])
            page.uncheck('input[data-list="want"][data-id="pre"]')

        def steps(body, _n):
            tools = [t["function"]["name"] for t in body.get("tools", [])]
            done = len(tool_results(body))
            if "website_get_exclusion_rules" in tools:
                return "Noted." if done else [("website_get_exclusion_rules", {"programmes": ["youth" if "Youth" in json.dumps(body["messages"][-1]) else "pre"]})]
            peers = {("sme" if "sme" in n else "pre"): n for n in tools if not n.startswith("website_") and ("sme" in n or "startup_agency" in n)}
            return [[(peers["pre"], {"request": "Exclusion rules for: Pre-Startup Package"})],
                    [("website_set_choices", {"earlier": ["pre"], "this_year": [], "want": ["youth"]})],
                    [(peers["sme"], {"request": "Exclusion rules for: Youth Startup Academy"})],
                    "Done."][min(done, 3)]

        host = page.evaluate("[...document.querySelectorAll('#desks .desk')].find((d) => d.textContent.includes('Startup Agency')).querySelector('a').href")
        seen.clear()
        scripted(page, steps, bodies_early)
        say(page, "I finished the Pre-Startup Package last year. Can I do the Youth Startup Academy?")
        page.click('[data-tab="say"]')
        asked = []
        for _ in range(200):
            page.wait_for_timeout(100)
            if page.locator("#consents .sent").count():
                asked.append(page.inner_text("#consents .sent"))
                page.click('#consents [data-decision="allow"]')
            elif page.locator("#say .readas, #note .note").count() and page.locator("#answers li").count():
                break
        told = [b for b in bodies_early if "website_get_exclusion_rules" in json.dumps(b.get("tools", [])) and any("Pre-Startup Package" in json.dumps(m) for m in b["messages"] if m["role"] == "user")]
        check(f"asked before the choices were filled, earlier funding stays here ({case})",
              asked == ["Exclusion rules for: Youth Startup Academy"] and not any(host in u for u in seen) and not told, (asked, [u for u in seen if host in u], len(told)))
        check(f"and the needed desk still answers ({case})", "I read this as" in page.inner_text("#say") and "Youth Startup Academy" in page.inner_text("#answers")
              and "Not checked" not in page.inner_text("#answers") and page.errors == [], (page.inner_text("#say"), page.inner_text("#answers"), page.errors))
        page.context.close()

    # The desks answered and then the model ran out of time retelling it. The page works the answer
    # out itself, so this is not a failure. A model lost before the desks were asked still is one.
    for case, lost_after, fine in (("after the desks answered", 3, True), ("before any desk was asked", 1, False)):
        page = open_main(browser)

        def steps(body, _n):
            tools = [t["function"]["name"] for t in body.get("tools", [])]
            done = len(tool_results(body))
            if "website_get_exclusion_rules" in tools:
                ids = ["youth"] if "Youth" in json.dumps(body["messages"][-1]) else ["local"]
                return "Noted." if done else [("website_get_exclusion_rules", {"programmes": ids})]
            if done >= lost_after:
                return None
            if done == 0:
                return [("website_set_choices", {"earlier": [], "this_year": [], "want": ["youth", "local"]})]
            todo = json.loads(tool_results(body)[0]["content"])
            ask = todo.get("askNow") or todo.get("result", {}).get("askNow") or todo["receipts"][0]["result"]["askNow"]
            return [(a["tool"], {"request": a["request"]}) for a in ask]

        scripted(page, steps, [])
        say(page, "Can I do the Youth Startup Academy and Local Business Growth together?")
        page.click('[data-tab="say"]')
        if fine:
            for _ in range(2):
                page.click('#consents [data-decision="allow"]', timeout=20000)
        page.wait_for_selector("#say .readas, #note .note", timeout=60000)
        page.wait_for_timeout(300)
        said, note, text = page.inner_text("#say"), page.inner_text("#note"), page.inner_text("#answers")
        if fine:
            check(f"a model lost {case} does not hide the page's answer", "I read this as" in said and note.strip() == "" and "Not in the same year" in text, (said, note, text))
        else:
            check(f"a model lost {case} is still said to have failed", "did not go through" in note and "I read this as" not in said, (said, note))
        page.context.close()

    page = open_main(browser)
    page.click('[data-tab="say"]')
    page.reload()
    page.wait_for_function("window.__nsweb")
    check("the open tab survives a reload", page.get_attribute('[data-tab="say"]', "aria-selected") == "true" and page.locator("#words").is_visible())
    page.context.close()

    # A letter that was written, from a button on the bottom edge, shows up without scrolling. So does
    # a refused turn from the text box, whose line sits above the box and can be past the top.
    page = open_main(browser)
    page.set_viewport_size({"width": 390, "height": 640})
    pick(page, want=["global", "kexport"])
    answer(page, ["allow", "allow"])
    unfold(page)
    page.fill("#ns-key", "test-key-not-real")
    page.click("#ns-apply")
    page.wait_for_function("window.__nsweb && document.querySelector('#assistant-status').textContent.includes('connected')", timeout=15000)
    scripted(page, lambda body, _n: letter, [])
    page.locator("[data-letter]").first.evaluate("b => scrollBy({ top: b.getBoundingClientRect().bottom - innerHeight + 8, behavior: 'instant' })")
    page.wait_for_timeout(200)
    page.locator("[data-letter]").first.click()
    page.wait_for_selector(".letter", timeout=30000)
    page.wait_for_timeout(900)
    box = page.locator(".letter").first.bounding_box()
    check("a letter written from the bottom edge is in view", 0 <= box["y"] and box["y"] + box["height"] <= 640, box)
    page.unroute("https://api.otari.ai/**")
    page.route("https://api.otari.ai/**", lambda route: route.abort())
    page.click('[data-tab="say"]')
    page.fill("#words", "Can I take two of these?")
    page.locator("#send").evaluate("b => scrollBy({ top: b.getBoundingClientRect().top - 8, behavior: 'instant' })")
    page.wait_for_timeout(200)
    page.click("#send")
    page.wait_for_selector("#note .note", timeout=30000)
    page.wait_for_timeout(900)
    box = page.locator("#note .note").bounding_box()
    check("a refused turn from the text box is in view", 0 <= box["y"] and box["y"] + box["height"] <= 640, box)
    page.context.close()

    # A model that answers with a question instead of filling the choices leaves the page quiet.
    page = open_main(browser)
    scripted(page, lambda body, _n: "Which year did you sign that one?", [])
    say(page, "Can I take two of these?")
    page.click('[data-tab="say"]')
    page.wait_for_function("document.querySelector('#say').textContent.includes('without filling the choices')", timeout=30000)
    check("a question back from the assistant is shown next to the box", "Which year did you sign" in page.inner_text("#say"), page.inner_text("#say"))
    check("no page errors in the failure paths", page.errors == [], page.errors)
    page.context.close()
    browser.close()

if os.environ.get("SAVE_REQUESTS"):
    # The exact prompts and tools the runtime sends, for measure/.
    sent = {}
    for b in bodies:
        tools = [t["function"]["name"] for t in b.get("tools", [])]
        key = "front" if "website_set_choices" in tools else b["messages"][0]["content"].split(",")[0].replace("You are the clerk at the ", "")
        sent[key] = {"system": b["messages"][0]["content"], "tools": b["tools"], "last": b["messages"][-3:]}
    json.dump(sent, open(os.environ["SAVE_REQUESTS"], "w"), ensure_ascii=False, indent=1)
print(f"{sum(checks)}/{len(checks)} passed")
sys.exit(0 if all(checks) else 1)
