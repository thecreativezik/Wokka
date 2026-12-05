import { HealthResponse } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { app } from "./app";

describe("GET /health", () => {
  it("returns a valid health response", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(HealthResponse.safeParse(await res.json()).success).toBe(true);
  });

  it("returns the error envelope for unknown routes", async () => {
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });
});
