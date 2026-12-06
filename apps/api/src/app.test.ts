import { HealthResponse } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { testApp } from "./test-support";

describe("app", () => {
  it("GET /health returns a valid health response", async () => {
    const res = await testApp().call("GET", "/health");
    expect(res.status).toBe(200);
    expect(HealthResponse.safeParse(await res.json()).success).toBe(true);
  });

  it("returns the error envelope for unknown routes", async () => {
    const res = await testApp().call("GET", "/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("rejects bad JSON with invalid_json", async () => {
    const { app } = testApp();
    const res = await app.request("/auth/otp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{nope",
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_json" } });
  });
});
