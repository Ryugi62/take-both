"""Asks a small open model the same 100 questions three ways and records every reply.

one   the model reads the notice pages of one programme (same year: the one named first; after: the one wanted now)
both  the model reads the notice pages of both programmes
site  the model runs the published network's prompt and tools; the page decides
"""
import json, os, re, subprocess, sys, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ASK = """You answer whether one company can combine two Korean startup support programmes, using only the notice pages below.
On the first line write exactly one of these words:
NO = a notice forbids it
DEPENDS = a notice allows it only under a condition
YES = the notices say it is allowed
UNSETTLED = the notices do not settle it
On the second line give the reason in one sentence."""
WORDS = {"NO": "no", "DEPENDS": "depends", "YES": "yes", "UNSETTLED": "open"}
LABELS = {"no": "NO", "depends": "DEPENDS", "yes": "YES", "ask": "ASK THEM", "silent": "NOT WRITTEN", "unchecked": "NOT CHECKED"}
same_group = lambda a: "open" if a in ("ask", "silent") else a


class Page:
    def __init__(self, node):
        self.p = subprocess.Popen([node, os.path.join(HERE, "page.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.lock = threading.Lock()

    def __call__(self, **state):
        with self.lock:
            self.p.stdin.write(json.dumps(state) + "\n"); self.p.stdin.flush()
            return json.loads(self.p.stdout.readline())


class Model:
    def __init__(self, url, thinking_off):
        self.url, self.extra = url, ({"chat_template_kwargs": {"enable_thinking": False}} if thinking_off else {})

    def __call__(self, messages, tools=None, limit=700):
        body = {"model": "m", "messages": messages, "temperature": 0, "seed": 1, "max_tokens": limit, **self.extra, **({"tools": tools, "tool_choice": "auto"} if tools else {})}
        req = urllib.request.Request(self.url + "/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
        for wait in (3, 10, None):
            try:
                r = json.load(urllib.request.urlopen(req, timeout=900))
                return r["choices"][0]["message"], r.get("usage", {})
            except urllib.error.HTTPError as e:
                return {"content": "", "error": e.read().decode()[:300]}, {}
            except Exception as e:
                if wait is None: return {"content": "", "error": repr(e)}, {}
                time.sleep(wait)


def reading(model, q, pages, ids):
    text = "\n\n".join(f"=== Notice of {pages[i]['name']} ===\n{pages[i]['text']}" for i in ids)
    msg, usage = model([{"role": "system", "content": ASK}, {"role": "user", "content": f"{text}\n\nQuestion: {q['text']}"}], limit=200)
    said = re.search(r"\b(NO|DEPENDS|YES|UNSETTLED)\b", msg.get("content") or "")
    return {"answer": WORDS[said.group(1)] if said else None, "reply": msg.get("content"), "error": msg.get("error"), "tokens": usage.get("prompt_tokens")}


def site(model, q, front, page):
    messages = [{"role": "system", "content": front["system"]}, {"role": "user", "content": q["text"]}]
    chosen, asked, calls, final, error, reminded = {}, [], [], None, None, False
    for _ in range(12):
        msg, _u = model(messages, front["tools"])
        if msg.get("error"): error = msg["error"]; break
        todo = msg.get("tool_calls") or []
        if not todo: final = msg.get("content") or ""; break
        messages.append({"role": "assistant", "content": msg.get("content"), "tool_calls": todo})
        for c in todo:
            name = c["function"]["name"]
            try: args = json.loads(c["function"]["arguments"] or "{}")
            except ValueError: args = {}
            calls.append([name, args])
            if name == "website_set_choices":
                chosen = {k: args.get(k) or [] for k in ("earlier", "this_year", "want")}
                told = page(**chosen, asked=asked, words=q["text"], reminded=reminded)
                out, reminded = told["set"], told["reminded"]
            elif name == "website_get_answers": out = page(**chosen, asked=asked)["get"]
            elif name.endswith("_desk"):
                again = name in asked
                asked.append(name)
                out = {"text": "Skipped: already asked." if again else "The clauses are on the page. Call website_get_answers."}
            else: out = {"text": "Nothing needs asking."}
            messages.append({"role": "tool", "tool_call_id": c.get("id", ""), "name": name, "content": json.dumps(out if name.endswith("_desk") else {"status": "succeeded", "result": out}, ensure_ascii=False)})
    shown = page(**chosen, asked=asked)["page"]
    a, b = q["ids"]
    answer = None
    if shown and q["kind"] == "same": answer = next((p["answer"] for p in shown["pairs"] if {p["a"], p["b"]} == {a, b}), None)
    if shown and q["kind"] == "after": answer = next((p["answer"] for p in shown["after"] if (p["first"], p["then"]) == (a, b)), None)
    right = {"same": (set(), {a, b}), "after": ({a}, {b})}[q["kind"]]
    return {"answer": same_group(answer) if answer else None, "raw": answer, "choices_right": bool(shown) and (set(shown["held"]), set(shown["want"])) == right, "chosen": chosen, "shown": shown, "calls": calls,
            "reply": final, "said_label": bool(answer and final and LABELS[answer] in final.upper()), "error": error}


def run(name, url, thinking_off, node, limit, out, workers):
    load = lambda f: json.load(open(os.path.join(HERE, f), encoding="utf-8"))
    questions, pages, front = load("questions.json")[:limit], load("pages.json"), load("front.json")
    model, page, started = Model(url, thinking_off), Page(node), time.time()

    def one(q):
        first, second = q["ids"]
        row = {"n": q["n"], "one": reading(model, q, pages, [second if q["kind"] == "after" else first]), "both": reading(model, q, pages, [first, second]), "site": site(model, q, front, page)}
        print(name, q["n"], q["gold"], row["one"]["answer"], row["both"]["answer"], row["site"]["answer"], round(time.time() - started), flush=True)
        return row
    with ThreadPoolExecutor(workers) as pool: rows = list(pool.map(one, questions))
    json.dump({"model": name, "seconds": round(time.time() - started), "rows": rows}, open(out, "w"), ensure_ascii=False, indent=1)
