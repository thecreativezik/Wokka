import { MeResponse, RequestOtpResponse, Session } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { errorOf, testApp } from "../test-support";

describe("auth routes", () => {
  it("sends a code and says where", async () => {
    const res = await testApp().call("POST", "/auth/otp", { phone: "+233200000002" }, null);
    expect(res.status).toBe(202);
    expect(RequestOtpResponse.parse(await res.json())).toEqual({
      sentVia: "whatsapp",
      retryAfterSeconds: 60,
    });
  });

  it("rejects a phone number that isn't in international format", async () => {
    const res = await testApp().call("POST", "/auth/otp", { phone: "0241234567" }, null);
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe("invalid_request");
    expect(error.details).toEqual([expect.objectContaining({ path: "phone" })]);
  });

  it("passes rate limits through as 429", async () => {
    const res = await testApp().call("POST", "/auth/otp", { phone: "+233200000099" }, null);
    expect(res.status).toBe(429);
    expect((await errorOf(res)).code).toBe("otp_rate_limited");
  });

  it("exchanges a correct code for a session and refuses a wrong one", async () => {
    const { call } = testApp();
    const ok = await call("POST", "/auth/verify", { phone: "+233200000002", code: "123456" }, null);
    expect(ok.status).toBe(200);
    expect(Session.parse(await ok.json()).accessToken).toBe("good-token");

    const bad = await call(
      "POST",
      "/auth/verify",
      { phone: "+233200000002", code: "000000" },
      null,
    );
    expect(bad.status).toBe(401);
    expect((await errorOf(bad)).code).toBe("invalid_code");
  });

  it("refreshes a session", async () => {
    const res = await testApp().call("POST", "/auth/refresh", { refreshToken: "refresh-1" }, null);
    expect(res.status).toBe(200);
  });

  it("requires a valid token for /me", async () => {
    const { call } = testApp();
    expect((await call("GET", "/me", undefined, null)).status).toBe(401);
    expect((await call("GET", "/me", undefined, "expired")).status).toBe(401);
    const res = await call("GET", "/me");
    expect(res.status).toBe(200);
    expect(MeResponse.parse(await res.json()).businesses[0]?.role).toBe("owner");
  });

  it("updates the user's name", async () => {
    const res = await testApp().call("PATCH", "/me", { fullName: "  Ama Mensah " });
    expect(res.status).toBe(200);
    expect(MeResponse.parse(await res.json()).user.fullName).toBe("Ama Mensah");
  });
});
