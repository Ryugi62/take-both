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
    check("a seventh wish is refused with a reason", "at most 6" in page.inner_text("#note") and not page.is_checked('input[data-list="want"][data-id="local"]'))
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
