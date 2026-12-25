"""Measures text contrast on the running local sites, in both themes and both engines.

The assistant's settings panel is the runtime's own markup: it takes no colours from this
site, so a theme can leave its fields unreadable. Usage: python3 tests/contrast.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

MAIN = os.environ.get("MAIN_URL", "http://localhost:8090/")
DESK = os.environ.get("DESK_URL", "http://localhost:8091/")
# Big text (24px, or 18.66px bold) passes at 3:1, everything else at 4.5:1.
MEASURE = """() => {
  // Browsers answer in rgb() with 0-255, and in color(srgb ...) with 0-1.
  const lum = (c) => { const srgb = c.startsWith("color(");
    const [r, g, b] = c.match(/[\\d.]+/g).slice(0, 3).map((v) => {
      const x = Number(v) / (srgb ? 1 : 255); return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    if (!el.offsetParent && el.tagName !== "BODY") continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    // A tick box draws its mark as a background image, so its text colour says nothing.
    const field = ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && !["checkbox", "radio"].includes(el.type);
    if (!own && !field) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || Number(s.opacity) < 0.5) continue;
    let bg = s.backgroundColor, node = el;
    while (/rgba\\(0, 0, 0, 0\\)|transparent/.test(bg) && node.parentElement) { node = node.parentElement; bg = getComputedStyle(node).backgroundColor; }
    const [hi, lo] = [lum(s.color), lum(bg)].sort((x, y) => y - x);
    const size = parseFloat(s.fontSize), bold = Number(s.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    const ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio < need) out.push({ what: el.tagName + (el.className ? `.${String(el.className).split(" ")[0]}` : ""),
      text: (el.textContent || el.value || el.placeholder || "").trim().slice(0, 40), color: s.color, bg, ratio: Math.round(ratio * 100) / 100, need });
  }
  return out;
}"""


def main():
    bad = []
    with sync_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = engine.launch(headless=True)
            for url in (MAIN, DESK):
                for theme in ("light", "dark"):
                    page = browser.new_page(viewport={"width": 1280, "height": 900})
                    page.goto(url)
                    page.wait_for_function("window.__nsweb", timeout=30000)
                    page.evaluate(f"document.documentElement.dataset.theme = '{theme}'")
                    page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
                    page.wait_for_timeout(600)
                    page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
                    page.wait_for_timeout(400)
                    found = page.evaluate(MEASURE)
                    print(f"{engine.name} {theme} {url}: {len(found)} too faint")
                    for f in found:
                        f.update(engine=engine.name, theme=theme, url=url, state="as it opens")
                    bad += found
                    if url == MAIN:
                        # The answers carry the only colour on the page, so they are measured too.
                        for i in ("pre", "local", "region"):
                            page.check(f'input[data-list="want"][data-id="{i}"]')
                        page.check('input[data-list="held"][data-id="youth"]')
                        page.click("#askbar [data-ask]")
                        for _ in range(3):
                            page.click('#consents [data-decision="allow"]', timeout=20000)
                        page.wait_for_selector('#answers li[data-a="no"]', timeout=30000)
                        page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
                        page.wait_for_timeout(400)
                        shown = page.evaluate(MEASURE)
                        print(f"{engine.name} {theme} {url} with answers: {len(shown)} too faint")
                        for f in shown:
                            f.update(engine=engine.name, theme=theme, url=url, state="with answers")
                        bad += shown
                    page.close()
            browser.close()
    if bad:
        print(json.dumps(bad, ensure_ascii=False, indent=1))
    print(f"{len(bad)} readings below the rule")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
