import { App } from "./app.js";
import { mount } from "./mount.js";
import { consentCard } from "./view.js";

await mount({
  greeting: "Tell me what you already had and what you want. I fill in the choices and ask each agency's desk after you allow it.",
  prepare(engine) {
    engine.onConsent = consentCard;
    App.collector.attach(engine);
    App.answerFirst(engine);
    App.draw();
  },
});
