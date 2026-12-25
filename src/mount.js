// Boots the assistant inside a page. Shared by the main site and the desks; the page keeps working when this fails.
export async function mount({ greeting, prepare = () => {} }) {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
    prepare(engine);
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey ? "The assistant needs your AI provider key. Add it in AI model settings below." : "Assistant connected to this page.";
    if (!needsKey) document.querySelector("#ns-msgs .ns-msg.bot").textContent = greeting;
    return engine;
  } catch (error) {
    status.textContent = "The assistant could not load. You can still use the page directly.";
    console.error("Assistant startup failed", error);
    return null;
  }
}
