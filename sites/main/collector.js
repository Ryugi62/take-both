// Collects clauses from the desks. Both ways of asking end in accept():
//  - by picking: this page asks a desk's published bridge itself, no model needed
//  - by the assistant: the desk's own agent runs, calls the desk's read, and the page keeps that read's result, not the model's retelling
// Either way the visitor's Allow comes before any contact with the desk.
import { ActionBridgeClient, sameOriginAsset } from "./runtime/action-transport.js";
import { fetchManifest } from "./runtime/remote.js";
import { readReply, requestText } from "./answers.mjs";

const ACTION = "get_exclusion_rules";
const WAIT_MS = 15000;
const SAID = "take-both-said";
const within = (promise, ms) => {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("The desk did not answer in time.")), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

export class Collector {
  constructor({ desks, catalogue, onChange }) {
    this.desks = desks;
    this.catalogue = catalogue;
    this.onChange = onChange;
    this.rules = {};
    this.status = Object.fromEntries(Object.keys(desks).map((id) => [id, "idle"]));
    // Saving an AI key reloads the page. What the desks already said is kept for the session,
    // so the visitor is not asked to allow the same desks again for answers already on screen.
    try {
      const back = JSON.parse(sessionStorage.getItem(SAID) || "{}");
      Object.assign(this.rules, back.rules || {});
      for (const desk of back.answered || []) if (desk in this.status) this.status[desk] = "answered";
    } catch { /* nothing kept, or a private window */ }
  }

  keep() {
    try {
      sessionStorage.setItem(SAID, JSON.stringify({ rules: this.rules, answered: Object.keys(this.status).filter((d) => this.status[d] === "answered") }));
    } catch { /* a private window can refuse */ }
  }

  set(desk, status) { this.status[desk] = status; this.onChange(); }
  deskAt(host) { return Object.keys(this.desks).find((id) => new URL(this.desks[id].url).host === host); }

  accept(desk, reply, asked) {
    Object.assign(this.rules, readReply(reply, desk, asked, this.catalogue));
    this.set(desk, "answered");
    this.keep();
  }

  /**
   * Watch the runtime: which desks the visitor allowed, and what each desk's read returned.
   * `mayAsk(desk, text, byAssistant)` lets the page refuse a contact the model made up before anyone is shown it.
   * The assistant's requests are checked ahead of the runtime, which lets an always allowed desk through without a card.
   */
  attach(engine, mayAsk = () => true) {
    this.engine = engine;
    this.request = engine.requestConsent.bind(engine);
    engine.requestConsent = async (info, composition) => {
      const desk = this.deskAt(info.peerOrigin);
      return desk && !mayAsk(desk, info.requestText, true) ? "decline" : this.request({ ...info, byAssistant: true }, composition);
    };
    const show = engine.onConsent;
    engine.onConsent = async (info) => {
      const desk = this.deskAt(info.peerOrigin);
      if (desk && !mayAsk(desk, info.requestText, info.byAssistant)) return "decline";
      if (desk) this.set(desk, "waiting");
      const decision = await show(info);
      // "cancel" is the page taking its own question back, after the visitor unticked what it was for.
      if (desk) this.set(desk, decision === "decline" ? "declined" : decision === "cancel" ? "idle" : "asking");
      // The runtime reads anything but "decline" as a go-ahead, so a cancelled question leaves as one.
      return decision === "cancel" ? "decline" : decision;
    };
    const execute = engine.actions.execute.bind(engine.actions);
    engine.actions.execute = async (plan, ...rest) => {
      const receipts = await execute(plan, ...rest);
      (receipts || []).forEach((receipt, i) => {
        const { entry, args } = plan[i];
        const desk = Object.keys(this.desks).find((id) => this.desks[id].url === entry.base);
        if (!desk || entry.name !== ACTION || receipt.status !== "succeeded") return;
        try { this.accept(desk, receipt.result, args.programmes); } catch (error) { console.warn(error); this.set(desk, "unreachable"); }
      });
      return receipts;
    };
  }

  /** Ask one desk by picking. The visitor's answer comes first. */
  async ask(desk, ids) {
    const { url, name } = this.desks[desk];
    const decision = await this.request({ kind: "network", peerLabel: name, peerOrigin: new URL(url).host, requestText: requestText(ids, this.catalogue) });
    if (decision !== "allow") {
      if (decision !== "decline") this.set(desk, "idle");
      return;
    }
    await this.read(desk, ids);
  }

  /** Read a desk the visitor already allowed. */
  async read(desk, ids) {
    const { url, network, name } = this.desks[desk];
    this.set(desk, "asking");
    let client;
    try {
      const { manifest } = await within(fetchManifest(url), WAIT_MS);
      if (!manifest.networks?.some((n) => n.name === network)) throw new Error("This desk does not publish the expected network.");
      client = new ActionBridgeClient(sameOriginAsset(url, manifest.actions.bridge), name);
      await client.connect();
      const reply = await within(client.request("execute", { name: ACTION, args: { programmes: ids }, requestId: crypto.randomUUID() }), WAIT_MS);
      this.accept(desk, reply, ids);
    } catch (error) {
      console.warn(`${name}:`, error);
      this.set(desk, "unreachable");
    } finally { client?.dispose(); }
  }

  /** The assistant can be allowed to contact a desk and still get no clauses, when a small model skips the desk's read. */
  async finishAllowed(needed) {
    for (const [desk, ids] of Object.entries(needed)) {
      const missing = ids.filter((id) => !this.rules[id]);
      const allowed = this.status[desk] === "asking" || (this.status[desk] === "answered" && this.engine.consent.get(new URL(this.desks[desk].url).host) === "always");
      if (missing.length && allowed) await this.read(desk, missing);
    }
  }
}
