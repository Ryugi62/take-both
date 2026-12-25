// Boots the assistant inside a page. Shared by the main site and the desks; the page keeps working when this fails.
export async function mount({ greeting, prepare = () => {} }) {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    prepare(engine);
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    // Picking from the list needs no key at all, so a missing key is not something missing from the page.
    status.textContent = needsKey
      ? "Saying it in your own words needs your own AI key, which goes in AI model settings below. Picking from the list works without one."
      : "Assistant connected to this page.";
    if (!needsKey) document.querySelector("#ns-msgs .ns-msg.bot").textContent = greeting;
    return engine;
  } catch (error) {
    status.textContent = "The assistant could not load. You can still use the page directly.";
    console.error("Assistant startup failed", error);
    return null;
  }
}
