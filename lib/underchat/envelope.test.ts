import { describe, expect, it } from "vitest";

import { headersBatemComEnvelope, lerEnvelopeUnderchat } from "./envelope";

describe("lerEnvelopeUnderchat", () => {
  it("lê id e type do envelope", () => {
    const env = lerEnvelopeUnderchat(
      JSON.stringify({ id: "evt_1", type: "webhook.test", occurred_at: "2026-07-10T14:32:18.442Z" }),
    );
    expect(env?.id).toBe("evt_1");
    expect(env?.type).toBe("webhook.test");
    expect(env?.occurred_at).toBe("2026-07-10T14:32:18.442Z");
  });

  it("recusa JSON sem id", () => {
    expect(lerEnvelopeUnderchat(JSON.stringify({ type: "webhook.test" }))).toBeNull();
  });

  it("headers precisam coincidir com o corpo assinado", () => {
    const env = lerEnvelopeUnderchat(JSON.stringify({ id: "evt_1", type: "webhook.test" }));
    expect(env).not.toBeNull();
    expect(headersBatemComEnvelope(env!, "evt_1", "webhook.test")).toBe(true);
    expect(headersBatemComEnvelope(env!, "evt_outro", "webhook.test")).toBe(false);
    expect(headersBatemComEnvelope(env!, "evt_1", "message.received")).toBe(false);
  });
});
